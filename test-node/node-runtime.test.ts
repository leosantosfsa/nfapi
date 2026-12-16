import { X509Certificate, createHash } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import zlib from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { applyMigrations, openSqliteD1 } from "../src/node/d1-sqlite";
import { NodeMtlsTransport } from "../src/node/mtls-transport";
import { createFsR2Bucket } from "../src/node/r2-fs";
import { normalizeRequestOrigin, startNodeServer } from "../src/node/server";
import { inspecionarBackup } from "../src/backup";
import { VAULT_VERSION } from "../src/protocol";
import { DOCS_JS, SETUP_JS } from "../src/setup/page";
import { TransportError } from "../src/transport";
import { crc32 } from "../src/zip";

const ROOT = path.resolve(import.meta.dirname, "..");
const MIGRATIONS_DIR = path.join(ROOT, "migrations");
const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const tempDirs: string[] = [];
function makeTempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop()!;
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

function pngChunk(type: string, data: Uint8Array): Buffer {
	const typeBytes = Buffer.from(type, "ascii");
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length, 0);
	const body = Buffer.concat([typeBytes, data]);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body), 0);
	return Buffer.concat([len, body, crc]);
}

function make1x1Png(): Uint8Array {
	const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(1, 0); // width
	ihdr.writeUInt32BE(1, 4); // height
	ihdr[8] = 8; // bit depth
	ihdr[9] = 2; // RGB
	const idat = zlib.deflateSync(Buffer.from([0, 255, 0, 0]));
	return new Uint8Array(
		Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", new Uint8Array(0))]),
	);
}

describe("adaptador SQLite D1 (node:sqlite)", () => {
	it("aplica todas as migrations de forma idempotente e suporta operações D1", async () => {
		const dir = makeTempDir("nfapi-d1-");
		const dbPath = path.join(dir, "nfapi.sqlite");
		const expectedMigrations = fs
			.readdirSync(MIGRATIONS_DIR)
			.filter((f) => f.endsWith(".sql"))
			.sort();

		const h1 = openSqliteD1(dbPath, MIGRATIONS_DIR);
		let h2: ReturnType<typeof openSqliteD1> | undefined;
		try {
			const applied = h1.raw
				.prepare("SELECT name FROM _nfapi_migrations ORDER BY name")
				.all() as Array<{ name: string }>;
			expect(applied.map((r) => r.name)).toEqual(expectedMigrations);

			// Reabrir não deve reaplicar migrations nem falhar.
			h1.close();
			h2 = openSqliteD1(dbPath);
			expect(applyMigrations(h2.raw, MIGRATIONS_DIR)).toEqual([]);

			// prepare / bind / run / meta.changes / first / all / numbered params / RETURNING
			const insertRes = await h2.db
				.prepare("INSERT INTO settings (key, value) VALUES (?1, ?2)")
				.bind("teste_flag", true)
				.run();
			expect(insertRes.success).toBe(true);
			expect(insertRes.meta.changes).toBe(1);

			const row = await h2.db
				.prepare("SELECT key, value FROM settings WHERE (?1 IS NULL OR key = ?1)")
				.bind("teste_flag")
				.first<{ key: string; value: string }>();
			expect(row).toEqual({ key: "teste_flag", value: "1" });
			expect(Object.getPrototypeOf(row)).toBe(Object.prototype);

			expect(await h2.db.prepare("SELECT key FROM settings WHERE key = ?").bind("inexistente").first()).toBeNull();

			const ret = await h2.db
				.prepare(
					"INSERT INTO series (doc_id, kind, environment, serie, last_number, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING last_number",
				)
				.bind("11222333000181", "nfe", "homologacao", 1, 10, Date.now())
				.first<{ last_number: number }>();
			expect(ret).toEqual({ last_number: 10 });

			// batch transacional e binds com undefined -> null
			const batchRes = await h2.db.batch([
				h2.db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").bind("k1", "v1"),
				h2.db
					.prepare("INSERT INTO audit (at, action, actor, outcome, detail) VALUES (?, ?, ?, ?, ?)")
					.bind(Date.now(), "teste", "admin", "ok", "{}"),
			]);
			expect(batchRes).toHaveLength(2);

			const keyInsert = await h2.db
				.prepare("INSERT INTO api_keys (id, name, prefix, key_hash, scope, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
				.bind("k_1", "ERP", "nfapi_1234", "hash", "homologacao", Date.now(), undefined)
				.run();
			expect(keyInsert.meta.changes).toBe(1);
		} finally {
			h1.close();
			h2?.close();
		}
	});
});

describe("adaptador R2 em disco local", () => {
	it("grava, lê, verifica sha256, remove em lote e bloqueia path traversal", async () => {
		const dir = makeTempDir("nfapi-r2-");
		const bucket = createFsR2Bucket(dir);

		const textBytes = new TextEncoder().encode("conteudo-xml");
		const sha = createHash("sha256").update(textBytes).digest("hex");

		await bucket.put("docs/nfe/a.xml", textBytes, {
			httpMetadata: { contentType: "application/xml" },
			sha256: sha,
		});

		const head = await bucket.head("docs/nfe/a.xml");
		expect(head).not.toBeNull();
		expect(head?.size).toBe(textBytes.byteLength);
		expect(head?.httpMetadata?.contentType).toBe("application/xml");

		const obj = await bucket.get("docs/nfe/a.xml");
		expect(obj).not.toBeNull();
		expect(await obj?.text()).toBe("conteudo-xml");

		// Stream body
		const obj2 = await bucket.get("docs/nfe/a.xml");
		const streamed = await new Response(obj2!.body).text();
		expect(streamed).toBe("conteudo-xml");

		// JSON + ArrayBuffer
		await bucket.put("exportacoes/1/manifesto.json", JSON.stringify([{ ok: true }]), {
			httpMetadata: { contentType: "application/json" },
		});
		const jsonObj = await bucket.get("exportacoes/1/manifesto.json");
		expect(await jsonObj?.json()).toEqual([{ ok: true }]);

		const buf = new ArrayBuffer(4);
		new Uint8Array(buf).set([1, 2, 3, 4]);
		await bucket.put("bin/teste.bin", buf);
		const binObj = await bucket.get("bin/teste.bin");
		expect(new Uint8Array(await binObj!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));

		// SHA-256 divergente deve falhar
		await expect(
			bucket.put("docs/nfe/bad.xml", "abc", { sha256: "0".repeat(64) }),
		).rejects.toThrow();

		// Delete simples e em lote
		await bucket.delete("bin/teste.bin");
		expect(await bucket.head("bin/teste.bin")).toBeNull();
		await bucket.delete(["docs/nfe/a.xml", "exportacoes/1/manifesto.json"]);
		expect(await bucket.get("docs/nfe/a.xml")).toBeNull();
		expect(await bucket.get("exportacoes/1/manifesto.json")).toBeNull();

		// Path traversal deve ser bloqueado
		await expect(bucket.put("../fora.txt", "x")).rejects.toThrow();
		await expect(bucket.get("/etc/passwd")).rejects.toThrow();
	});
});

describe("transporte mTLS nativo no Node.js", () => {
	const servidor = {
		cert: fs.readFileSync(path.join(ROOT, "container/test/fixtures/ca/servidor-local.cert.pem"), "utf8"),
		key: fs.readFileSync(path.join(ROOT, "container/test/fixtures/servidor-local.key.pem"), "utf8"),
	};
	const cliente = {
		certificatePem: fs.readFileSync(path.join(ROOT, "test/fixtures/a1-teste.cert.pem"), "utf8"),
		privateKeyPem: fs.readFileSync(path.join(ROOT, "test/fixtures/a1-teste.key.pem"), "utf8"),
		chainPem: [],
	};

	it("bloqueia hosts fora de *.gov.br e URLs não HTTPS por padrão", async () => {
		const transport = new NodeMtlsTransport({ caDir: path.join(ROOT, "container/ca") });
		expect(transport.extraCaCount).toBeGreaterThanOrEqual(4);

		for (const caFile of [
			"isrg-root-yr-x1.pem",
			"isrg-root-ye-x2.pem",
			"ac-serpro-ar46-ov-tls-2025.pem",
		]) {
			const x509 = new X509Certificate(fs.readFileSync(path.join(ROOT, "container/ca", caFile), "utf8"));
			expect(x509.ca).toBe(true);
			const verified = tls.rootCertificates.some((rootPem) => {
				try {
					const root = new X509Certificate(rootPem);
					return x509.checkIssued(root) && x509.verify(root.publicKey);
				} catch {
					return false;
				}
			});
			expect(verified).toBe(true);
		}

		await expect(
			transport.transmit({ url: "https://example.com/ws" }, cliente),
		).rejects.toMatchObject({ code: "host_nao_permitido", status: 403 });

		await expect(
			transport.transmit({ url: "http://nfe.fazenda.sp.gov.br/ws" }, cliente),
		).rejects.toMatchObject({ code: "requisicao_invalida", status: 400 });
	});

	it("faz handshake mTLS TLS 1.2 contra servidor local e rejeita CA desconhecida", async () => {
		const srv = https.createServer(
			{ ...servidor, ca: [cliente.certificatePem], requestCert: true, rejectUnauthorized: true, maxVersion: "TLSv1.2" },
			(req, res) => {
				let body = "";
				req.on("data", (c) => (body += c));
				req.on("end", () => {
					res.writeHead(200, { "content-type": "text/xml" });
					res.end(`<ok eco="${body}"/>`);
				});
			},
		);
		const port = await new Promise<number>((resolve) => {
			srv.listen(0, "127.0.0.1", () => resolve((srv.address() as { port: number }).port));
		});

		try {
			const trusted = new NodeMtlsTransport({
				caDir: path.join(ROOT, "container/test/fixtures/ca"),
				allowedHostSuffixes: ["localhost"],
				allowedPorts: [port],
			});
			const res = await trusted.transmit(
				{
					url: `https://localhost:${port}/ws/NFeAutorizacao4`,
					method: "POST",
					bodyB64: Buffer.from("ping").toString("base64"),
				},
				cliente,
			);
			expect(res.status).toBe(200);
			expect(Buffer.from(res.bodyB64, "base64").toString("utf8")).toBe('<ok eco="ping"/>');
			expect(res.tls.protocol).toBe("TLSv1.2");

			const untrusted = new NodeMtlsTransport({
				caDir: path.join(ROOT, "container/ca"),
				allowedHostSuffixes: ["localhost"],
				allowedPorts: [port],
			});
			await expect(
				untrusted.transmit({ url: `https://localhost:${port}/ws/NFeAutorizacao4` }, cliente),
			).rejects.toThrow(TransportError);
		} finally {
			await new Promise<void>((resolve) => srv.close(() => resolve()));
		}
	});
});

describe("servidor HTTP Node.js ponta a ponta", () => {
	it("sobe servidor, expõe painel/API, persiste em SQLite/disco e respeita proxy headers/PUBLIC_URL", async () => {
		const dataDir = makeTempDir("nfapi-e2e-");
		const handle = await startNodeServer({
			port: 0,
			hostname: "127.0.0.1",
			dataDir,
			migrationsDir: MIGRATIONS_DIR,
			caDir: path.join(ROOT, "container/ca"),
			vaultSecret: SECRET,
			cronIntervalMs: 0,
		});

		try {
			const baseUrl = `http://127.0.0.1:${handle.port}`;

			const health = await fetch(`${baseUrl}/health`);
			expect(health.status).toBe(200);
			expect(await health.json()).toMatchObject({ ok: true });

			expect((await fetch(`${baseUrl}/setup`)).status).toBe(200);
			expect((await fetch(`${baseUrl}/setup/app.js`)).status).toBe(200);
			expect((await fetch(`${baseUrl}/setup/docs.js`)).status).toBe(200);
			expect((await fetch(`${baseUrl}/docs`)).status).toBe(200);
			expect((await fetch(`${baseUrl}/setup/app.css`)).status).toBe(200);
			const logoRes = await fetch(`${baseUrl}/setup/logo.png`);
			expect(logoRes.status).toBe(200);
			expect(logoRes.headers.get("content-type")).toContain("image/png");

			// Autenticação admin
			expect((await fetch(`${baseUrl}/admin/status`)).status).toBe(401);
			const adminHeaders = { authorization: `Bearer ${SECRET}` };
			const statusRes = await fetch(`${baseUrl}/admin/status`, { headers: adminHeaders });
			expect(statusRes.status).toBe(200);

			const atualizacaoRes = await fetch(`${baseUrl}/admin/atualizacao`, { headers: adminHeaders });
			expect(atualizacaoRes.status).toBe(200);
			expect(await atualizacaoRes.json()).toMatchObject({
				instalada: VAULT_VERSION,
				canal: "leosantosfsa/nfapi@main",
				suportaGatilho: false,
			});

			// Cria chave de API e consulta /v1/cofre
			const chaveRes = await fetch(`${baseUrl}/admin/chaves`, {
				method: "POST",
				headers: { ...adminHeaders, "content-type": "application/json" },
				body: JSON.stringify({ nome: "ERP Local", escopo: "homologacao" }),
			});
			expect(chaveRes.status).toBe(201);
			const chaveJson = (await chaveRes.json()) as { chave: { valor: string } };
			expect(chaveJson.chave.valor.startsWith("nfapi_")).toBe(true);

			const cofreRes = await fetch(`${baseUrl}/v1/cofre`, {
				headers: { authorization: `Bearer ${chaveJson.chave.valor}` },
			});
			expect(cofreRes.status).toBe(200);

			// Upload/leitura/remoção de logotipo
			const png = make1x1Png();
			const putLogo = await fetch(`${baseUrl}/admin/logotipo`, {
				method: "PUT",
				headers: { ...adminHeaders, "content-type": "image/png" },
				body: png,
			});
			expect(putLogo.status).toBe(200);

			const getLogo = await fetch(`${baseUrl}/v1/cofre/logotipo`, {
				headers: { authorization: `Bearer ${chaveJson.chave.valor}` },
			});
			expect(getLogo.status).toBe(200);
			expect(new Uint8Array(await getLogo.arrayBuffer())).toEqual(png);

			expect((await fetch(`${baseUrl}/admin/logotipo`, { method: "DELETE", headers: adminHeaders })).status).toBe(200);

			// Exportação com X-Forwarded-Proto / X-Forwarded-Host
			const expRes = await fetch(`${baseUrl}/v1/exportacoes`, {
				method: "POST",
				headers: {
					authorization: `Bearer ${chaveJson.chave.valor}`,
					"content-type": "application/json",
					"x-forwarded-proto": "https",
					"x-forwarded-host": "nfapi.exemplo.com.br",
				},
				body: JSON.stringify({ ambiente: "homologacao", de: "2026-11-01", ate: "2026-11-30" }),
			});
			expect(expRes.status).toBe(201);
			const expJson = (await expRes.json()) as { planilha: { url: string } | null };
			expect(expJson.planilha?.url.startsWith("https://nfapi.exemplo.com.br/exportacoes/")).toBe(true);

			// Baixa a planilha assinada trocando para a URL local real
			const localPlanilhaUrl = expJson.planilha!.url.replace("https://nfapi.exemplo.com.br", baseUrl);
			const planilhaDownload = await fetch(localPlanilhaUrl);
			expect(planilhaDownload.status).toBe(200);

			// Verifica arquivo SQLite criado no diretório de dados
			expect(fs.existsSync(path.join(dataDir, "nfapi.sqlite"))).toBe(true);
		} finally {
			await handle.closeServer();
		}
	}, 15000);

	it("prioriza PUBLIC_URL sobre cabeçalhos de proxy ao normalizar origem", () => {
		const req = new Request("http://127.0.0.1:8080/v1/exportacoes?a=1", {
			headers: {
				"x-forwarded-proto": "http",
				"x-forwarded-host": "interno.local",
			},
		});
		const normalized = normalizeRequestOrigin(req, {
			publicUrl: "https://cofre.empresa.com.br/subcaminho-ignorado",
			trustProxy: true,
		});
		expect(normalized.url).toBe("https://cofre.empresa.com.br/v1/exportacoes?a=1");
	});

	it("scripts do painel e da documentação compilam sem erros de sintaxe e sem innerHTML", () => {
		expect(() => new Function(SETUP_JS)).not.toThrow();
		expect(() => new Function(DOCS_JS)).not.toThrow();
		expect(SETUP_JS).not.toContain("innerHTML");
		expect(DOCS_JS).not.toContain("innerHTML");
	});

	it("gera backup automático diário no Node.js com rotação de retenção e download via API admin", async () => {
		const dataDir = makeTempDir("nfapi-bkp-");
		const backupsDir = path.join(dataDir, "backups");
		const senhaBackup = "BackupDiarioNode2026!";
		const handle = await startNodeServer({
			port: 0,
			hostname: "127.0.0.1",
			dataDir,
			backupsDir,
			backupPassword: senhaBackup,
			backupRetentionDays: 3,
			migrationsDir: MIGRATIONS_DIR,
			caDir: path.join(ROOT, "container/ca"),
			vaultSecret: SECRET,
			cronIntervalMs: 0,
		});

		try {
			// Cria um arquivo antigo que deve ser removido pela política de retenção de 3 dias
			fs.mkdirSync(backupsDir, { recursive: true });
			const antigoPath = path.join(backupsDir, "internf-backup-2020-01-01-auto.internf");
			fs.writeFileSync(antigoPath, "velho");
			const dezDiasAtras = new Date(Date.now() - 10 * 86_400_000);
			fs.utimesSync(antigoPath, dezDiasAtras, dezDiasAtras);

			// Dispara rotina agendada (gera o backup automático do dia e poda antigos)
			await handle.runScheduled();
			expect(fs.existsSync(antigoPath)).toBe(false);

			// Segunda chamada no mesmo dia não duplica o backup automático
			const antes = fs.readdirSync(backupsDir);
			await handle.runScheduled();
			const depois = fs.readdirSync(backupsDir);
			expect(depois).toEqual(antes);
			expect(depois.length).toBe(1);

			const baseUrl = `http://127.0.0.1:${handle.port}`;
			const adminHeaders = { authorization: `Bearer ${SECRET}` };

			// Lista pela API admin, baixa e valida conteúdo criptografado
			const listRes = await fetch(`${baseUrl}/admin/backup/automaticos`, { headers: adminHeaders });
			expect(listRes.status).toBe(200);
			const listJson = (await listRes.json()) as {
				suportado: boolean;
				ativo: boolean;
				retencaoDias: number;
				arquivos: { nome: string; automatico: boolean }[];
			};
			expect(listJson.suportado).toBe(true);
			expect(listJson.ativo).toBe(true);
			expect(listJson.retencaoDias).toBe(3);
			expect(listJson.arquivos.length).toBe(1);
			const nome = listJson.arquivos[0]!.nome;
			expect(listJson.arquivos[0]!.automatico).toBe(true);

			const downRes = await fetch(`${baseUrl}/admin/backup/automaticos/${encodeURIComponent(nome)}`, {
				headers: adminHeaders,
			});
			expect(downRes.status).toBe(200);
			const resumo = await inspecionarBackup(new Uint8Array(await downRes.arrayBuffer()), senhaBackup);
			expect(resumo.versaoSistema).toBe(VAULT_VERSION);

			// Bloqueia path traversal e remove arquivo válido
			expect((await fetch(`${baseUrl}/admin/backup/automaticos/..%2Fnfapi.sqlite`, { headers: adminHeaders })).status).toBe(404);
			expect((await fetch(`${baseUrl}/admin/backup/automaticos/${encodeURIComponent(nome)}`, { method: "DELETE", headers: adminHeaders })).status).toBe(200);
			expect(fs.readdirSync(backupsDir)).toEqual([]);
		} finally {
			await handle.closeServer();
		}
	}, 15000);
});
