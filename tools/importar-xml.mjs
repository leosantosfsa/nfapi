#!/usr/bin/env node
// Importa em lotes todo o histórico de XMLs de NF-e (nfeProc, resNFe,
// procEventoNFe e resEvento) de uma pasta para o cofre InterNF.
//
// Uso:
//   VAULT_SECRET="..." node tools/importar-xml.mjs "C:\ProgramData\SLFProfile\62863396000158" https://nf.rg6.com.br [--ambiente producao|homologacao] [--secret <segredo>]

import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
	const pos = [];
	let ambiente = "producao";
	let secret = process.env.VAULT_SECRET ?? "";
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === "--ambiente" && argv[i + 1]) {
			ambiente = argv[++i];
		} else if (a === "--secret" && argv[i + 1]) {
			secret = argv[++i];
		} else {
			pos.push(a);
		}
	}
	return { pasta: pos[0], baseUrl: (pos[1] ?? "").replace(/\/+$/, ""), ambiente, secret: secret.trim() };
}

function coletarXmls(dir) {
	const saida = [];
	const pilha = [dir];
	while (pilha.length > 0) {
		const atual = pilha.pop();
		for (const item of fs.readdirSync(atual, { withFileTypes: true })) {
			const full = path.join(atual, item.name);
			if (item.isDirectory()) pilha.push(full);
			else if (item.isFile() && /\.xml$/i.test(item.name)) {
				const st = fs.statSync(full);
				if (st.size > 0) saida.push({ path: full, name: item.name, size: st.size });
			}
		}
	}
	return saida;
}

function prioridade(filePath) {
	const fd = fs.openSync(filePath, "r");
	try {
		const buf = Buffer.alloc(512);
		const n = fs.readSync(fd, buf, 0, 512, 0);
		const txt = buf.toString("utf8", 0, n).replace(/<\?xml[^?]*\?>/i, "");
		const m = /<([A-Za-z0-9_:]+)[\s>]/.exec(txt);
		const root = m ? m[1].replace(/^.*:/, "") : "";
		if (root === "nfeProc" || root === "cteProc" || root === "NFSe" || root === "CompNFSe") return 0;
		if (root === "resNFe") return 1;
		if (root === "procEventoNFe" || root === "procEventoCTe") return 2;
		if (root === "resEvento") return 3;
		return -1;
	} finally {
		fs.closeSync(fd);
	}
}

const { pasta, baseUrl, ambiente, secret } = parseArgs(process.argv.slice(2));
if (!pasta || !baseUrl || !secret || (ambiente !== "producao" && ambiente !== "homologacao")) {
	console.error("Uso: VAULT_SECRET=<segredo> node tools/importar-xml.mjs <pasta> <url-base> [--ambiente producao|homologacao] [--secret <segredo>]");
	process.exit(1);
}
if (!fs.existsSync(pasta)) {
	console.error(`Pasta não encontrada: ${pasta}`);
	process.exit(1);
}

const todos = coletarXmls(pasta);
const elegiveis = [];
let ignoradosOutros = 0;
for (const arq of todos) {
	const prio = prioridade(arq.path);
	if (prio >= 0) elegiveis.push({ ...arq, prio });
	else ignoradosOutros++;
}
elegiveis.sort((a, b) => a.prio - b.prio || a.name.localeCompare(b.name));

console.log(`Encontrados ${todos.length} XMLs: ${elegiveis.length} de NF-e/CT-e/eventos elegíveis, ${ignoradosOutros} de NFS-e/outros ignorados.`);
if (elegiveis.length === 0) process.exit(0);

const lotes = [];
let atual = [];
let bytes = 0;
for (const item of elegiveis) {
	if (atual.length >= 40 || (atual.length > 0 && bytes + item.size > 7 * 1024 * 1024)) {
		lotes.push(atual);
		atual = [];
		bytes = 0;
	}
	atual.push(item);
	bytes += item.size;
}
if (atual.length > 0) lotes.push(atual);

const resumo = { importadas: 0, atualizadas: 0, eventos: 0, jaExistiam: 0, erros: 0 };
const falhas = [];

for (let i = 0; i < lotes.length; i++) {
	const lote = lotes[i];
	const fd = new FormData();
	fd.append("ambiente", ambiente);
	for (const arq of lote) {
		const buf = fs.readFileSync(arq.path);
		fd.append("xml", new Blob([buf], { type: "application/xml" }), arq.name);
	}
	const res = await fetch(`${baseUrl}/admin/recebidas/importar`, {
		method: "POST",
		headers: { authorization: `Bearer ${secret}` },
		body: fd,
	});
	const json = await res.json().catch(() => null);
	if (!res.ok || !json) {
		console.error(`Lote ${i + 1}/${lotes.length} falhou (HTTP ${res.status}): ${json?.error?.message ?? "erro desconhecido"}`);
		process.exit(1);
	}
	resumo.importadas += json.importadas ?? 0;
	resumo.atualizadas += json.atualizadas ?? 0;
	resumo.eventos += json.eventos ?? 0;
	resumo.jaExistiam += json.jaExistiam ?? 0;
	resumo.erros += json.erros ?? 0;
	for (const it of json.itens ?? []) {
		if (it.status === "erro") falhas.push(it);
	}
	console.log(`Lote ${i + 1}/${lotes.length}: +${json.importadas ?? 0} importadas, +${json.atualizadas ?? 0} atualizadas, +${json.eventos ?? 0} eventos, ${json.jaExistiam ?? 0} já existiam, ${json.erros ?? 0} erros.`);
}

console.log("\nResumo final:", resumo, `(ignorados NFS-e/outros: ${ignoradosOutros})`);
if (falhas.length > 0) {
	console.log("\nPrimeiros erros:");
	for (const f of falhas.slice(0, 20)) {
		console.log(` - ${f.arquivo} [${f.codigo ?? "erro"}]: ${f.mensagem}`);
	}
}
