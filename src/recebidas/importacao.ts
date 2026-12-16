// Importação manual do histórico de NF-e recebidas (`nfeProc`, `resNFe`,
// `procEventoNFe` e `resEvento`) para o cofre.

import type { Ambiente } from "../fiscal/dados";
import { EVENTOS_DE_CANCELAMENTO, type LeituraDocumentoImportavel, lerDocumentoImportavel, modeloDaChave } from "../nfe/distribuicao";
import type { Manifestacao } from "../nfe/eventos";
import * as store from "../store";
import * as banco from "./banco";

export interface ItemImportacaoXml {
	arquivo: string;
	status: "importada" | "atualizada" | "evento" | "ja_existia" | "erro";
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
	eventos: number;
	jaExistiam: number;
	erros: number;
	itens: ItemImportacaoXml[];
}

export interface OpcoesImportacaoXml {
	/** Ambiente padrão quando o XML não traz `tpAmb` (`resNFe` e `resEvento`). */
	ambientePadrao?: Ambiente;
}

const enc = new TextEncoder();
const pasta = (ambiente: Ambiente, chave: string) => `recebidas/${ambiente}/${chave}`;
const dois = (n: number) => String(n).padStart(2, "0");

const MANIFESTACOES_POR_CODIGO: Record<string, Manifestacao> = {
	"210200": "confirmacao",
	"210210": "ciencia",
	"210220": "desconhecimento",
	"210240": "nao_realizada",
};

const ORDEM_DOCUMENTO: Record<Extract<LeituraDocumentoImportavel, { ok: true }>["tipo"], number> = {
	nfe: 0,
	cte: 0,
	nfse: 0,
	resumo_nfe: 1,
	evento: 2,
	resumo_evento: 3,
};

/**
 * Importa arquivos XML de NF-e recebidas (`nfeProc`, `resNFe`, `procEventoNFe` e `resEvento`).
 * Por regra estrita, NF-e completas exigem destinatário pertencente à mesma raiz de CNPJ
 * do certificado instalado, e eventos só são vinculados às NF-e recebidas correspondentes.
 */
export async function importarXmlsRecebidas(
	db: D1Database,
	docs: R2Bucket,
	certHolder: { kind: "cnpj" | "cpf"; id: string },
	arquivos: Array<{ nome: string; xml: string }>,
	actor: string,
	agora = Date.now(),
	opcoes: OpcoesImportacaoXml = {},
): Promise<ResultadoImportacaoXml> {
	const ambientePadrao: Ambiente = opcoes.ambientePadrao === "homologacao" ? "homologacao" : "producao";
	const outroAmbiente: Ambiente = ambientePadrao === "producao" ? "homologacao" : "producao";

	const itens: ItemImportacaoXml[] = [];
	let importadas = 0;
	let atualizadas = 0;
	let eventos = 0;
	let jaExistiam = 0;
	let erros = 0;

	const validos: Array<{ arq: { nome: string; xml: string }; lido: Extract<LeituraDocumentoImportavel, { ok: true }> }> = [];
	for (const arq of arquivos) {
		const lido = lerDocumentoImportavel(arq.xml);
		if (!lido.ok) {
			erros++;
			itens.push({ arquivo: arq.nome, status: "erro", codigo: lido.codigo, mensagem: lido.mensagem });
			continue;
		}
		validos.push({ arq, lido });
	}
	validos.sort((a, b) => ORDEM_DOCUMENTO[a.lido.tipo] - ORDEM_DOCUMENTO[b.lido.tipo]);

	const encontrarNotaParaAmbiente = async (chave: string, ambiente?: Ambiente | null): Promise<banco.Recebida | null> => {
		if (ambiente) return banco.findRecebida(db, ambiente, chave);
		return (await banco.findRecebida(db, ambientePadrao, chave)) ?? (await banco.findRecebida(db, outroAmbiente, chave));
	};

	for (const { arq, lido } of validos) {
		if (lido.tipo === "nfe") {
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
			await store.putDocument(db, docs, {
				key: destino,
				body: enc.encode(arq.xml).buffer as ArrayBuffer,
				contentType: "application/xml",
				meta: { tipo: "recebida_nfe", chaveAcesso: lido.nota.chave, origem: "importacao", ambiente: lido.ambiente },
			});
			const jaCancelada = await banco.temEvento(db, lido.ambiente, lido.nota.chave, EVENTOS_DE_CANCELAMENTO);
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
					situation: jaCancelada ? "cancelada" : lido.nota.situacao,
					protocol: lido.nota.protocolo,
					authorizedAt: lido.nota.autorizadaEm,
					xmlKey: destino,
				},
				agora,
			);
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
			continue;
		}

		if (lido.tipo === "cte") {
			const raizTitular = certHolder.id.slice(0, 8);
			const ehTitular = (doc: string | null) => certHolder.kind === "cnpj" && Boolean(doc && doc.length === 14 && doc.slice(0, 8) === raizTitular);
			const p = lido.participantes;
			const tomadorDoc =
				p.tomadorCodigo === "0"
					? p.remetente
					: p.tomadorCodigo === "1"
						? p.expedidor
						: p.tomadorCodigo === "2"
							? p.recebedor
							: p.tomadorCodigo === "3"
								? p.destinatario
								: p.tomadorCodigo === "4"
									? p.tomadorOutros
									: null;
			const candidatos = [tomadorDoc, p.destinatario, p.remetente, p.expedidor, p.recebedor, p.tomadorOutros];
			const docTitular = candidatos.find((c) => ehTitular(c)) ?? null;
			if (!docTitular) {
				erros++;
				itens.push({
					arquivo: arq.nome,
					status: "erro",
					chaveAcesso: lido.nota.chave,
					codigo: "destinatario_divergente",
					mensagem: "O CNPJ do certificado instalado não consta como participante neste CT-e.",
				});
				continue;
			}
			const ehDestinatarioOuTomador = ehTitular(p.destinatario) || ehTitular(tomadorDoc);
			const existente = await banco.findRecebida(db, lido.ambiente, lido.nota.chave);
			if (existente && existente.xmlKey !== null) {
				jaExistiam++;
				itens.push({
					arquivo: arq.nome,
					status: "ja_existia",
					chaveAcesso: lido.nota.chave,
					ambiente: lido.ambiente,
					id: existente.id,
					mensagem: "CT-e já cadastrado com XML completo.",
				});
				continue;
			}
			const destino = `${pasta(lido.ambiente, lido.nota.chave)}/cte.xml`;
			await store.putDocument(db, docs, {
				key: destino,
				body: enc.encode(arq.xml).buffer as ArrayBuffer,
				contentType: "application/xml",
				meta: { tipo: "recebida_cte", chaveAcesso: lido.nota.chave, origem: "importacao", ambiente: lido.ambiente },
			});
			const jaCancelada = await banco.temEvento(db, lido.ambiente, lido.nota.chave, EVENTOS_DE_CANCELAMENTO);
			const salvo = await banco.salvarRecebida(
				db,
				{ docId: docTitular, environment: lido.ambiente, accessKey: lido.nota.chave },
				{
					role: ehDestinatarioOuTomador ? "destinatario" : "terceiro",
					emitDoc: lido.nota.emitente.documento,
					emitName: lido.nota.emitente.nome,
					emitIe: lido.nota.emitente.ie,
					issuedAt: lido.nota.emitidaEm,
					operation: lido.nota.operacao,
					value: lido.nota.valor,
					situation: jaCancelada ? "cancelada" : lido.nota.situacao,
					protocol: lido.nota.protocolo,
					authorizedAt: lido.nota.autorizadaEm,
					xmlKey: destino,
				},
				agora,
			);
			if (existente) {
				await db.prepare("UPDATE recebidas SET fiscal = NULL WHERE id = ?").bind(salvo.recebida.id).run();
				atualizadas++;
				itens.push({
					arquivo: arq.nome,
					status: "atualizada",
					chaveAcesso: lido.nota.chave,
					ambiente: lido.ambiente,
					id: salvo.recebida.id,
					mensagem: "XML completo do CT-e anexado ao registro.",
				});
			} else {
				importadas++;
				itens.push({
					arquivo: arq.nome,
					status: "importada",
					chaveAcesso: lido.nota.chave,
					ambiente: lido.ambiente,
					id: salvo.recebida.id,
					mensagem: "CT-e importado com sucesso.",
				});
			}
			continue;
		}

		if (lido.tipo === "nfse") {
			const raizTitular = certHolder.id.slice(0, 8);
			const ehTitular = (doc: string | null) => certHolder.kind === "cnpj" && Boolean(doc && doc.length === 14 && doc.slice(0, 8) === raizTitular);
			const docTitular = [lido.tomadorDoc, lido.prestadorDoc, lido.intermediarioDoc].find((c) => ehTitular(c)) ?? null;
			if (!docTitular) {
				erros++;
				itens.push({
					arquivo: arq.nome,
					status: "erro",
					chaveAcesso: lido.nota.chave,
					codigo: "destinatario_divergente",
					mensagem: "O CNPJ do certificado instalado não consta como tomador, prestador ou intermediário nesta NFS-e.",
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
					mensagem: "NFS-e já cadastrada com XML completo.",
				});
				continue;
			}
			const ehTomador = ehTitular(lido.tomadorDoc);
			const destino = `${pasta(lido.ambiente, lido.nota.chave)}/nfse.xml`;
			await store.putDocument(db, docs, {
				key: destino,
				body: enc.encode(arq.xml).buffer as ArrayBuffer,
				contentType: "application/xml",
				meta: { tipo: "recebida_nfse", chaveAcesso: lido.nota.chave, origem: "importacao", ambiente: lido.ambiente },
			});
			const salvo = await banco.salvarRecebida(
				db,
				{ docId: docTitular, environment: lido.ambiente, accessKey: lido.nota.chave },
				{
					role: ehTomador ? "destinatario" : "terceiro",
					emitDoc: lido.nota.emitente.documento,
					emitName: lido.nota.emitente.nome,
					emitIe: lido.nota.emitente.ie,
					issuedAt: lido.nota.emitidaEm,
					operation: ehTomador ? "entrada" : "saida",
					value: lido.nota.valor,
					situation: lido.nota.situacao,
					protocol: lido.nota.protocolo,
					authorizedAt: lido.nota.autorizadaEm,
					xmlKey: destino,
					extra: { ...existente?.extra, numeroNfse: lido.numeroNfse, serieNfse: lido.serieDps },
				},
				agora,
			);
			if (existente) {
				await db.prepare("UPDATE recebidas SET fiscal = NULL WHERE id = ?").bind(salvo.recebida.id).run();
				atualizadas++;
				itens.push({
					arquivo: arq.nome,
					status: "atualizada",
					chaveAcesso: lido.nota.chave,
					ambiente: lido.ambiente,
					id: salvo.recebida.id,
					mensagem: "XML completo da NFS-e anexado ao registro.",
				});
			} else {
				importadas++;
				itens.push({
					arquivo: arq.nome,
					status: "importada",
					chaveAcesso: lido.nota.chave,
					ambiente: lido.ambiente,
					id: salvo.recebida.id,
					mensagem: "NFS-e importada com sucesso.",
				});
			}
			continue;
		}

		if (lido.tipo === "resumo_nfe") {
			if (certHolder.kind !== "cnpj") {
				erros++;
				itens.push({
					arquivo: arq.nome,
					status: "erro",
					chaveAcesso: lido.nota.chave,
					codigo: "destinatario_divergente",
					mensagem: "A importação exige certificado digital de CNPJ.",
				});
				continue;
			}
			if (lido.nota.emitente.documento && lido.nota.emitente.documento.slice(0, 8) === certHolder.id.slice(0, 8)) {
				erros++;
				itens.push({
					arquivo: arq.nome,
					status: "erro",
					chaveAcesso: lido.nota.chave,
					codigo: "emitente_titular",
					mensagem: "Resumo de nota emitida pelo próprio CNPJ do certificado.",
				});
				continue;
			}
			const existente = await encontrarNotaParaAmbiente(lido.nota.chave, null);
			if (existente && (existente.xmlKey !== null || existente.summaryKey !== null)) {
				jaExistiam++;
				itens.push({
					arquivo: arq.nome,
					status: "ja_existia",
					chaveAcesso: lido.nota.chave,
					ambiente: existente.environment,
					id: existente.id,
					mensagem: existente.xmlKey ? "NF-e já cadastrada com XML completo." : "Resumo de NF-e já cadastrado.",
				});
				continue;
			}
			const amb = existente?.environment ?? ambientePadrao;
			const destino = `${pasta(amb, lido.nota.chave)}/resumo.xml`;
			await store.putDocument(db, docs, {
				key: destino,
				body: enc.encode(arq.xml).buffer as ArrayBuffer,
				contentType: "application/xml",
				meta: { tipo: "recebida_resumo_nfe", chaveAcesso: lido.nota.chave, origem: "importacao", ambiente: amb },
			});
			const jaCancelada = await banco.temEvento(db, amb, lido.nota.chave, EVENTOS_DE_CANCELAMENTO);
			const salvo = await banco.salvarRecebida(
				db,
				{ docId: existente?.docId ?? certHolder.id, environment: amb, accessKey: lido.nota.chave },
				{
					role: "destinatario",
					emitDoc: lido.nota.emitente.documento,
					emitName: lido.nota.emitente.nome,
					emitIe: lido.nota.emitente.ie,
					issuedAt: lido.nota.emitidaEm,
					operation: lido.nota.operacao,
					value: lido.nota.valor,
					situation: jaCancelada ? "cancelada" : lido.nota.situacao,
					protocol: lido.nota.protocolo,
					authorizedAt: lido.nota.autorizadaEm,
					summaryKey: destino,
				},
				agora,
			);
			importadas++;
			itens.push({
				arquivo: arq.nome,
				status: "importada",
				chaveAcesso: lido.nota.chave,
				ambiente: amb,
				id: salvo.recebida.id,
				mensagem: "Resumo de NF-e importado (aguardando XML completo).",
			});
			continue;
		}

		// Eventos (procEventoNFe e resEvento)
		const ev = lido.evento;
		const nota = await encontrarNotaParaAmbiente(ev.chave, lido.ambiente);
		if (!nota) {
			erros++;
			itens.push({
				arquivo: arq.nome,
				status: "erro",
				chaveAcesso: ev.chave,
				codigo: "nota_nao_encontrada",
				mensagem: "Evento ignorado: a NF-e correspondente não está cadastrada em Notas recebidas.",
			});
			continue;
		}
		const destino = `${pasta(nota.environment, ev.chave)}/${lido.tipo === "evento" ? "evento" : "resumo-evento"}-${ev.tpEvento}-${dois(ev.sequencia)}.xml`;
		const modeloEv = modeloDaChave(ev.chave);
		const schemaEv = lido.tipo === "evento" ? (modeloEv === "cte" ? "procEventoCTe_v4.00.xsd" : "procEventoNFe_v1.00.xsd") : "resEvento_v1.01.xsd";
		await store.putDocument(db, docs, {
			key: destino,
			body: enc.encode(arq.xml).buffer as ArrayBuffer,
			contentType: "application/xml",
			meta: { tipo: `recebida_${lido.tipo}`, chaveAcesso: ev.chave, tpEvento: ev.tpEvento, sequencia: ev.sequencia, origem: "importacao", ambiente: nota.environment },
		});
		const inserido = await banco.inserirDocumento(db, {
			docId: nota.docId,
			environment: nota.environment,
			nsu: null,
			schema: schemaEv,
			kind: lido.tipo,
			accessKey: ev.chave,
			eventType: ev.tpEvento,
			eventSeq: ev.sequencia,
			detail: { descricao: ev.descricao, em: ev.em, protocolo: ev.protocolo, autor: ev.autor },
			documentKey: destino,
			receivedAt: agora,
		});
		if (!inserido) {
			jaExistiam++;
			itens.push({
				arquivo: arq.nome,
				status: "ja_existia",
				chaveAcesso: ev.chave,
				ambiente: nota.environment,
				id: nota.id,
				mensagem: "Evento já registrado para esta NF-e.",
			});
			continue;
		}

		const mudancas: banco.DadosDaRecebida = {};
		if (EVENTOS_DE_CANCELAMENTO.has(ev.tpEvento)) {
			mudancas.situation = "cancelada";
		}
		const tipoManif = MANIFESTACOES_POR_CODIGO[ev.tpEvento];
		if (tipoManif && ev.autor && certHolder.kind === "cnpj" && ev.autor.slice(0, 8) === certHolder.id.slice(0, 8)) {
			const anteriores = nota.extra.manifestacoes ?? [];
			const jaTem = anteriores.some((m) => m.tipo === tipoManif && m.sequencia === ev.sequencia);
			if (!jaTem) {
				mudancas.extra = {
					...nota.extra,
					manifestacoes: [
						...anteriores,
						{
							tipo: tipoManif,
							sequencia: ev.sequencia,
							protocolo: ev.protocolo,
							em: ev.em ?? new Date(agora).toISOString(),
							justificativa: lido.justificativa,
							documentKey: lido.tipo === "evento" ? destino : null,
							origem: "importacao",
						},
					],
				};
			}
		}
		if (Object.keys(mudancas).length > 0) {
			await banco.salvarRecebida(db, { docId: nota.docId, environment: nota.environment, accessKey: ev.chave }, mudancas, agora);
		}
		eventos++;
		itens.push({
			arquivo: arq.nome,
			status: "evento",
			chaveAcesso: ev.chave,
			ambiente: nota.environment,
			id: nota.id,
			mensagem: `Evento vinculado à NF-e (${ev.descricao || ev.tpEvento}).`,
		});
	}

	await store.audit(db, {
		action: "recebida.importar",
		actor,
		outcome: erros === arquivos.length && arquivos.length > 0 ? "erro" : "ok",
		detail: { total: arquivos.length, importadas, atualizadas, eventos, jaExistiam, erros },
	});

	return { total: arquivos.length, importadas, atualizadas, eventos, jaExistiam, erros, itens };
}
