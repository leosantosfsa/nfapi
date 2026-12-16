// Importação manual de arquivos XML (nfeProc, modelo 55) para a lista de notas recebidas do cofre.

import type { Ambiente } from "../fiscal/dados";
import { lerNfeImportavel } from "../nfe/distribuicao";
import * as store from "../store";
import * as banco from "./banco";

export interface ItemImportacaoXml {
	arquivo: string;
	status: "importada" | "atualizada" | "ja_existia" | "erro";
	chaveAcesso?: string;
	ambiente?: Ambiente;
	id?: string;
	codigo?: string;
	mensagem: string;
}

export interface ResultadoImportacaoXml {
	total: number;
	importadas: number;
	atualizadas: number;
	jaExistiam: number;
	erros: number;
	itens: ItemImportacaoXml[];
}

const enc = new TextEncoder();
const pasta = (ambiente: Ambiente, chave: string) => `recebidas/${ambiente}/${chave}`;

/**
 * Importa arquivos XML (`nfeProc`, modelo 55) para a lista de notas recebidas.
 * Por regra estrita, só aceita XMLs cujo destinatário pertença ao CNPJ (mesma raiz de 8 dígitos)
 * do certificado instalado.
 */
export async function importarXmlsRecebidas(
	db: D1Database,
	docs: R2Bucket,
	certHolder: { kind: "cnpj" | "cpf"; id: string },
	arquivos: Array<{ nome: string; xml: string }>,
	actor: string,
	agora = Date.now(),
): Promise<ResultadoImportacaoXml> {
	const itens: ItemImportacaoXml[] = [];
	let importadas = 0;
	let atualizadas = 0;
	let jaExistiam = 0;
	let erros = 0;

	for (const arq of arquivos) {
		const lido = lerNfeImportavel(arq.xml);
		if (!lido.ok) {
			erros++;
			itens.push({ arquivo: arq.nome, status: "erro", codigo: lido.codigo, mensagem: lido.mensagem });
			continue;
		}
		const destCnpj = lido.destinatarioCnpj;
		if (certHolder.kind !== "cnpj" || !destCnpj || destCnpj.length !== 14 || destCnpj.slice(0, 8) !== certHolder.id.slice(0, 8)) {
			erros++;
			itens.push({
				arquivo: arq.nome,
				status: "erro",
				chaveAcesso: lido.nota.chave,
				codigo: "destinatario_divergente",
				mensagem: "O destinatário desta NF-e não pertence ao CNPJ do certificado instalado.",
			});
			continue;
		}
		const existente = await banco.findRecebida(db, lido.ambiente, lido.nota.chave);
		if (existente && existente.xmlKey !== null) {
			jaExistiam++;
			itens.push({
				arquivo: arq.nome,
				status: "ja_existia",
				chaveAcesso: lido.nota.chave,
				ambiente: lido.ambiente,
				id: existente.id,
				mensagem: "NF-e já cadastrada com XML completo.",
			});
			continue;
		}
		const destino = `${pasta(lido.ambiente, lido.nota.chave)}/nfe.xml`;
		const body = enc.encode(arq.xml).buffer as ArrayBuffer;
		await store.putDocument(db, docs, {
			key: destino,
			body,
			contentType: "application/xml",
			meta: { tipo: "recebida_nfe", chaveAcesso: lido.nota.chave, origem: "importacao", ambiente: lido.ambiente },
		});
		const salvo = await banco.salvarRecebida(
			db,
			{ docId: destCnpj, environment: lido.ambiente, accessKey: lido.nota.chave },
			{
				role: "destinatario",
				emitDoc: lido.nota.emitente.documento,
				emitName: lido.nota.emitente.nome,
				emitIe: lido.nota.emitente.ie,
				issuedAt: lido.nota.emitidaEm,
				operation: lido.nota.operacao,
				value: lido.nota.valor,
				situation: lido.nota.situacao,
				protocol: lido.nota.protocolo,
				authorizedAt: lido.nota.autorizadaEm,
				xmlKey: destino,
			},
			agora,
		);
		// Limpa cache fiscal anterior se era resumo, para os relatórios relerem o XML completo.
		if (existente) {
			await db.prepare("UPDATE recebidas SET fiscal = NULL WHERE id = ?").bind(salvo.recebida.id).run();
			atualizadas++;
			itens.push({
				arquivo: arq.nome,
				status: "atualizada",
				chaveAcesso: lido.nota.chave,
				ambiente: lido.ambiente,
				id: salvo.recebida.id,
				mensagem: "XML completo anexado à nota já registrada.",
			});
		} else {
			importadas++;
			itens.push({
				arquivo: arq.nome,
				status: "importada",
				chaveAcesso: lido.nota.chave,
				ambiente: lido.ambiente,
				id: salvo.recebida.id,
				mensagem: "NF-e importada com sucesso.",
			});
		}
	}

	await store.audit(db, {
		action: "recebida.importar",
		actor,
		outcome: erros === arquivos.length && arquivos.length > 0 ? "erro" : "ok",
		detail: { total: arquivos.length, importadas, atualizadas, jaExistiam, erros },
	});

	return { total: arquivos.length, importadas, atualizadas, jaExistiam, erros, itens };
}
