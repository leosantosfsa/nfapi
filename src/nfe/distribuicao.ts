// Distribuição de DF-e do Ambiente Nacional (NFeDistribuicaoDFe, NT 2014.002):
// monta o pedido e lê o retorno. Nada aqui conhece certificado, rede ou banco.
//
// O serviço entrega ao titular os documentos que outras empresas emitiram contra
// o CNPJ dele: primeiro o resumo de cada NF-e e, depois da manifestação do
// destinatário, o XML completo e os eventos.

import { type No, atributo, filho, primeiro, raizDoXml, texto } from "../danfe/leitura";
import type { Ambiente } from "../fiscal/dados";
import { gunzipBase64, textoParaBase64 } from "../nfse";
import type { TransmitRequest } from "../protocol";
import { CODIGO_UF } from "./chave";
import { NAMESPACE_NFE } from "./xml";

const WSDL = "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe";

export type ConsultaDfe =
	/** Tudo o que chegou depois do último NSU recebido (lotes de até 50 documentos). */
	| { tipo: "sequencia"; ultNsu: number }
	/** Um NSU específico, para fechar uma lacuna. */
	| { tipo: "nsu"; nsu: number }
	/** Uma NF-e pela chave de acesso (não devolve eventos). */
	| { tipo: "chave"; chave: string };

const nsu15 = (n: number) => String(n).padStart(15, "0");

/** Pedido de distribuição (distDFeInt, versão 1.01). */
export function distDFeInt(p: { ambiente: Ambiente; uf: string; cnpj: string; consulta: ConsultaDfe }): string {
	const c = p.consulta;
	const consulta =
		c.tipo === "sequencia"
			? `<distNSU><ultNSU>${nsu15(c.ultNsu)}</ultNSU></distNSU>`
			: c.tipo === "nsu"
				? `<consNSU><NSU>${nsu15(c.nsu)}</NSU></consNSU>`
				: `<consChNFe><chNFe>${c.chave}</chNFe></consChNFe>`;
	return (
		`<distDFeInt xmlns="${NAMESPACE_NFE}" versao="1.01"><tpAmb>${p.ambiente === "homologacao" ? "2" : "1"}</tpAmb>` +
		`<cUFAutor>${CODIGO_UF[p.uf] ?? ""}</cUFAutor><CNPJ>${p.cnpj}</CNPJ>${consulta}</distDFeInt>`
	);
}

/** Requisição SOAP 1.2 pronta para o transporte mTLS. */
export function requisicaoDistribuicao(url: string, dados: string, ref: string): TransmitRequest {
	const envelope =
		`<?xml version="1.0" encoding="utf-8"?>` +
		`<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>` +
		`<nfeDistDFeInteresse xmlns="${WSDL}"><nfeDadosMsg xmlns="${WSDL}">${dados}</nfeDadosMsg></nfeDistDFeInteresse>` +
		`</soap12:Body></soap12:Envelope>`;
	return {
		url,
		method: "POST",
		headers: { "content-type": `application/soap+xml; charset=utf-8; action="${WSDL}/nfeDistDFeInteresse"` },
		bodyB64: textoParaBase64(envelope),
		timeoutMs: 60_000,
		ref,
	};
}

export interface DocumentoDistribuido {
	/** Ausente em parte das consultas por chave (o retorno do NSU é facultativo). */
	nsu: number | null;
	/** Nome do schema informado pelo Ambiente Nacional, como "resNFe_v1.01.xsd". */
	schema: string;
	xml: string;
}

export type RetornoDistribuicao =
	| {
			tipo: "resposta";
			/** 137 = nenhum documento; 138 = documentos localizados; 656 = consumo indevido; os demais são rejeições. */
			codigo: string;
			motivo: string;
			ultNsu: number | null;
			maxNsu: number | null;
			documentos: DocumentoDistribuido[];
	  }
	| { tipo: "indefinida"; detalhe: string };

const inteiro = (v: string | undefined): number | null => (v && /^\d{1,15}$/.test(v) ? Number(v) : null);

/** Retorno do NFeDistribuicaoDFe: cada documento vem compactado (GZip) e em Base64. */
export async function lerRetornoDistribuicao(status: number, corpo: string): Promise<RetornoDistribuicao> {
	const ret = primeiro(raizDoXml(corpo), "retDistDFeInt");
	const codigo = texto(ret, "cStat");
	if (!ret || !codigo) return { tipo: "indefinida", detalhe: `O Ambiente Nacional respondeu HTTP ${status} sem um retorno reconhecível.` };
	const documentos: DocumentoDistribuido[] = [];
	const lote = filho(ret, "loteDistDFeInt");
	for (let i = 0; lote && i < lote.childNodes.length; i++) {
		const doc = lote.childNodes.item(i) as No;
		if (doc.nodeType !== 1 || doc.localName !== "docZip") continue;
		try {
			documentos.push({
				nsu: inteiro(atributo(doc, "NSU")),
				schema: atributo(doc, "schema") ?? "",
				xml: await gunzipBase64((doc.textContent ?? "").replace(/\s+/g, "")),
			});
		} catch {
			return { tipo: "indefinida", detalhe: "O retorno trouxe um documento que não pôde ser descompactado." };
		}
	}
	return {
		tipo: "resposta",
		codigo,
		motivo: texto(ret, "xMotivo") ?? "Resposta sem motivo.",
		ultNsu: inteiro(texto(ret, "ultNSU")),
		maxNsu: inteiro(texto(ret, "maxNSU")),
		documentos,
	};
}

// ---------- Leitura de cada documento ----------

export type SituacaoRecebida = "autorizada" | "cancelada" | "denegada";

export interface DadosDaNota {
	chave: string;
	emitente: { documento: string | null; nome: string | null; ie: string | null };
	/** CNPJ ou CPF do destinatário; o resumo não o traz (ele só é entregue ao próprio destinatário). */
	destinatario: string | null;
	emitidaEm: string | null;
	operacao: "entrada" | "saida" | null;
	valor: number | null;
	situacao: SituacaoRecebida | null;
	protocolo: string | null;
	autorizadaEm: string | null;
}

export interface DadosDoEvento {
	chave: string;
	/** Código do evento: 110111 cancelamento, 110110 carta de correção, 2102xx manifestação... */
	tpEvento: string;
	sequencia: number;
	descricao: string | null;
	em: string | null;
	protocolo: string | null;
	/** CNPJ ou CPF de quem registrou o evento. */
	autor: string | null;
}

export type DocumentoLido =
	/** Resumo da NF-e: é o que chega antes da manifestação do destinatário. */
	| ({ tipo: "resumo_nfe" } & DadosDaNota)
	/** NF-e completa, com o protocolo (nfeProc). */
	| ({ tipo: "nfe" } & DadosDaNota)
	| ({ tipo: "resumo_evento" } & DadosDoEvento)
	| ({ tipo: "evento" } & DadosDoEvento)
	/** Documento que o cofre guarda sem interpretar. */
	| { tipo: "outro" };

/** Eventos que cancelam a nota: cancelamento e cancelamento por substituição. */
export const EVENTOS_DE_CANCELAMENTO = new Set(["110111", "110112"]);

const CHAVE = /^[0-9]{6}[0-9A-Z]{12}[0-9]{26}$/;
const operacao = (tpNF: string | undefined) => (tpNF === "0" ? "entrada" : tpNF === "1" ? "saida" : null);
const valor = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : null);
const documentoDe = (no: No | undefined) => texto(no, "CNPJ") ?? texto(no, "CPF") ?? null;

function situacaoDoProtocolo(cStat: string | undefined): SituacaoRecebida | null {
	if (cStat === "100" || cStat === "150") return "autorizada";
	if (cStat === "101" || cStat === "151" || cStat === "155") return "cancelada";
	if (cStat === "110" || cStat === "301" || cStat === "302" || cStat === "303") return "denegada";
	return null;
}

/** Interpreta um documento distribuído pelo nome do elemento raiz. */
export function lerDocumento(xml: string): DocumentoLido {
	const raiz = raizDoXml(xml);
	switch (raiz?.localName) {
		case "resNFe": {
			const chave = texto(raiz, "chNFe") ?? "";
			if (!CHAVE.test(chave)) return { tipo: "outro" };
			const cSit = texto(raiz, "cSitNFe");
			return {
				tipo: "resumo_nfe",
				chave,
				emitente: { documento: documentoDe(raiz), nome: texto(raiz, "xNome") ?? null, ie: texto(raiz, "IE") ?? null },
				destinatario: null,
				emitidaEm: texto(raiz, "dhEmi") ?? null,
				operacao: operacao(texto(raiz, "tpNF")),
				valor: valor(texto(raiz, "vNF")),
				situacao: cSit === "1" ? "autorizada" : cSit === "2" ? "denegada" : cSit === "3" ? "cancelada" : null,
				protocolo: texto(raiz, "nProt") ?? null,
				autorizadaEm: texto(raiz, "dhRecbto") ?? null,
			};
		}
		case "nfeProc": {
			const inf = primeiro(raiz, "infNFe");
			const chave = (atributo(inf, "Id") ?? "").replace(/^NFe/, "");
			if (!CHAVE.test(chave)) return { tipo: "outro" };
			const ide = filho(inf, "ide");
			const emit = filho(inf, "emit");
			const prot = primeiro(filho(raiz, "protNFe"), "infProt");
			return {
				tipo: "nfe",
				chave,
				emitente: { documento: documentoDe(emit), nome: texto(emit, "xNome") ?? null, ie: texto(emit, "IE") ?? null },
				destinatario: documentoDe(filho(inf, "dest")),
				emitidaEm: texto(ide, "dhEmi") ?? null,
				operacao: operacao(texto(ide, "tpNF")),
				valor: valor(texto(primeiro(filho(inf, "total"), "ICMSTot"), "vNF")),
				situacao: situacaoDoProtocolo(texto(prot, "cStat")),
				protocolo: texto(prot, "nProt") ?? null,
				autorizadaEm: texto(prot, "dhRecbto") ?? null,
			};
		}
		case "resEvento": {
			const chave = texto(raiz, "chNFe") ?? "";
			const tpEvento = texto(raiz, "tpEvento") ?? "";
			if (!CHAVE.test(chave) || !/^\d{6}$/.test(tpEvento)) return { tipo: "outro" };
			return {
				tipo: "resumo_evento",
				chave,
				tpEvento,
				sequencia: Number(texto(raiz, "nSeqEvento") ?? 1) || 1,
				descricao: texto(raiz, "xEvento") ?? null,
				em: texto(raiz, "dhEvento") ?? null,
				protocolo: texto(raiz, "nProt") ?? null,
				autor: documentoDe(raiz),
			};
		}
		case "procEventoNFe": {
			const inf = primeiro(filho(raiz, "evento"), "infEvento");
			const ret = primeiro(filho(raiz, "retEvento"), "infEvento");
			const chave = texto(inf, "chNFe") ?? "";
			const tpEvento = texto(inf, "tpEvento") ?? "";
			if (!CHAVE.test(chave) || !/^\d{6}$/.test(tpEvento)) return { tipo: "outro" };
			return {
				tipo: "evento",
				chave,
				tpEvento,
				sequencia: Number(texto(inf, "nSeqEvento") ?? 1) || 1,
				descricao: texto(filho(inf, "detEvento"), "descEvento") ?? texto(ret, "xEvento") ?? null,
				em: texto(inf, "dhEvento") ?? null,
				protocolo: texto(ret, "nProt") ?? null,
				autor: documentoDe(inf),
			};
		}
		default:
			return { tipo: "outro" };
	}
}

export type LeituraNfeImportavel =
	| {
			ok: true;
			ambiente: Ambiente;
			nota: DadosDaNota;
			destinatarioCnpj: string | null;
			destinatarioCpf: string | null;
	  }
	| { ok: false; codigo: string; mensagem: string };

/** Valida e lê uma NF-e autorizada (`nfeProc`, modelo 55) enviada para importação manual. */
export function lerNfeImportavel(xml: string): LeituraNfeImportavel {
	const raiz = raizDoXml(xml);
	if (!raiz) return { ok: false, codigo: "xml_invalido", mensagem: "O arquivo não contém um XML válido." };
	if (raiz.localName === "NFe") {
		return { ok: false, codigo: "xml_sem_protocolo", mensagem: "Envie o XML autorizado com protocolo (nfeProc), não o rascunho da NF-e." };
	}
	if (raiz.localName !== "nfeProc") {
		return { ok: false, codigo: "xml_nao_suportado", mensagem: "Arquivo não é uma NF-e autorizada (nfeProc)." };
	}
	const inf = primeiro(raiz, "infNFe");
	const chave = (atributo(inf, "Id") ?? "").replace(/^NFe/, "");
	if (!inf || !CHAVE.test(chave)) {
		return { ok: false, codigo: "chave_invalida", mensagem: "XML sem chave de acesso válida em infNFe." };
	}
	const ide = filho(inf, "ide");
	const modelo = texto(ide, "mod") ?? chave.slice(20, 22);
	if (modelo !== "55") {
		return { ok: false, codigo: "modelo_nao_suportado", mensagem: "Apenas NF-e (modelo 55) pode ser importada em Notas recebidas." };
	}
	const tpAmb = texto(ide, "tpAmb");
	if (tpAmb !== "1" && tpAmb !== "2") {
		return { ok: false, codigo: "ambiente_invalido", mensagem: "XML sem identificação de ambiente (tpAmb) válida." };
	}
	const prot = primeiro(filho(raiz, "protNFe"), "infProt");
	const situacao = situacaoDoProtocolo(texto(prot, "cStat"));
	if (!prot || !situacao) {
		return { ok: false, codigo: "xml_sem_protocolo", mensagem: "O XML não possui protocolo de autorização/denegação válido em protNFe." };
	}
	const emit = filho(inf, "emit");
	const dest = filho(inf, "dest");
	return {
		ok: true,
		ambiente: tpAmb === "1" ? "producao" : "homologacao",
		nota: {
			chave,
			emitente: { documento: documentoDe(emit), nome: texto(emit, "xNome") ?? null, ie: texto(emit, "IE") ?? null },
			destinatario: documentoDe(dest),
			emitidaEm: texto(ide, "dhEmi") ?? null,
			operacao: operacao(texto(ide, "tpNF")),
			valor: valor(texto(primeiro(filho(inf, "total"), "ICMSTot"), "vNF")),
			situacao,
			protocolo: texto(prot, "nProt") ?? null,
			autorizadaEm: texto(prot, "dhRecbto") ?? null,
		},
		destinatarioCnpj: texto(dest, "CNPJ") ?? null,
		destinatarioCpf: texto(dest, "CPF") ?? null,
	};
}

export const modeloDaChave = (chave: string): "nfe" | "cte" | "nfse" => {
	if (chave.length === 50) return "nfse";
	const mod = chave.slice(20, 22);
	return mod === "57" || mod === "67" ? "cte" : "nfe";
};

export type LeituraDocumentoImportavel =
	| {
			ok: true;
			tipo: "nfe";
			ambiente: Ambiente;
			nota: DadosDaNota;
			destinatarioCnpj: string | null;
			destinatarioCpf: string | null;
	  }
	| {
			ok: true;
			tipo: "cte";
			ambiente: Ambiente;
			nota: DadosDaNota;
			participantes: {
				remetente: string | null;
				expedidor: string | null;
				recebedor: string | null;
				destinatario: string | null;
				tomadorOutros: string | null;
				tomadorCodigo: string | null;
			};
	  }
	| {
			ok: true;
			tipo: "nfse";
			ambiente: Ambiente;
			nota: DadosDaNota;
			prestadorDoc: string | null;
			tomadorDoc: string | null;
			tomadorNome: string | null;
			intermediarioDoc: string | null;
			numeroNfse: string | null;
			numeroDps: string | null;
			idDps: string | null;
			serieDps: string | null;
	  }
	| {
			ok: true;
			tipo: "resumo_nfe";
			ambiente: null;
			nota: DadosDaNota;
	  }
	| {
			ok: true;
			tipo: "evento" | "resumo_evento";
			ambiente: Ambiente | null;
			evento: DadosDoEvento;
			justificativa: string | null;
	  }
	| { ok: false; codigo: string; mensagem: string };

/**
 * Lê qualquer documento do histórico de distribuição da NF-e (`nfeProc`, `resNFe`,
 * `procEventoNFe`, `resEvento`) e do CT-e (`cteProc`, `procEventoCTe`) para importação no cofre.
 */
export function lerDocumentoImportavel(xml: string): LeituraDocumentoImportavel {
	const raiz = raizDoXml(xml);
	if (!raiz) return { ok: false, codigo: "xml_invalido", mensagem: "O arquivo não contém um XML válido." };
	switch (raiz.localName) {
		case "nfeProc":
		case "NFe": {
			const r = lerNfeImportavel(xml);
			return r.ok ? { ...r, tipo: "nfe" } : r;
		}
		case "CTe":
			return { ok: false, codigo: "xml_sem_protocolo", mensagem: "Envie o XML autorizado com protocolo (cteProc), não o rascunho do CT-e." };
		case "cteProc": {
			const inf = primeiro(raiz, "infCte");
			const chave = (atributo(inf, "Id") ?? "").replace(/^CTe/, "");
			if (!inf || !CHAVE.test(chave)) {
				return { ok: false, codigo: "chave_invalida", mensagem: "XML sem chave de acesso válida em infCte." };
			}
			const ide = filho(inf, "ide");
			const mod = texto(ide, "mod") ?? chave.slice(20, 22);
			if (mod !== "57" && mod !== "67") {
				return { ok: false, codigo: "modelo_nao_suportado", mensagem: "Apenas CT-e (modelo 57 ou 67) é suportado." };
			}
			const tpAmb = texto(ide, "tpAmb");
			if (tpAmb !== "1" && tpAmb !== "2") {
				return { ok: false, codigo: "ambiente_invalido", mensagem: "XML de CT-e sem identificação de ambiente (tpAmb) válida." };
			}
			const prot = primeiro(filho(raiz, "protCTe"), "infProt");
			const situacao = situacaoDoProtocolo(texto(prot, "cStat"));
			if (!prot || !situacao) {
				return { ok: false, codigo: "xml_sem_protocolo", mensagem: "O CT-e não possui protocolo de autorização/denegação válido em protCTe." };
			}
			const emit = filho(inf, "emit");
			const vPrest = filho(inf, "vPrest");
			const toma3 = filho(ide, "toma3") ?? filho(ide, "toma03");
			const toma4 = filho(ide, "toma4") ?? filho(ide, "toma");
			const tomaCod = texto(toma3, "toma") ?? (toma4 ? "4" : null);
			const participantes = {
				remetente: documentoDe(filho(inf, "rem")),
				expedidor: documentoDe(filho(inf, "exped")),
				recebedor: documentoDe(filho(inf, "receb")),
				destinatario: documentoDe(filho(inf, "dest")),
				tomadorOutros: documentoDe(toma4),
				tomadorCodigo: tomaCod,
			};
			return {
				ok: true,
				tipo: "cte",
				ambiente: tpAmb === "1" ? "producao" : "homologacao",
				nota: {
					chave,
					emitente: { documento: documentoDe(emit), nome: texto(emit, "xNome") ?? null, ie: texto(emit, "IE") ?? null },
					destinatario: participantes.destinatario,
					emitidaEm: texto(ide, "dhEmi") ?? null,
					operacao: "entrada",
					valor: valor(texto(vPrest, "vTPrest")),
					situacao,
					protocolo: texto(prot, "nProt") ?? null,
					autorizadaEm: texto(prot, "dhRecbto") ?? null,
				},
				participantes,
			};
		}
		case "resNFe": {
			const lido = lerDocumento(xml);
			if (lido.tipo !== "resumo_nfe") {
				return { ok: false, codigo: "chave_invalida", mensagem: "Resumo de NF-e (resNFe) sem chave de acesso válida." };
			}
			if (lido.chave.slice(20, 22) !== "55") {
				return { ok: false, codigo: "modelo_nao_suportado", mensagem: "Apenas resumos de NF-e (modelo 55) são aceitos." };
			}
			return { ok: true, tipo: "resumo_nfe", ambiente: null, nota: lido };
		}
		case "procEventoNFe": {
			const lido = lerDocumento(xml);
			if (lido.tipo !== "evento") {
				return { ok: false, codigo: "xml_invalido", mensagem: "Evento procEventoNFe sem chave ou tipo de evento válido." };
			}
			if (lido.chave.slice(20, 22) !== "55") {
				return { ok: false, codigo: "modelo_nao_suportado", mensagem: "Apenas eventos de NF-e (modelo 55) são vinculados aqui." };
			}
			const inf = primeiro(filho(raiz, "evento"), "infEvento");
			const tpAmb = texto(inf, "tpAmb");
			const ambiente: Ambiente | null = tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null;
			const justificativa = texto(filho(inf, "detEvento"), "xJust") ?? null;
			return { ok: true, tipo: "evento", ambiente, evento: lido, justificativa };
		}
		case "procEventoCTe": {
			const inf = primeiro(filho(raiz, "eventoCTe"), "infEvento") ?? primeiro(raiz, "infEvento");
			const ret = primeiro(filho(raiz, "retEventoCTe"), "infEvento") ?? primeiro(filho(raiz, "retEvento"), "infEvento");
			const chave = texto(inf, "chCTe") ?? "";
			const tpEvento = texto(inf, "tpEvento") ?? "";
			const mod = chave.slice(20, 22);
			if (!CHAVE.test(chave) || (mod !== "57" && mod !== "67") || !/^\d{6}$/.test(tpEvento)) {
				return { ok: false, codigo: "xml_invalido", mensagem: "Evento procEventoCTe sem chave ou tipo de evento válido." };
			}
			const tpAmb = texto(inf, "tpAmb");
			const ambiente: Ambiente | null = tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null;
			const detEv = filho(inf, "detEvento");
			const descricao = primeiro(detEv, "descEvento")?.textContent?.trim() || texto(ret, "xEvento") || null;
			const justificativa = primeiro(detEv, "xJust")?.textContent?.trim() || null;
			const protocolo = texto(ret, "nProt") ?? primeiro(detEv, "nProt")?.textContent?.trim() ?? null;
			return {
				ok: true,
				tipo: "evento",
				ambiente,
				evento: {
					chave,
					tpEvento,
					sequencia: Number(texto(inf, "nSeqEvento") ?? 1) || 1,
					descricao,
					em: texto(inf, "dhEvento") ?? null,
					protocolo,
					autor: documentoDe(inf),
				},
				justificativa,
			};
		}
		case "resEvento": {
			const lido = lerDocumento(xml);
			if (lido.tipo !== "resumo_evento") {
				return { ok: false, codigo: "xml_invalido", mensagem: "Resumo de evento (resEvento) sem chave ou tipo válido." };
			}
			if (lido.chave.slice(20, 22) !== "55") {
				return { ok: false, codigo: "modelo_nao_suportado", mensagem: "Apenas resumos de eventos de NF-e (modelo 55) são aceitos." };
			}
			return { ok: true, tipo: "resumo_evento", ambiente: null, evento: lido, justificativa: null };
		}
		case "CompNFSe":
		case "NFSe": {
			const inf = primeiro(raiz, "infNFSe");
			const dps = primeiro(raiz, "infDPS");
			const chave = (atributo(inf, "Id") ?? "").replace(/^NFS/, "");
			if (!inf || !/^\d{50}$/.test(chave)) {
				return { ok: false, codigo: "chave_invalida", mensagem: "XML de NFS-e sem chave de acesso de 50 dígitos válida em infNFSe." };
			}
			const tpAmb = texto(dps, "tpAmb") ?? texto(inf, "ambGer");
			const ambiente: Ambiente | null = tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null;
			if (!ambiente) {
				return { ok: false, codigo: "ambiente_invalido", mensagem: "XML de NFS-e sem identificação de ambiente válida." };
			}
			const emit = filho(inf, "emit");
			const prest = filho(dps, "prest");
			const toma = filho(dps, "toma");
			const interm = filho(dps, "interm");
			const prestadorDoc = documentoDe(emit) ?? documentoDe(prest);
			const tomadorDoc = documentoDe(toma);
			const intermediarioDoc = documentoDe(interm);
			const valoresNota = filho(inf, "valores");
			const vServ = texto(filho(filho(dps, "valores"), "vServPrest"), "vServ");
			const valorNota = valor(texto(valoresNota, "vLiq") ?? vServ);
			const situacao: SituacaoRecebida = texto(inf, "cStat") === "101" ? "cancelada" : "autorizada";
			return {
				ok: true,
				tipo: "nfse",
				ambiente,
				nota: {
					chave,
					emitente: {
						documento: prestadorDoc,
						nome: texto(emit, "xNome") ?? texto(prest, "xNome") ?? null,
						ie: texto(emit, "IM") ?? texto(prest, "IM") ?? null,
					},
					destinatario: tomadorDoc,
					emitidaEm: texto(dps, "dhEmi") ?? texto(inf, "dhProc") ?? null,
					operacao: "entrada",
					valor: valorNota,
					situacao,
					protocolo: texto(inf, "nDFSe") ?? null,
					autorizadaEm: texto(inf, "dhProc") ?? null,
				},
				prestadorDoc,
				tomadorDoc,
				tomadorNome: texto(toma, "xNome") ?? null,
				intermediarioDoc,
				numeroNfse: texto(inf, "nNFSe") ?? null,
				numeroDps: texto(dps, "nDPS") ?? null,
				idDps: atributo(dps, "Id") ?? null,
				serieDps: texto(dps, "serie") ?? null,
			};
		}
		default:
			return { ok: false, codigo: "xml_nao_suportado", mensagem: "Arquivo não é NF-e, CT-e, NFS-e Nacional nem evento fiscal suportado." };
	}
}
