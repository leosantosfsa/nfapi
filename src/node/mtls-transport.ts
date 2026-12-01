// Transporte mTLS nativo no Node.js.
// Substitui o ContainerTransport + container/server.mjs quando o cofre roda em
// Node/Docker, usando o OpenSSL do Node com a cadeia ICP-Brasil em container/ca.

import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import tls from "node:tls";
import type { TransmitRequest } from "../protocol";
import type { CertificateSecrets } from "../store";
import { DEFAULT_ALLOWED_SUFFIXES, type Transport, TransportError, type TransportResult, isHostAllowed } from "../transport";

const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "DELETE"]);

export interface NodeMtlsOptions {
	caDir?: string;
	allowedHostSuffixes?: string[];
	allowedPorts?: number[];
}

function parseList(value: string): string[] {
	return value
		.split(",")
		.map((s) => s.trim().toLowerCase())
		.filter(Boolean);
}

function loadTrustStore(caDir: string): { ca: string[]; extraCount: number } {
	const extra: string[] = [];
	if (fs.existsSync(caDir)) {
		for (const file of fs.readdirSync(caDir)) {
			if (file.endsWith(".pem")) {
				extra.push(fs.readFileSync(path.join(caDir, file), "utf8"));
			}
		}
	}
	return { ca: [...tls.rootCertificates, ...extra], extraCount: extra.length };
}

function toTransportError(err: unknown): TransportError {
	if (err instanceof TransportError) return err;
	const nodeErr = err as { code?: unknown; message?: unknown } | null;
	const code = String(nodeErr?.code ?? "");
	const message = String(nodeErr?.message ?? err);
	if (/CERT|SELF_SIGNED|UNABLE_TO_|ALTNAME|INVALID_PURPOSE|INVALID_CA|HOSTNAME_MISMATCH|PATH_LENGTH|CRL/.test(code)) {
		return new TransportError(502, "certificado_do_servidor_nao_confiavel", `${code}: ${message}`);
	}
	if (/SSL|TLS|EPROTO|ECONNRESET/.test(code) || /handshake|alert|ssl/i.test(message)) {
		return new TransportError(502, "tls_falhou", `${code}: ${message}`);
	}
	if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EHOSTUNREACH|ETIMEDOUT/.test(code)) {
		return new TransportError(502, "conexao_falhou", `${code}: ${message}`);
	}
	if (/PEM|key values mismatch|bad decrypt/i.test(message)) {
		return new TransportError(400, "certificado_do_cliente_invalido", message);
	}
	return new TransportError(502, "erro_de_transporte", `${code}: ${message}`);
}

export class NodeMtlsTransport implements Transport {
	private readonly ca: string[];
	private readonly allowedHostSuffixes: string[];
	private readonly allowedPorts: number[];
	readonly extraCaCount: number;

	constructor(options: NodeMtlsOptions = {}) {
		const caDir = options.caDir ?? process.env.CA_DIR ?? path.resolve("container/ca");
		const trust = loadTrustStore(caDir);
		this.ca = trust.ca;
		this.extraCaCount = trust.extraCount;
		this.allowedHostSuffixes =
			options.allowedHostSuffixes ??
			(process.env.ALLOWED_HOST_SUFFIXES ? parseList(process.env.ALLOWED_HOST_SUFFIXES) : [...DEFAULT_ALLOWED_SUFFIXES]);
		this.allowedPorts =
			options.allowedPorts ??
			(process.env.ALLOWED_PORTS ? parseList(process.env.ALLOWED_PORTS).map(Number) : [443]);
	}

	async transmit(request: TransmitRequest, cert: CertificateSecrets): Promise<TransportResult> {
		let url: URL;
		try {
			url = new URL(request.url);
		} catch {
			throw new TransportError(400, "requisicao_invalida", "URL inválida.");
		}
		if (url.protocol !== "https:" || url.username || url.password) {
			throw new TransportError(400, "requisicao_invalida", "Somente URLs https sem credenciais.");
		}
		if (!isHostAllowed(url.hostname, this.allowedHostSuffixes)) {
			throw new TransportError(
				403,
				"host_nao_permitido",
				`O cofre só transmite para serviços do governo (*.gov.br). Recusado: ${url.hostname}`,
			);
		}
		const port = url.port ? Number(url.port) : 443;
		if (!this.allowedPorts.includes(port)) {
			throw new TransportError(403, "host_nao_permitido", `Porta não permitida: ${port}`);
		}
		const method = String(request.method ?? "POST").toUpperCase();
		if (!ALLOWED_METHODS.has(method)) {
			throw new TransportError(400, "requisicao_invalida", `Método não suportado: ${method}`);
		}
		if (typeof cert.certificatePem !== "string" || typeof cert.privateKeyPem !== "string") {
			throw new TransportError(400, "certificado_do_cliente_invalido", "Certificado do cliente ausente.");
		}

		const maxTls = request.maxTls === "1.3" ? "TLSv1.3" : "TLSv1.2";
		const timeout = Math.min(Number(request.timeoutMs) || DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS);
		const body = request.bodyB64 ? Buffer.from(request.bodyB64, "base64") : undefined;
		const headers: Record<string, string> = {};
		for (const [k, v] of Object.entries(request.headers ?? {})) {
			const name = k.toLowerCase();
			if (["host", "content-length", "connection", "transfer-encoding"].includes(name)) continue;
			headers[name] = String(v);
		}
		if (body) headers["content-length"] = String(body.length);

		try {
			return await new Promise<TransportResult>((resolve, reject) => {
				const started = Date.now();
				const req = https.request(
					url.toString(),
					{
						method,
						headers,
						cert: [cert.certificatePem, ...cert.chainPem].join("\n"),
						key: cert.privateKeyPem,
						ca: this.ca,
						minVersion: "TLSv1.2",
						maxVersion: maxTls,
						rejectUnauthorized: true,
						agent: false,
						timeout,
					},
					(res) => {
						const chunks: Buffer[] = [];
						let size = 0;
						res.on("data", (chunk: Buffer) => {
							size += chunk.length;
							if (size > MAX_RESPONSE_BYTES) {
								req.destroy(new TransportError(502, "resposta_grande_demais", "Resposta excede o limite."));
								return;
							}
							chunks.push(chunk);
						});
						res.on("end", () => {
							const socket = res.socket as tls.TLSSocket;
							const cn = socket.getPeerCertificate?.()?.issuer?.CN;
							const peerIssuer = Array.isArray(cn) ? (cn[0] ?? null) : (cn ?? null);
							resolve({
								status: res.statusCode ?? 0,
								headers: res.headers as Record<string, string | string[] | undefined>,
								bodyB64: Buffer.concat(chunks).toString("base64"),
								tls: {
									protocol: socket.getProtocol?.() ?? null,
									cipher: socket.getCipher?.()?.name ?? null,
									peerIssuer,
								},
								ms: Date.now() - started,
							});
						});
						res.on("error", reject);
					},
				);
				req.on("timeout", () => {
					req.destroy(new TransportError(504, "tempo_esgotado", `Sem resposta em ${timeout} ms.`));
				});
				req.on("error", reject);
				req.end(body);
			});
		} catch (err) {
			throw toTransportError(err);
		}
	}
}
