// Rotas administrativas (/admin/backup*) de Backup & Restore e gerenciamento
// de backups automáticos locais no Docker/Node. Restritas ao Administrador.

import type { Context, Hono } from "hono";
import type { Ctx } from "./app";
import { BackupError, MAX_BACKUP_UPLOAD_BYTES, gerarBackup, inspecionarBackup, restaurarBackup } from "./backup";

type C = Context<Ctx>;

const fail = (c: C, status: 400 | 401 | 404 | 409 | 413 | 422 | 500, code: string, message: string) =>
	c.json({ error: { code, message } }, status);

async function parseJson<T>(body: ArrayBuffer): Promise<T | undefined> {
	try {
		const parsed = JSON.parse(new TextDecoder().decode(body)) as unknown;
		return parsed && typeof parsed === "object" ? (parsed as T) : undefined;
	} catch {
		return undefined;
	}
}

async function lerMultipartBackup(
	c: C,
): Promise<{ bytes: Uint8Array; senha: string; confirmacao: string } | Response> {
	let form: FormData;
	try {
		form = await c.req.formData();
	} catch {
		return fail(c, 400, "requisicao_invalida", "Envie os campos em multipart/form-data.");
	}
	const arquivo = form.get("arquivo");
	const senha = form.get("senha");
	const confirmacao = form.get("confirmacao");
	if (!arquivo || typeof arquivo === "string") {
		return fail(c, 400, "arquivo_ausente", "Selecione o arquivo de backup (.internf).");
	}
	if (typeof senha !== "string") {
		return fail(c, 400, "senha_ausente", "Informe a senha do backup.");
	}
	if (arquivo.size <= 0) {
		return fail(c, 400, "backup_invalido", "O arquivo de backup está vazio.");
	}
	if (arquivo.size > MAX_BACKUP_UPLOAD_BYTES) {
		return fail(c, 413, "backup_grande_demais", "O arquivo de backup ultrapassa o limite de 50 MB.");
	}
	return {
		bytes: new Uint8Array(await arquivo.arrayBuffer()),
		senha,
		confirmacao: typeof confirmacao === "string" ? confirmacao.trim() : "",
	};
}

export function registrarApiBackup(app: Hono<Ctx>) {
	app.post("/admin/backup", async (c) => {
		const body = await parseJson<{ senha?: unknown; incluirDiario?: unknown }>(await c.req.arrayBuffer());
		if (typeof body?.senha !== "string") {
			return fail(c, 400, "requisicao_invalida", "Informe a senha do backup (mínimo 12 caracteres).");
		}
		try {
			const { bytes, nomeArquivo } = await gerarBackup(c.env, {
				senha: body.senha,
				incluirDiario: body.incluirDiario === true,
			});
			return c.body(bytes, 200, {
				"content-type": "application/octet-stream",
				"content-disposition": `attachment; filename="${nomeArquivo}"`,
				"cache-control": "no-store",
			});
		} catch (err) {
			if (err instanceof BackupError) return fail(c, err.status, err.code, err.message);
			throw err;
		}
	});

	app.post("/admin/backup/validar", async (c) => {
		const multipart = await lerMultipartBackup(c);
		if (multipart instanceof Response) return multipart;
		try {
			const resumo = await inspecionarBackup(multipart.bytes, multipart.senha);
			return c.json({ ok: true, resumo });
		} catch (err) {
			if (err instanceof BackupError) return fail(c, err.status, err.code, err.message);
			throw err;
		}
	});

	app.post("/admin/backup/restaurar", async (c) => {
		const multipart = await lerMultipartBackup(c);
		if (multipart instanceof Response) return multipart;
		if (multipart.confirmacao !== "RESTAURAR") {
			return fail(c, 400, "confirmacao_invalida", 'Digite RESTAURAR em maiúsculas para confirmar a restauração.');
		}
		try {
			const { resumo } = await restaurarBackup(c.env, multipart.bytes, multipart.senha, c.get("actor"));
			return c.json({ ok: true, resumo });
		} catch (err) {
			if (err instanceof BackupError) return fail(c, err.status, err.code, err.message);
			throw err;
		}
	});

	app.get("/admin/backup/automaticos", async (c) => {
		const store = c.env.BACKUP_STORE;
		if (!store) {
			return c.json({ suportado: false, ativo: false, retencaoDias: 0, arquivos: [] });
		}
		return c.json({
			suportado: store.suportado,
			ativo: store.ativo,
			retencaoDias: store.retencaoDias,
			arquivos: await store.listar(),
		});
	});

	app.post("/admin/backup/automaticos/executar", async (c) => {
		const store = c.env.BACKUP_STORE;
		if (!store) {
			return fail(c, 409, "backup_nao_suportado", "Backup automático em disco só está disponível no modo Docker/Node.");
		}
		try {
			const arquivo = await store.executarAgora("manual");
			return c.json({ ok: true, arquivo });
		} catch (err) {
			if (err instanceof BackupError) return fail(c, err.status, err.code, err.message);
			throw err;
		}
	});

	app.get("/admin/backup/automaticos/:nome", async (c) => {
		const store = c.env.BACKUP_STORE;
		if (!store) return fail(c, 404, "nao_encontrado", "Backup não encontrado.");
		const nome = c.req.param("nome");
		const bytes = await store.ler(nome);
		if (!bytes) return fail(c, 404, "nao_encontrado", "Arquivo de backup não encontrado.");
		return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
			"content-type": "application/octet-stream",
			"content-disposition": `attachment; filename="${nome.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
			"cache-control": "no-store",
		});
	});

	app.delete("/admin/backup/automaticos/:nome", async (c) => {
		const store = c.env.BACKUP_STORE;
		if (!store) return fail(c, 404, "nao_encontrado", "Backup não encontrado.");
		const nome = c.req.param("nome");
		if (!(await store.remover(nome))) {
			return fail(c, 404, "nao_encontrado", "Arquivo de backup não encontrado.");
		}
		return c.json({ ok: true });
	});
}
