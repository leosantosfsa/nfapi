// Armazenamento e rotação diária automática de backups no runtime Node.js (Docker / Portainer).
// Grava arquivos .internf em BACKUPS_DIR (padrão /data/backups) de forma atômica.

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AppEnv } from "../app";
import { BackupError, type BackupStore, type LocalBackupFile, gerarBackup } from "../backup";

const NOME_SEGURO_RE = /^internf-backup-\d{4}-\d{2}-\d{2}-[0-9a-z_-]+\.internf$/;

export interface FsBackupStore extends BackupStore {
	executarDiarioSeNecessario: () => Promise<LocalBackupFile | null>;
}

function resolverArquivoSeguro(backupsDir: string, nome: string): string | null {
	if (!NOME_SEGURO_RE.test(nome)) return null;
	const base = path.resolve(backupsDir);
	const resolved = path.resolve(base, nome);
	if (!resolved.startsWith(base + path.sep)) return null;
	return resolved;
}

function diaBrasilia(agora = new Date()): string {
	return new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

async function gravarAtomico(destino: string, data: Uint8Array): Promise<void> {
	await fs.promises.mkdir(path.dirname(destino), { recursive: true });
	const tmp = `${destino}.tmp-${randomUUID()}`;
	try {
		await fs.promises.writeFile(tmp, data);
		await fs.promises.rename(tmp, destino);
	} catch (err) {
		await fs.promises.rm(tmp, { force: true }).catch(() => undefined);
		throw err;
	}
}

export function createFsBackupStore(opts: {
	backupsDir: string;
	password?: string;
	retentionDays?: number;
	getEnv: () => AppEnv;
}): FsBackupStore {
	const backupsDir = path.resolve(opts.backupsDir);
	const senha = opts.password?.trim() ?? "";
	const ativo = senha.length >= 12;
	const retencaoDias = Math.min(Math.max(Math.trunc(opts.retentionDays ?? 7) || 7, 1), 365);

	fs.mkdirSync(backupsDir, { recursive: true });

	const listar = async (): Promise<LocalBackupFile[]> => {
		let entries: fs.Dirent[];
		try {
			entries = await fs.promises.readdir(backupsDir, { withFileTypes: true });
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
			throw err;
		}
		const lista: LocalBackupFile[] = [];
		for (const item of entries) {
			if (!item.isFile() || !NOME_SEGURO_RE.test(item.name)) continue;
			const full = path.join(backupsDir, item.name);
			const st = await fs.promises.stat(full).catch(() => null);
			if (!st) continue;
			lista.push({
				nome: item.name,
				tamanho: st.size,
				criadoEm: st.mtime.toISOString(),
				automatico: item.name.endsWith("-auto.internf"),
			});
		}
		return lista.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
	};

	const podarAntigos = async (agora = new Date()): Promise<void> => {
		const limiteMs = agora.getTime() - retencaoDias * 86_400_000;
		const atuais = await listar();
		for (const arq of atuais) {
			if (!arq.automatico) continue;
			if (new Date(arq.criadoEm).getTime() < limiteMs) {
				const full = resolverArquivoSeguro(backupsDir, arq.nome);
				if (full) await fs.promises.rm(full, { force: true }).catch(() => undefined);
			}
		}
	};

	const ler = async (nome: string): Promise<Uint8Array | null> => {
		const full = resolverArquivoSeguro(backupsDir, nome);
		if (!full) return null;
		try {
			const buf = await fs.promises.readFile(full);
			return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
			throw err;
		}
	};

	const remover = async (nome: string): Promise<boolean> => {
		const full = resolverArquivoSeguro(backupsDir, nome);
		if (!full) return false;
		try {
			await fs.promises.unlink(full);
			return true;
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
			throw err;
		}
	};

	const executarAgora = async (sufixo = "auto"): Promise<LocalBackupFile> => {
		if (!ativo) {
			throw new BackupError(
				"backup_nao_configurado",
				"Defina BACKUP_PASSWORD (mínimo 12 caracteres) no ambiente do servidor para gerar backups automáticos.",
				409,
			);
		}
		const gerado = await gerarBackup(opts.getEnv(), {
			senha,
			incluirDiario: false,
			sufixoArquivo: sufixo,
			actor: "scheduler:backup",
		});
		const destino = resolverArquivoSeguro(backupsDir, gerado.nomeArquivo);
		if (!destino) throw new BackupError("backup_invalido", "Nome de arquivo de backup inválido.", 500);
		await gravarAtomico(destino, gerado.bytes);
		await podarAntigos();
		const st = await fs.promises.stat(destino);
		return {
			nome: gerado.nomeArquivo,
			tamanho: st.size,
			criadoEm: st.mtime.toISOString(),
			automatico: gerado.nomeArquivo.endsWith("-auto.internf"),
		};
	};

	const executarDiarioSeNecessario = async (): Promise<LocalBackupFile | null> => {
		if (!ativo) return null;
		const prefixoHoje = `internf-backup-${diaBrasilia()}-`;
		const atuais = await listar();
		if (atuais.some((a) => a.automatico && a.nome.startsWith(prefixoHoje))) {
			return null;
		}
		return executarAgora("auto");
	};

	return {
		suportado: true,
		ativo,
		retencaoDias,
		listar,
		ler,
		remover,
		executarAgora,
		executarDiarioSeNecessario,
	};
}
