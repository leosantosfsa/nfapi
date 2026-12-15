// Backup & Restore completo e criptografado do Cofre NFapi / InterNF.
//
// Gera e restaura um pacote portátil (.internf) usando apenas APIs Web padrão
// (WebCrypto AES-256-GCM + PBKDF2 SHA-256 + CompressionStream GZip), compatível
// com Cloudflare Workers (D1 + R2) e Node.js 24 (SQLite + disco local).
//
// O certificado A1 e o gatilho de build são decifrados com o VAULT_SECRET de
// origem ao exportar e re-cifrados automaticamente com o VAULT_SECRET do
// destino ao restaurar, permitindo migração segura entre servidores e ambientes.

import type { AppEnv } from "./app";
import { decryptJson, encryptJson } from "./crypto";
import { LOGOTIPO_CHAVE } from "./backup-constantes";
import { VAULT_VERSION, sha256Hex } from "./protocol";
import * as store from "./store";

const MAGIC = new Uint8Array([0x49, 0x4e, 0x54, 0x45, 0x52, 0x4e, 0x46, 0x31]); // "INTERNF1"
const FORMAT_VERSION = 1;
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MIN_PASSWORD_LEN = 12;
const AAD = new TextEncoder().encode("internf-backup/v1");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const MAX_BACKUP_UPLOAD_BYTES = 50 * 1024 * 1024;
const SAFE_BUCKET_KEY_RE = /^(docs\/[A-Za-z0-9][A-Za-z0-9._/-]{0,480}|config\/logotipo|journal\/[A-Za-z0-9._/-]{1,200})$/;

export class BackupError extends Error {
	readonly code: string;
	readonly status: 400 | 409 | 422 | 500;
	constructor(code: string, message: string, status: 400 | 409 | 422 | 500 = 400) {
		super(message);
		this.code = code;
		this.status = status;
	}
}

export interface BackupArquivo {
	key: string;
	contentType: string;
	sha256: string;
	dataB64: string;
}

export interface BackupResumo {
	formato: number;
	versaoSistema: string;
	geradoEm: string;
	incluirDiario: boolean;
	certificado: {
		titular: string;
		documento: { kind: string; id: string };
		validoAte: string;
	} | null;
	contagens: {
		emitidas: number;
		recebidas: number;
		series: number;
		chavesApi: number;
		inutilizacoes: number;
		documentos: number;
		arquivos: number;
		auditoria: number;
	};
	tamanhoBytes: number;
}

export interface LocalBackupFile {
	nome: string;
	tamanho: number;
	criadoEm: string;
	automatico: boolean;
}

export interface BackupStore {
	suportado: boolean;
	ativo: boolean;
	retencaoDias: number;
	listar: () => Promise<LocalBackupFile[]>;
	ler: (nome: string) => Promise<Uint8Array | null>;
	remover: (nome: string) => Promise<boolean>;
	executarAgora: (sufixo?: string) => Promise<LocalBackupFile>;
}

interface BackupCertificatePayload {
	holder_kind: "cnpj" | "cpf";
	holder_id: string;
	common_name: string;
	issuer: string;
	serial_number: string;
	not_before: number;
	not_after: number;
	installed_at: number;
	secrets: store.CertificateSecrets;
}

interface BackupPayload {
	formato: 1;
	versaoSistema: string;
	geradoEm: string;
	incluirDiario: boolean;
	certificado: BackupCertificatePayload | null;
	gatilhoDeBuildUrl: string | null;
	tabelas: {
		settings: Record<string, unknown>[];
		api_keys: Record<string, unknown>[];
		series: Record<string, unknown>[];
		emissions: Record<string, unknown>[];
		inutilizacoes: Record<string, unknown>[];
		dfe_cursores: Record<string, unknown>[];
		dfe_documentos: Record<string, unknown>[];
		recebidas: Record<string, unknown>[];
		documents: Record<string, unknown>[];
		audit: Record<string, unknown>[];
	};
	arquivos: BackupArquivo[];
}

function bytesToBase64(bytes: Uint8Array): string {
	let s = "";
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		s += String.fromCharCode(...bytes.subarray(i, i + chunk));
	}
	return btoa(s);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

async function gzipCompress(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
	const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new CompressionStream("gzip"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gzipDecompress(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
	const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("gzip"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

function validarSenha(senha: string): string {
	const limpa = typeof senha === "string" ? senha.trim() : "";
	if (limpa.length < MIN_PASSWORD_LEN) {
		throw new BackupError(
			"senha_backup_fraca",
			`A senha do backup precisa ter no mínimo ${MIN_PASSWORD_LEN} caracteres.`,
			400,
		);
	}
	return limpa;
}

async function derivarChaveBackup(senha: string, salt: Uint8Array, usage: ("encrypt" | "decrypt")[]): Promise<CryptoKey> {
	const base = await crypto.subtle.importKey("raw", encoder.encode(senha), "PBKDF2", false, ["deriveKey"]);
	return crypto.subtle.deriveKey(
		{
			name: "PBKDF2",
			hash: "SHA-256",
			salt: new Uint8Array(salt),
			iterations: PBKDF2_ITERATIONS,
		},
		base,
		{ name: "AES-GCM", length: 256 },
		false,
		usage,
	);
}

async function selarPayload(payload: BackupPayload, senha: string): Promise<Uint8Array<ArrayBuffer>> {
	const comprimido = await gzipCompress(encoder.encode(JSON.stringify(payload)));
	const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
	const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
	const key = await derivarChaveBackup(senha, salt, ["encrypt"]);
	const cifrado = new Uint8Array(
		await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, key, comprimido),
	);
	const out = new Uint8Array(MAGIC.length + 1 + SALT_BYTES + IV_BYTES + cifrado.byteLength);
	let offset = 0;
	out.set(MAGIC, offset);
	offset += MAGIC.length;
	out[offset] = FORMAT_VERSION;
	offset += 1;
	out.set(salt, offset);
	offset += SALT_BYTES;
	out.set(iv, offset);
	offset += IV_BYTES;
	out.set(cifrado, offset);
	return out;
}

function validarChaveBucket(key: string): boolean {
	return SAFE_BUCKET_KEY_RE.test(key) && !key.includes("..") && !key.includes("//") && !key.includes("\0");
}

async function abrirPayload(bytes: Uint8Array, senha: string): Promise<BackupPayload> {
	const limpa = validarSenha(senha);
	const headerLen = MAGIC.length + 1 + SALT_BYTES + IV_BYTES;
	if (bytes.byteLength <= headerLen + 16) {
		throw new BackupError("backup_invalido", "Arquivo de backup inválido ou incompleto.", 400);
	}
	for (let i = 0; i < MAGIC.length; i++) {
		if (bytes[i] !== MAGIC[i]) {
			throw new BackupError("backup_invalido", "Arquivo não reconhecido como backup InterNF.", 400);
		}
	}
	if (bytes[MAGIC.length] !== FORMAT_VERSION) {
		throw new BackupError("backup_versao_incompativel", "Versão de arquivo de backup não suportada.", 400);
	}

	let offset = MAGIC.length + 1;
	const salt = bytes.subarray(offset, offset + SALT_BYTES);
	offset += SALT_BYTES;
	const iv = bytes.subarray(offset, offset + IV_BYTES);
	offset += IV_BYTES;
	const ciphertext = bytes.subarray(offset);

	let comprimido: ArrayBuffer;
	try {
		const key = await derivarChaveBackup(limpa, salt, ["decrypt"]);
		comprimido = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: new Uint8Array(iv), additionalData: AAD },
			key,
			new Uint8Array(ciphertext),
		);
	} catch {
		throw new BackupError("backup_senha_incorreta", "Senha do backup incorreta ou arquivo corrompido.", 422);
	}

	let jsonText: string;
	try {
		jsonText = decoder.decode(await gzipDecompress(new Uint8Array(comprimido)));
	} catch {
		throw new BackupError("backup_corrompido", "Falha ao descompactar os dados do backup.", 422);
	}

	let payload: BackupPayload;
	try {
		payload = JSON.parse(jsonText) as BackupPayload;
	} catch {
		throw new BackupError("backup_corrompido", "Conteúdo JSON do backup inválido.", 422);
	}

	if (payload?.formato !== 1 || !payload.tabelas || !Array.isArray(payload.arquivos)) {
		throw new BackupError("backup_corrompido", "Estrutura interna do backup inválida.", 422);
	}

	const chaves = new Set<string>();
	for (const arq of payload.arquivos) {
		if (typeof arq?.key !== "string" || !validarChaveBucket(arq.key)) {
			throw new BackupError("backup_corrompido", `Chave de arquivo inválida no backup: ${String(arq?.key ?? "")}`, 422);
		}
		if (chaves.has(arq.key)) {
			throw new BackupError("backup_corrompido", `Arquivo duplicado no backup: ${arq.key}`, 422);
		}
		chaves.add(arq.key);
		if (typeof arq.dataB64 !== "string" || typeof arq.sha256 !== "string") {
			throw new BackupError("backup_corrompido", `Dados inválidos no arquivo ${arq.key}.`, 422);
		}
		let bin: Uint8Array<ArrayBuffer>;
		try {
			bin = base64ToBytes(arq.dataB64);
		} catch {
			throw new BackupError("backup_corrompido", `Base64 inválido no arquivo ${arq.key}.`, 422);
		}
		const hash = await sha256Hex(bin.buffer);
		if (hash.toLowerCase() !== arq.sha256.toLowerCase()) {
			throw new BackupError("backup_corrompido", `Integridade SHA-256 divergente em ${arq.key}.`, 422);
		}
	}

	return payload;
}

function resumirPayload(payload: BackupPayload, tamanhoBytes: number): BackupResumo {
	return {
		formato: payload.formato,
		versaoSistema: payload.versaoSistema,
		geradoEm: payload.geradoEm,
		incluirDiario: Boolean(payload.incluirDiario),
		certificado: payload.certificado
			? {
					titular: payload.certificado.common_name,
					documento: { kind: payload.certificado.holder_kind, id: payload.certificado.holder_id },
					validoAte: new Date(payload.certificado.not_after).toISOString(),
				}
			: null,
		contagens: {
			emitidas: payload.tabelas.emissions?.length ?? 0,
			recebidas: payload.tabelas.recebidas?.length ?? 0,
			series: payload.tabelas.series?.length ?? 0,
			chavesApi: payload.tabelas.api_keys?.length ?? 0,
			inutilizacoes: payload.tabelas.inutilizacoes?.length ?? 0,
			documentos: payload.tabelas.documents?.length ?? 0,
			arquivos: payload.arquivos.length,
			auditoria: payload.tabelas.audit?.length ?? 0,
		},
		tamanhoBytes,
	};
}

async function allRows(db: D1Database, sql: string): Promise<Record<string, unknown>[]> {
	const { results } = await db.prepare(sql).all<Record<string, unknown>>();
	return results;
}

export async function gerarBackup(
	env: AppEnv,
	opts: { senha: string; incluirDiario?: boolean; sufixoArquivo?: string; actor?: string },
): Promise<{ bytes: Uint8Array<ArrayBuffer>; nomeArquivo: string; resumo: BackupResumo }> {
	const senha = validarSenha(opts.senha);
	const incluirDiario = Boolean(opts.incluirDiario);

	const [
		certRow,
		settingsRows,
		apiKeysRows,
		seriesRows,
		emissionsRows,
		inutilizacoesRows,
		dfeCursoresRows,
		dfeDocsRows,
		recebidasRows,
		documentsRows,
		auditRows,
	] = await Promise.all([
		env.DB.prepare("SELECT * FROM certificate WHERE id = 1").first<{
			ciphertext: string;
			iv: string;
			holder_kind: "cnpj" | "cpf";
			holder_id: string;
			common_name: string;
			issuer: string;
			serial_number: string;
			not_before: number;
			not_after: number;
			installed_at: number;
		}>(),
		allRows(env.DB, "SELECT key, value FROM settings ORDER BY key"),
		allRows(env.DB, "SELECT id, name, prefix, key_hash, scope, created_at, last_used_at, revoked_at FROM api_keys ORDER BY created_at"),
		allRows(env.DB, "SELECT doc_id, kind, environment, serie, last_number, label, created_at FROM series ORDER BY doc_id, kind, environment, serie"),
		allRows(
			env.DB,
			`SELECT id, doc_id, kind, environment, reference, serie, number, document_id, status, access_key, fiscal_number,
			        messages, document_key, journal_key, created_at, updated_at, request_hash, protocol, extra,
			        issued_at, issued_day, value, recipient_doc, recipient_name, summarized, fiscal
			 FROM emissions ORDER BY created_at`,
		),
		allRows(
			env.DB,
			`SELECT id, doc_id, kind, environment, serie, first_number, last_number, protocol, justification, document_key, created_at
			 FROM inutilizacoes ORDER BY created_at`,
		),
		allRows(
			env.DB,
			`SELECT doc_id, environment, uf, auto, auto_ciencia, ult_nsu, max_nsu, next_at, last_at, last_code, last_message, pontuais, lacunas
			 FROM dfe_cursores ORDER BY doc_id, environment`,
		),
		allRows(
			env.DB,
			`SELECT seq, doc_id, environment, nsu, schema, kind, access_key, event_type, event_seq, detail, document_key, received_at
			 FROM dfe_documentos ORDER BY seq`,
		),
		allRows(
			env.DB,
			`SELECT id, doc_id, environment, access_key, seq, role, emit_doc, emit_name, emit_ie, issued_at, operation,
			        value, situation, protocol, authorized_at, summary_key, xml_key, extra, created_at, updated_at, fiscal
			 FROM recebidas ORDER BY seq`,
		),
		allRows(env.DB, "SELECT key, content_type, size, sha256, meta, created_at FROM documents ORDER BY created_at"),
		allRows(env.DB, "SELECT id, at, action, actor, outcome, detail FROM audit ORDER BY id"),
	]);

	let certificado: BackupCertificatePayload | null = null;
	if (certRow) {
		const secrets = await decryptJson<store.CertificateSecrets>(env.VAULT_SECRET, certRow.iv, certRow.ciphertext);
		certificado = {
			holder_kind: certRow.holder_kind,
			holder_id: certRow.holder_id,
			common_name: certRow.common_name,
			issuer: certRow.issuer,
			serial_number: certRow.serial_number,
			not_before: certRow.not_before,
			not_after: certRow.not_after,
			installed_at: certRow.installed_at,
			secrets,
		};
	}

	let gatilhoDeBuildUrl: string | null = null;
	const rawSettings: Record<string, unknown>[] = [];
	for (const row of settingsRows) {
		const k = row.key;
		if (k === "versao_publicada") continue;
		if (k === "gatilho_de_build" && typeof row.value === "string") {
			try {
				const parsed = JSON.parse(row.value) as { iv: string; ciphertext: string };
				gatilhoDeBuildUrl = (await decryptJson<{ url: string }>(env.VAULT_SECRET, parsed.iv, parsed.ciphertext)).url;
			} catch {
				gatilhoDeBuildUrl = null;
			}
			continue;
		}
		rawSettings.push(row);
	}

	const bucketKeys = new Map<string, string>();
	for (const doc of documentsRows) {
		if (typeof doc.key === "string" && doc.key) {
			bucketKeys.set(`docs/${doc.key}`, typeof doc.content_type === "string" ? doc.content_type : "application/octet-stream");
		}
	}
	bucketKeys.set(LOGOTIPO_CHAVE, "application/octet-stream");

	if (incluirDiario) {
		for (const em of emissionsRows) {
			if (typeof em.journal_key === "string" && em.journal_key.startsWith("journal/")) {
				bucketKeys.set(em.journal_key, "application/json");
			}
		}
	}

	const arquivos: BackupArquivo[] = [];
	for (const [key, fallbackCt] of bucketKeys) {
		const obj = await env.DOCS.get(key);
		if (!obj) continue;
		const bin = new Uint8Array(await obj.arrayBuffer());
		const contentType = obj.httpMetadata?.contentType || fallbackCt;
		arquivos.push({
			key,
			contentType,
			sha256: await sha256Hex(bin.buffer),
			dataB64: bytesToBase64(bin),
		});
	}

	const agora = new Date();
	const payload: BackupPayload = {
		formato: FORMAT_VERSION,
		versaoSistema: VAULT_VERSION,
		geradoEm: agora.toISOString(),
		incluirDiario,
		certificado,
		gatilhoDeBuildUrl,
		tabelas: {
			settings: rawSettings,
			api_keys: apiKeysRows,
			series: seriesRows,
			emissions: emissionsRows,
			inutilizacoes: inutilizacoesRows,
			dfe_cursores: dfeCursoresRows,
			dfe_documentos: dfeDocsRows,
			recebidas: recebidasRows,
			documents: documentsRows,
			audit: auditRows,
		},
		arquivos,
	};

	const bytes = await selarPayload(payload, senha);
	const resumo = resumirPayload(payload, bytes.byteLength);
	const diaBr = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
	const sufixo = (opts.sufixoArquivo ?? agora.toISOString().slice(11, 19).replace(/:/g, "")).replace(/[^0-9a-z_-]/gi, "").toLowerCase() || "manual";
	const nomeArquivo = `internf-backup-${diaBr}-${sufixo}.internf`;

	await store.audit(env.DB, {
		action: "backup.export",
		actor: opts.actor ?? "admin",
		outcome: "ok",
		detail: { arquivos: arquivos.length, emitidas: resumo.contagens.emitidas, incluirDiario },
	});

	return { bytes, nomeArquivo, resumo };
}

export async function inspecionarBackup(bytes: Uint8Array, senha: string): Promise<BackupResumo> {
	const payload = await abrirPayload(bytes, senha);
	return resumirPayload(payload, bytes.byteLength);
}

const COLUNAS_POR_TABELA = {
	settings: ["key", "value"],
	api_keys: ["id", "name", "prefix", "key_hash", "scope", "created_at", "last_used_at", "revoked_at"],
	series: ["doc_id", "kind", "environment", "serie", "last_number", "label", "created_at"],
	emissions: [
		"id", "doc_id", "kind", "environment", "reference", "serie", "number", "document_id", "status",
		"access_key", "fiscal_number", "messages", "document_key", "journal_key", "created_at", "updated_at",
		"request_hash", "protocol", "extra", "issued_at", "issued_day", "value", "recipient_doc", "recipient_name",
		"summarized", "fiscal",
	],
	inutilizacoes: [
		"id", "doc_id", "kind", "environment", "serie", "first_number", "last_number",
		"protocol", "justification", "document_key", "created_at",
	],
	dfe_cursores: [
		"doc_id", "environment", "uf", "auto", "auto_ciencia", "ult_nsu", "max_nsu",
		"next_at", "last_at", "last_code", "last_message", "pontuais", "lacunas",
	],
	dfe_documentos: [
		"seq", "doc_id", "environment", "nsu", "schema", "kind", "access_key",
		"event_type", "event_seq", "detail", "document_key", "received_at",
	],
	recebidas: [
		"id", "doc_id", "environment", "access_key", "seq", "role", "emit_doc", "emit_name", "emit_ie",
		"issued_at", "operation", "value", "situation", "protocol", "authorized_at", "summary_key",
		"xml_key", "extra", "created_at", "updated_at", "fiscal",
	],
	documents: ["key", "content_type", "size", "sha256", "meta", "created_at"],
	audit: ["id", "at", "action", "actor", "outcome", "detail"],
} as const;

type TabelaNome = keyof typeof COLUNAS_POR_TABELA;

function montarInserts(
	db: D1Database,
	tabela: TabelaNome,
	rows: Record<string, unknown>[] | undefined,
): D1PreparedStatement[] {
	if (!rows?.length) return [];
	const colunas = COLUNAS_POR_TABELA[tabela];
	const placeholders = colunas.map(() => "?").join(", ");
	const sql = `INSERT INTO ${tabela} (${colunas.join(", ")}) VALUES (${placeholders})`;
	return rows.map((row) => db.prepare(sql).bind(...colunas.map((col) => (col in row ? row[col] : null))));
}

export async function restaurarBackup(
	env: AppEnv,
	bytes: Uint8Array,
	senha: string,
	actor = "admin",
): Promise<{ resumo: BackupResumo }> {
	const payload = await abrirPayload(bytes, senha);

	let certEncrypted: { iv: string; ciphertext: string } | null = null;
	if (payload.certificado) {
		certEncrypted = await encryptJson(env.VAULT_SECRET, payload.certificado.secrets);
	}

	let hookEncryptedJson: string | null = null;
	if (payload.gatilhoDeBuildUrl) {
		hookEncryptedJson = JSON.stringify(await encryptJson(env.VAULT_SECRET, { url: payload.gatilhoDeBuildUrl }));
	}

	// Lista chaves antigas no bucket para limpar objetos órfãos que não existem no backup.
	const antigas = new Set<string>([LOGOTIPO_CHAVE]);
	const [antigosDocs, antigosJornais] = await Promise.all([
		allRows(env.DB, "SELECT key FROM documents"),
		allRows(env.DB, "SELECT DISTINCT journal_key FROM emissions WHERE journal_key IS NOT NULL"),
	]);
	for (const d of antigosDocs) {
		if (typeof d.key === "string" && d.key) antigas.add(`docs/${d.key}`);
	}
	for (const e of antigosJornais) {
		if (typeof e.journal_key === "string" && e.journal_key) antigas.add(e.journal_key);
	}

	const restauradas = new Set(payload.arquivos.map((a) => a.key));
	const paraRemover = [...antigas].filter((k) => !restauradas.has(k));
	for (let i = 0; i < paraRemover.length; i += 200) {
		await env.DOCS.delete(paraRemover.slice(i, i + 200));
	}

	for (const arq of payload.arquivos) {
		const bin = base64ToBytes(arq.dataB64);
		await env.DOCS.put(arq.key, bin, { httpMetadata: { contentType: arq.contentType } });
	}

	const stmts: D1PreparedStatement[] = [
		env.DB.prepare("DELETE FROM exportacoes"),
		env.DB.prepare("DELETE FROM dfe_documentos"),
		env.DB.prepare("DELETE FROM recebidas"),
		env.DB.prepare("DELETE FROM dfe_cursores"),
		env.DB.prepare("DELETE FROM inutilizacoes"),
		env.DB.prepare("DELETE FROM emissions"),
		env.DB.prepare("DELETE FROM series"),
		env.DB.prepare("DELETE FROM api_keys"),
		env.DB.prepare("DELETE FROM documents"),
		env.DB.prepare("DELETE FROM settings"),
		env.DB.prepare("DELETE FROM audit"),
		env.DB.prepare("DELETE FROM certificate"),
	];

	const tabelas: TabelaNome[] = [
		"settings",
		"api_keys",
		"series",
		"emissions",
		"inutilizacoes",
		"dfe_cursores",
		"dfe_documentos",
		"recebidas",
		"documents",
		"audit",
	];
	for (const tabela of tabelas) {
		stmts.push(...montarInserts(env.DB, tabela, payload.tabelas[tabela]));
	}

	if (payload.certificado && certEncrypted) {
		const c = payload.certificado;
		stmts.push(
			env.DB
				.prepare(
					`INSERT INTO certificate
					 (id, ciphertext, iv, holder_kind, holder_id, common_name, issuer, serial_number, not_before, not_after, installed_at)
					 VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				)
				.bind(
					certEncrypted.ciphertext,
					certEncrypted.iv,
					c.holder_kind,
					c.holder_id,
					c.common_name,
					c.issuer,
					c.serial_number,
					c.not_before,
					c.not_after,
					c.installed_at,
				),
		);
	}

	if (hookEncryptedJson) {
		stmts.push(
			env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('gatilho_de_build', ?)").bind(
				hookEncryptedJson,
			),
		);
	}

	await env.DB.batch(stmts);

	const resumo = resumirPayload(payload, bytes.byteLength);
	await store.audit(env.DB, {
		action: "backup.restore",
		actor,
		outcome: "ok",
		detail: {
			geradoEm: resumo.geradoEm,
			emitidas: resumo.contagens.emitidas,
			recebidas: resumo.contagens.recebidas,
			arquivos: resumo.contagens.arquivos,
		},
	});

	return { resumo };
}
