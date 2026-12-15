// Ponto de entrada do cofre em Node.js (Docker / Portainer).
// Reúne o servidor HTTP (Hono), SQLite local (D1), armazenamento em disco (R2),
// transporte mTLS nativo e agendador periódico em um único processo.

import { serve } from "@hono/node-server";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { executarAgendado } from "../agendador";
import { type AppEnv, createApp } from "../app";
import { secretIsStrong } from "../crypto";
import { VAULT_VERSION } from "../protocol";
import { createFsBackupStore } from "./backup-fs";
import { type SqliteD1Handle, openSqliteD1 } from "./d1-sqlite";
import { NodeMtlsTransport } from "./mtls-transport";
import { createFsR2Bucket } from "./r2-fs";

export interface NodeVaultOptions {
	vaultSecret?: string;
	accountantSecret?: string;
	dataDir?: string;
	dbPath?: string;
	docsDir?: string;
	migrationsDir?: string;
	caDir?: string;
	allowedHostSuffixes?: string[];
	allowedPorts?: number[];
	publicUrl?: string;
	trustProxy?: boolean;
	updateRepo?: string;
	updateRef?: string;
	backupsDir?: string;
	backupPassword?: string;
	backupRetentionDays?: number;
}

export interface NodeServerOptions extends NodeVaultOptions {
	port?: number;
	hostname?: string;
	cronIntervalMs?: number;
}

export interface NodeVaultInstance {
	app: ReturnType<typeof createApp>;
	env: AppEnv;
	sqlite: SqliteD1Handle;
	transport: NodeMtlsTransport;
	fetch: (req: Request) => Promise<Response> | Response;
	runScheduled: () => Promise<void>;
	close: () => void;
}

export interface NodeServerHandle extends NodeVaultInstance {
	server: ReturnType<typeof serve>;
	port: number;
	closeServer: () => Promise<void>;
}

const DEFAULT_CRON_INTERVAL_MS = 5 * 60 * 1000;

function parseOrigin(rawUrl: string | undefined): string | null {
	if (!rawUrl) return null;
	const trimmed = rawUrl.trim();
	if (!trimmed) return null;
	try {
		const url = new URL(trimmed);
		if (url.protocol !== "http:" && url.protocol !== "https:") return null;
		return url.origin;
	} catch {
		return null;
	}
}

function firstHeaderValue(value: string | null): string | null {
	if (!value) return null;
	const first = value.split(",")[0]?.trim();
	return first || null;
}

/**
 * Reescreve apenas a origem (protocolo + host) da Request quando há PUBLIC_URL
 * ou cabeçalhos de proxy reverso (X-Forwarded-Proto / X-Forwarded-Host), para
 * que links assinados (como /exportacoes/...) saiam com a URL pública correta.
 */
export function normalizeRequestOrigin(
	req: Request,
	opts: { publicUrl?: string; trustProxy: boolean },
): Request {
	const current = new URL(req.url);
	let targetOrigin = parseOrigin(opts.publicUrl);

	if (!targetOrigin && opts.trustProxy) {
		const proto = firstHeaderValue(req.headers.get("x-forwarded-proto"))?.toLowerCase();
		const fwdHost = firstHeaderValue(req.headers.get("x-forwarded-host"));
		const host = fwdHost ?? firstHeaderValue(req.headers.get("host"));
		if ((proto === "http" || proto === "https") && host) {
			targetOrigin = parseOrigin(`${proto}://${host}`);
		}
	}

	if (!targetOrigin || targetOrigin === current.origin) {
		return req;
	}

	const nextUrl = `${targetOrigin}${current.pathname}${current.search}`;
	const init: RequestInit & { duplex?: "half" } = {
		method: req.method,
		headers: req.headers,
	};
	if (req.method !== "GET" && req.method !== "HEAD" && req.body !== null) {
		init.body = req.body;
		init.duplex = "half";
	}
	return new Request(nextUrl, init);
}

/** Cria o app Hono ligado ao SQLite local, disco local e transporte mTLS nativo. */
export function createNodeVault(options: NodeVaultOptions = {}): NodeVaultInstance {
	const dataDir = path.resolve(options.dataDir ?? process.env.DATA_DIR ?? ".data");
	const dbPath = options.dbPath ?? process.env.DB_PATH ?? path.join(dataDir, "nfapi.sqlite");
	const docsDir = options.docsDir ?? process.env.DOCS_DIR ?? path.join(dataDir, "docs");
	const migrationsDir = path.resolve(options.migrationsDir ?? process.env.MIGRATIONS_DIR ?? "migrations");
	const caDir = path.resolve(options.caDir ?? process.env.CA_DIR ?? path.join("container", "ca"));
	const backupsDir = path.resolve(options.backupsDir ?? process.env.BACKUPS_DIR ?? path.join(dataDir, "backups"));
	const backupPassword = options.backupPassword ?? process.env.BACKUP_PASSWORD;
	const rawRetention = options.backupRetentionDays ?? (process.env.BACKUP_RETENTION_DAYS !== undefined ? Number(process.env.BACKUP_RETENTION_DAYS) : 7);
	const backupRetentionDays = Number.isFinite(rawRetention) && rawRetention >= 1 ? Math.trunc(rawRetention) : 7;
	const vaultSecret = options.vaultSecret ?? process.env.VAULT_SECRET ?? "";
	const accountantSecret = options.accountantSecret ?? process.env.ACCOUNTANT_SECRET;
	const publicUrl = options.publicUrl ?? process.env.PUBLIC_URL;
	const trustProxy =
		options.trustProxy ?? !["false", "0"].includes((process.env.TRUST_PROXY ?? "true").toLowerCase());

	if (!fs.existsSync(migrationsDir)) {
		throw new Error(`Diretório de migrations não encontrado: ${migrationsDir}`);
	}

	const sqlite = openSqliteD1(dbPath, migrationsDir);
	const docs = createFsR2Bucket(docsDir);
	const transport = new NodeMtlsTransport({
		caDir,
		allowedHostSuffixes: options.allowedHostSuffixes,
		allowedPorts: options.allowedPorts,
	});

	const env: AppEnv = {
		DB: sqlite.db,
		DOCS: docs,
		VAULT_SECRET: vaultSecret,
		ACCOUNTANT_SECRET: accountantSecret,
		SELF_HOSTED: true,
		UPDATE_REPO: options.updateRepo ?? process.env.NFAPI_UPDATE_REPO,
		UPDATE_REF: options.updateRef ?? process.env.NFAPI_UPDATE_REF,
	};
	const backupStore = createFsBackupStore({
		backupsDir,
		password: backupPassword,
		retentionDays: backupRetentionDays,
		getEnv: () => env,
	});
	env.BACKUP_STORE = backupStore;

	const app = createApp(() => transport);

	let scheduledRunning = false;
	const runScheduled = async () => {
		if (scheduledRunning) return;
		scheduledRunning = true;
		try {
			await executarAgendado(env, transport);
		} catch (err) {
			console.error("erro no agendador periódico:", err instanceof Error ? err.message : err);
		}
		try {
			await backupStore.executarDiarioSeNecessario();
		} catch (err) {
			console.error("erro no backup automático diário:", err instanceof Error ? err.message : err);
		} finally {
			scheduledRunning = false;
		}
	};

	return {
		app,
		env,
		sqlite,
		transport,
		fetch: (req: Request) => app.fetch(normalizeRequestOrigin(req, { publicUrl, trustProxy }), env),
		runScheduled,
		close: () => sqlite.close(),
	};
}

/** Inicia o servidor HTTP Node.js e o agendador periódico (equivalente ao Cron Trigger). */
export async function startNodeServer(options: NodeServerOptions = {}): Promise<NodeServerHandle> {
	const vault = createNodeVault(options);
	const requestedPort = options.port ?? Number(process.env.PORT ?? 8080);
	const hostname = options.hostname ?? process.env.HOST ?? "0.0.0.0";
	const rawCron = options.cronIntervalMs ?? (process.env.CRON_INTERVAL_MS !== undefined ? Number(process.env.CRON_INTERVAL_MS) : DEFAULT_CRON_INTERVAL_MS);
	const cronIntervalMs = Number.isFinite(rawCron) && rawCron >= 0 ? rawCron : DEFAULT_CRON_INTERVAL_MS;

	if (!secretIsStrong(vault.env.VAULT_SECRET)) {
		console.warn(
			"[nfapi] AVISO: VAULT_SECRET ausente ou menor que 32 caracteres. A API (/v1/* e /admin/*) responderá 503 até configurar um segredo forte.",
		);
	}

	const { server, port } = await new Promise<{ server: ReturnType<typeof serve>; port: number }>((resolve, reject) => {
		let boundServer: ReturnType<typeof serve>;
		boundServer = serve(
			{
				fetch: vault.fetch,
				hostname,
				port: requestedPort,
			},
			(info) => {
				resolve({ server: boundServer, port: info.port });
			},
		);
		boundServer.on("error", reject);
	});

	const timer =
		cronIntervalMs > 0
			? setInterval(() => {
					void vault.runScheduled();
				}, cronIntervalMs)
			: null;
	timer?.unref();

	let closed = false;
	const closeServer = async () => {
		if (closed) return;
		closed = true;
		if (timer) clearInterval(timer);
		await new Promise<void>((resolve, reject) => {
			server.close((err) => (err ? reject(err) : resolve()));
		});
		vault.close();
	};

	return {
		...vault,
		server,
		port,
		closeServer,
	};
}

// Executado diretamente (node dist/server.mjs): inicia o servidor e trata sinais de parada.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const handle = await startNodeServer();
	console.log(
		`[nfapi] Cofre v${VAULT_VERSION} rodando em http://${process.env.HOST ?? "0.0.0.0"}:${handle.port} (${handle.transport.extraCaCount} CA(s) ICP-Brasil carregada(s))`,
	);

	const shutdown = async (signal: string) => {
		console.log(`[nfapi] Recebido ${signal}, encerrando...`);
		await handle.closeServer();
		process.exit(0);
	};
	process.on("SIGINT", () => void shutdown("SIGINT"));
	process.on("SIGTERM", () => void shutdown("SIGTERM"));
}
