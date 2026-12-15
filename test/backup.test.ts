import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { type AppEnv, createApp } from "../src/app";
import { INTERNF_LOGO_PNG } from "../src/setup/page";
import * as store from "../src/store";
import { CNPJ_TESTE, SENHA_TESTE, pfxModerno } from "./helpers";

const ORIGIN = "https://cofre.exemplo.workers.dev";
const OUTRO_SEGREDO = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";
const SENHA_BACKUP = "BackupForte#2026!";
const SENHA_CONTADOR = "contador-teste-forte-2026";
type Json = Record<string, any>;

const fakeTransport = {
	async transmit() {
		throw new Error("não deveria transmitir neste teste");
	},
};

let app: ReturnType<typeof createApp>;

async function limparTudo(destinoEnv: AppEnv = env) {
	const docs = await destinoEnv.DB.prepare("SELECT key FROM documents").all<{ key: string }>();
	const journals = await destinoEnv.DB.prepare("SELECT DISTINCT journal_key FROM emissions WHERE journal_key IS NOT NULL").all<{ journal_key: string }>();
	const keysToDelete = [
		"config/logotipo",
		...docs.results.map((d) => `docs/${d.key}`),
		...journals.results.map((j) => j.journal_key),
	];
	if (keysToDelete.length) await destinoEnv.DOCS.delete(keysToDelete);
	await destinoEnv.DB.batch(
		[
			"exportacoes",
			"dfe_documentos",
			"recebidas",
			"dfe_cursores",
			"inutilizacoes",
			"emissions",
			"series",
			"api_keys",
			"documents",
			"settings",
			"audit",
			"certificate",
		].map((t) => destinoEnv.DB.prepare(`DELETE FROM ${t}`)),
	);
}

beforeEach(async () => {
	app = createApp(() => fakeTransport);
	await limparTudo(env);
});

const admin = (path: string, init: RequestInit = {}, secret = env.VAULT_SECRET) =>
	app.request(ORIGIN + path, { ...init, headers: { ...init.headers, authorization: `Bearer ${secret}` } }, { ...env, VAULT_SECRET: secret });

describe("backup e restauração criptografados", () => {
	it("exporta, valida em pré-visualização e restaura todo o cofre mesmo com outro VAULT_SECRET", async () => {
		// 1. Popula todo o estado do cofre de origem
		const pfxForm = new FormData();
		pfxForm.append("pfx", new File([pfxModerno()], "a1.pfx"));
		pfxForm.append("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: pfxForm })).status).toBe(200);
		expect((await admin("/admin/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ allowProduction: true }) })).status).toBe(200);
		expect(
			(
				await admin("/admin/atualizacao/gatilho", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ url: "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/hook_teste_123456" }),
				})
			).status,
		).toBe(200);
		expect(
			(
				await admin("/admin/contador", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ senha: SENHA_CONTADOR }),
				})
			).status,
		).toBe(200);
		expect(
			(
				await admin("/admin/series", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ modelo: "nfe", ambiente: "producao", serie: 3, proximoNumero: 42, descricao: "Matriz" }),
				})
			).status,
		).toBe(200);

		const chaveRes = await admin("/admin/chaves", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ nome: "ERP Matriz", escopo: "completo" }),
		});
		const apiKey = ((await chaveRes.json()) as { chave: { valor: string } }).chave.valor;

		const logoRes = await admin("/admin/logotipo", {
			method: "PUT",
			headers: { "content-type": "image/png" },
			body: INTERNF_LOGO_PNG as Uint8Array<ArrayBuffer>,
		});
		expect(logoRes.status).toBe(200);

		const xmlKey = "nfe/producao/2026/12/35261211222333000181550030000000411000000010-nfe.xml";
		const xmlConteudo = "<nfeProc><NFe><infNFe/></NFe></nfeProc>";
		await store.putDocument(env.DB, env.DOCS, {
			key: xmlKey,
			body: new TextEncoder().encode(xmlConteudo).buffer as ArrayBuffer,
			contentType: "application/xml",
			meta: { tipo: "nfe", serie: "3", numero: 41, valor: 199.9, emitidaEm: "2026-12-10T10:00:00-03:00" },
		});
		const journalKey = await store.writeJournal(env.DOCS, { rota: "autorizacao", ok: true });
		await env.DB.prepare(
			`INSERT INTO emissions (id, doc_id, kind, environment, reference, serie, number, document_id, status, access_key, fiscal_number, document_key, journal_key, created_at, updated_at, extra, issued_at, issued_day, value)
			 VALUES ('nfe_bkp_1', ?, 'nfe', 'producao', 'ref-bkp-1', '3', 41, 'NFe1', 'autorizada', '35261211222333000181550030000000411000000010', '41', ?, ?, ?, ?, '{}', '2026-12-10T10:00:00-03:00', '2026-12-10', 199.9)`,
		)
			.bind(CNPJ_TESTE, xmlKey, journalKey, Date.now(), Date.now())
			.run();

		// 2. Perfil Contador não pode gerar ou restaurar backups
		const contadorSemPerm = await app.request(
			`${ORIGIN}/admin/backup`,
			{
				method: "POST",
				headers: { authorization: `Bearer ${SENHA_CONTADOR}`, "content-type": "application/json" },
				body: JSON.stringify({ senha: SENHA_BACKUP }),
			},
			env,
		);
		expect(contadorSemPerm.status).toBe(403);

		// 3. Gera o backup criptografado (com diário)
		const exportRes = await admin("/admin/backup", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ senha: SENHA_BACKUP, incluirDiario: true }),
		});
		expect(exportRes.status).toBe(200);
		expect(exportRes.headers.get("content-disposition")).toMatch(/internf-backup-.*\.internf/);
		const backupBytes = new Uint8Array(await exportRes.arrayBuffer());
		expect(new TextDecoder().decode(backupBytes.slice(0, 8))).toBe("INTERNF1");

		// 4. Valida erro com senha errada e erro sem confirmação RESTAURAR
		const badForm = new FormData();
		badForm.append("arquivo", new File([backupBytes], "backup.internf"));
		badForm.append("senha", "SenhaErradaComMaisDe12Chars");
		expect((await admin("/admin/backup/validar", { method: "POST", body: badForm })).status).toBe(422);

		// 5. Limpa completamente o banco e o bucket de destino (novo cofre com OUTRO_SEGREDO)
		await limparTudo(env);
		await expect((await admin("/admin/status", {}, OUTRO_SEGREDO)).json()).resolves.toMatchObject({
			certificate: null,
			allowProduction: false,
		});

		// Pré-visualização antes de restaurar
		const previewForm = new FormData();
		previewForm.append("arquivo", new File([backupBytes], "backup.internf"));
		previewForm.append("senha", SENHA_BACKUP);
		const previewRes = await admin("/admin/backup/validar", { method: "POST", body: previewForm }, OUTRO_SEGREDO);
		expect(previewRes.status).toBe(200);
		const previewJson = (await previewRes.json()) as Json;
		expect(previewJson.resumo.certificado.documento.id).toBe(CNPJ_TESTE);
		expect(previewJson.resumo.contagens).toMatchObject({
			emitidas: 1,
			series: 1,
			chavesApi: 1,
			documentos: 1,
			arquivos: 3, // xml + logotipo + journal
		});

		// Confirmação ausente é recusada
		const noConfirmForm = new FormData();
		noConfirmForm.append("arquivo", new File([backupBytes], "backup.internf"));
		noConfirmForm.append("senha", SENHA_BACKUP);
		noConfirmForm.append("confirmacao", "nao");
		expect((await admin("/admin/backup/restaurar", { method: "POST", body: noConfirmForm }, OUTRO_SEGREDO)).status).toBe(400);

		// 6. Restaura no cofre com OUTRO_SEGREDO
		const restoreForm = new FormData();
		restoreForm.append("arquivo", new File([backupBytes], "backup.internf"));
		restoreForm.append("senha", SENHA_BACKUP);
		restoreForm.append("confirmacao", "RESTAURAR");
		const restoreRes = await admin("/admin/backup/restaurar", { method: "POST", body: restoreForm }, OUTRO_SEGREDO);
		expect(restoreRes.status).toBe(200);

		// 7. Confere que todo o estado funciona com o novo VAULT_SECRET
		const loadedCert = await store.loadCertificate(env.DB, OUTRO_SEGREDO);
		expect(loadedCert?.holder.id).toBe(CNPJ_TESTE);
		expect(loadedCert?.secrets.privateKeyPem).toContain("PRIVATE KEY");

		const statusNovo = (await (await admin("/admin/status", {}, OUTRO_SEGREDO)).json()) as Json;
		expect(statusNovo.allowProduction).toBe(true);
		expect(statusNovo.certificate.holder.id).toBe(CNPJ_TESTE);

		// Gatilho de build re-cifrado para OUTRO_SEGREDO
		const atuRes = (await (await admin("/admin/atualizacao", {}, OUTRO_SEGREDO)).json()) as Json;
		expect(atuRes.gatilhoConfigurado).toBe(true);

		// Chave de API e logotipo restaurados funcionam normalmente
		const cofreRes = await app.request(
			`${ORIGIN}/v1/cofre`,
			{ headers: { authorization: `Bearer ${apiKey}` } },
			{ ...env, VAULT_SECRET: OUTRO_SEGREDO },
		);
		expect(cofreRes.status).toBe(200);
		expect(((await cofreRes.json()) as Json).logotipo).toBe(true);

		// Documento XML + diário restaurados no R2
		const docRestaurado = await store.getDocument(env.DOCS, xmlKey);
		expect(await docRestaurado?.text()).toBe(xmlConteudo);
		expect(await env.DOCS.get(journalKey)).not.toBeNull();

		// Senha do Contador restaurada
		const contStatus = await app.request(
			`${ORIGIN}/admin/status`,
			{ headers: { authorization: `Bearer ${SENHA_CONTADOR}` } },
			{ ...env, VAULT_SECRET: OUTRO_SEGREDO },
		);
		expect(contStatus.status).toBe(200);

		// Auditoria registra backup.restore
		const auditJson = (await (await admin("/admin/audit", {}, OUTRO_SEGREDO)).json()) as Json;
		expect(auditJson.entries.some((e: Json) => e.action === "backup.restore" && e.outcome === "ok")).toBe(true);
	});
});
