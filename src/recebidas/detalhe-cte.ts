// Leitura analítica completa de XML de CT-e (modelo 57 e CT-e OS modelo 67) para o
// visualizador estilo Portal Nacional do CT-e no painel administrativo.

import { type No, atributo, chaveEmBlocos, filho, filhos, numero, primeiro, raizDoXml, texto } from "../danfe/leitura";
import type { RegimeTributarioConfig } from "../store";
import type { EnderecoAnalitico } from "./detalhe-xml";

export interface ParticipanteCte {
	documento: string | null;
	nome: string | null;
	fantasia: string | null;
	ie: string | null;
	crt: string | null;
	email: string | null;
	endereco: EnderecoAnalitico;
}

export interface DetalheAnaliticoCte {
	geral: {
		chave: string;
		chaveFormatada: string;
		modelo: string;
		serie: string;
		numero: string;
		cfop: string | null;
		naturezaOperacao: string | null;
		emitidaEm: string | null;
		ambiente: "producao" | "homologacao" | null;
		versao: string | null;
		tipoCte: string | null;
		tipoCteLabel: string;
		modal: string | null;
		modalLabel: string;
		tipoServico: string | null;
		tipoServicoLabel: string;
		inicio: { codigo: string | null; municipio: string | null; uf: string | null };
		fim: { codigo: string | null; municipio: string | null; uf: string | null };
		tomadorCodigo: string | null;
		tomadorPapel: string;
		protocolo: string | null;
		autorizadaEm: string | null;
		digestValue: string | null;
		cStat: string | null;
		xMotivo: string | null;
	};
	emitente: ParticipanteCte;
	remetente: ParticipanteCte | null;
	expedidor: ParticipanteCte | null;
	recebedor: ParticipanteCte | null;
	destinatario: ParticipanteCte | null;
	tomadorOutros: ParticipanteCte | null;
	prestacao: {
		vTPrest: number;
		vRec: number;
		vTotDFe: number | null;
		componentes: Array<{ nome: string; valor: number }>;
	};
	impostos: {
		vTotTrib: number;
		icms: {
			tipo: string | null;
			cst: string | null;
			vBC: number;
			pICMS: number;
			vICMS: number;
			pRedBC: number;
			vCred: number;
		};
		ibscbs: {
			cst: string | null;
			cClassTrib: string | null;
			vBC: number;
			pIBSUF: number;
			vIBSUF: number;
			pIBSMun: number;
			vIBSMun: number;
			vIBS: number;
			pCBS: number;
			vCBS: number;
		} | null;
		totalTributosDestacados: number;
		cargaTributariaPct: number;
	};
	carga: {
		vCarga: number;
		produtoPredominante: string | null;
		outrasCaracteristicas: string | null;
		medidas: Array<{ codigo: string; unidade: string; tipo: string; quantidade: number }>;
	};
	documentosOriginarios: {
		nfes: string[];
		outros: Array<{ tipo: string; numero: string | null; valor: number | null }>;
	};
	complemento: {
		caracteristicaAdicional: string | null;
		caracteristicaServico: string | null;
		observacoes: string | null;
		infAdFisco: string | null;
	};
	analiseRegime: {
		regimeConfigurado: string | null;
		titulo: string;
		resumo: string;
		alertas: string[];
		creditosEstimados: { icms: number; ibsCbs: number; observacao: string } | null;
	};
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (pai: No | undefined, nome: string) => numero(texto(pai, nome));

function primeiroFilhoElemento(pai: No | undefined): No | undefined {
	if (!pai) return undefined;
	for (let i = 0; i < pai.childNodes.length; i++) {
		const n = pai.childNodes.item(i) as No;
		if (n.nodeType === 1) return n;
	}
	return undefined;
}

const TIPO_CTE_LABELS: Record<string, string> = {
	"0": "0 — CT-e Normal",
	"1": "1 — CT-e Complemento de Valores",
	"2": "2 — CT-e de Anulação",
	"3": "3 — CT-e Substituto",
};

const MODAL_LABELS: Record<string, string> = {
	"01": "01 — Rodoviário",
	"02": "02 — Aéreo",
	"03": "03 — Aquaviário",
	"04": "04 — Ferroviário",
	"05": "05 — Dutoviário",
	"06": "06 — Multimodal",
};

const SERVICO_LABELS: Record<string, string> = {
	"0": "0 — Normal",
	"1": "1 — Subcontratação",
	"2": "2 — Redespacho",
	"3": "3 — Redespacho Intermediário",
	"4": "4 — Serviço Vinculado a Multimodal",
};

const TOMADOR_LABELS: Record<string, string> = {
	"0": "Remetente",
	"1": "Expedidor",
	"2": "Recebedor",
	"3": "Destinatário",
	"4": "Outros",
};

const UNIDADE_CARGA: Record<string, string> = {
	"00": "M3",
	"01": "KG",
	"02": "TON",
	"03": "UN",
	"04": "LITROS",
	"05": "MMBTU",
};

const REGIME_LABELS: Record<string, string> = {
	mei: "MEI (CRT 4)",
	simples_nacional: "Simples Nacional (CRT 1)",
	lucro_presumido: "Lucro Presumido (CRT 3)",
	lucro_real: "Lucro Real (CRT 3)",
};

function lerEndereco(no: No | undefined): EnderecoAnalitico {
	return {
		logradouro: texto(no, "xLgr") ?? null,
		numero: texto(no, "nro") ?? null,
		complemento: texto(no, "xCpl") ?? null,
		bairro: texto(no, "xBairro") ?? null,
		municipio: texto(no, "xMun") ?? null,
		codigoMunicipio: texto(no, "cMun") ?? null,
		uf: texto(no, "UF") ?? null,
		cep: texto(no, "CEP") ?? null,
		fone: texto(no, "fone") ?? null,
	};
}

function lerParticipante(no: No | undefined, tagEndereco: string): ParticipanteCte | null {
	if (!no) return null;
	return {
		documento: texto(no, "CNPJ") ?? texto(no, "CPF") ?? texto(no, "idOutros") ?? null,
		nome: texto(no, "xNome") ?? null,
		fantasia: texto(no, "xFant") ?? null,
		ie: texto(no, "IE") ?? null,
		crt: texto(no, "CRT") ?? null,
		email: texto(no, "email") ?? null,
		endereco: lerEndereco(filho(no, tagEndereco) ?? filho(no, "enderToma")),
	};
}

export function analisarXmlCte(xml: string, regime: RegimeTributarioConfig | null): DetalheAnaliticoCte | null {
	const raiz = raizDoXml(xml);
	const inf = primeiro(raiz, "infCte");
	if (!inf) return null;

	const ide = filho(inf, "ide");
	const emit = filho(inf, "emit");
	const rem = filho(inf, "rem");
	const exped = filho(inf, "exped");
	const receb = filho(inf, "receb");
	const dest = filho(inf, "dest");
	const toma3 = filho(ide, "toma3") ?? filho(ide, "toma03");
	const toma4 = filho(ide, "toma4") ?? filho(ide, "toma");
	const vPrest = filho(inf, "vPrest");
	const imp = filho(inf, "imp");
	const compl = filho(inf, "compl");
	const norm = filho(inf, "infCTeNorm");
	const infCarga = filho(norm, "infCarga");
	const infDoc = filho(norm, "infDoc");
	const prot = primeiro(filho(raiz, "protCTe"), "infProt");

	const chave = (atributo(inf, "Id") ?? "").replace(/^CTe/, "");
	const tpAmb = texto(ide, "tpAmb");
	const tpCTe = texto(ide, "tpCTe") ?? null;
	const modal = texto(ide, "modal") ?? null;
	const tpServ = texto(ide, "tpServ") ?? null;
	const tomaCod = texto(toma3, "toma") ?? (toma4 ? "4" : null);

	const vTPrest = num(vPrest, "vTPrest");
	const vRec = num(vPrest, "vRec");
	const vTotDFeStr = texto(imp, "vTotDFe");
	const vTotDFe = vTotDFeStr !== undefined ? numero(vTotDFeStr) : null;

	const icmsNo = primeiroFilhoElemento(filho(imp, "ICMS"));
	const icmsTipo = icmsNo?.localName ?? null;
	const icmsVbc = num(icmsNo, "vBC") || num(icmsNo, "vBCOutraUF") || num(icmsNo, "vBCSTRet");
	const icmsAliq = num(icmsNo, "pICMS") || num(icmsNo, "pICMSOutraUF") || num(icmsNo, "pICMSSTRet");
	const icmsValor = num(icmsNo, "vICMS") || num(icmsNo, "vICMSOutraUF") || num(icmsNo, "vICMSSTRet");
	const icmsRed = num(icmsNo, "pRedBC") || num(icmsNo, "pRedBCOutraUF");
	const icmsCred = num(icmsNo, "vCred");

	const ibsCbsNo = filho(imp, "IBSCBS");
	let ibscbs: DetalheAnaliticoCte["impostos"]["ibscbs"] = null;
	if (ibsCbsNo) {
		const g = filho(ibsCbsNo, "gIBSCBS") ?? ibsCbsNo;
		const gIbs = filho(g, "gIBS") ?? g;
		const uf = filho(gIbs, "gIBSUF") ?? g;
		const mun = filho(gIbs, "gIBSMun") ?? g;
		const cbs = filho(g, "gCBS") ?? g;
		const vuf = num(uf, "vIBSUF");
		const vmun = num(mun, "vIBSMun");
		const vibs = num(gIbs, "vIBS") || r2(vuf + vmun);
		ibscbs = {
			cst: texto(ibsCbsNo, "CST") ?? null,
			cClassTrib: texto(ibsCbsNo, "cClassTrib") ?? null,
			vBC: num(g, "vBC"),
			pIBSUF: num(uf, "pIBSUF"),
			vIBSUF: vuf,
			pIBSMun: num(mun, "pIBSMun"),
			vIBSMun: vmun,
			vIBS: vibs,
			pCBS: num(cbs, "pCBS"),
			vCBS: num(cbs, "vCBS"),
		};
	}

	const totalTributosDestacados = r2(icmsValor + (ibscbs ? ibscbs.vIBS + ibscbs.vCBS : 0));
	const cargaTributariaPct = vTPrest > 0 ? r2((totalTributosDestacados / vTPrest) * 100) : 0;

	const nfes = filhos(infDoc, "infNFe")
		.map((n) => texto(n, "chave"))
		.filter((c): c is string => Boolean(c));
	const outros = [
		...filhos(infDoc, "infNF").map((n) => ({
			tipo: "NF modelo 1/1A",
			numero: texto(n, "nDoc") ?? null,
			valor: texto(n, "vNF") ? numero(texto(n, "vNF")) : null,
		})),
		...filhos(infDoc, "infOutros").map((o) => ({
			tipo: texto(o, "descOutros") ?? "Outros",
			numero: texto(o, "nDoc") ?? null,
			valor: texto(o, "vDocFisc") ? numero(texto(o, "vDocFisc")) : null,
		})),
	];

	const regimeLabel = regime ? (REGIME_LABELS[regime.regime] ?? regime.regime) : null;
	const alertas: string[] = [];
	if (tomaCod !== "3") {
		alertas.push(`Tomador do frete indicado no XML: ${tomaCod ? (TOMADOR_LABELS[tomaCod] ?? tomaCod) : "não identificado"}. Apenas o tomador do serviço pode escriturar eventual crédito de frete.`);
	}
	if (ibscbs && (ibscbs.vIBS > 0 || ibscbs.vCBS > 0)) {
		alertas.push("CT-e possui destaque de IBS/CBS (transição da Reforma Tributária).");
	}
	let analiseRegime: DetalheAnaliticoCte["analiseRegime"];
	if (!regime) {
		analiseRegime = {
			regimeConfigurado: null,
			titulo: "Configure o regime tributário da empresa",
			resumo: "Defina em Configuração o regime tributário para avaliar o aproveitamento de crédito sobre fretes tomados (ICMS e PIS/COFINS).",
			alertas,
			creditosEstimados: null,
		};
	} else if (regime.regime === "lucro_real") {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: "Análise contábil do frete — Lucro Real",
			resumo: "No Lucro Real, o frete cujo ônus seja da empresa tomadora sobre insumos ou mercadorias para revenda permite em regra crédito de ICMS (quando destacado e não isento/ST) e crédito de PIS/COFINS conforme legislação vigente.",
			alertas,
			creditosEstimados: {
				icms: icmsValor,
				ibsCbs: ibscbs ? r2(ibscbs.vIBS + ibscbs.vCBS) : 0,
				observacao: "Sujeito à condição de tomador do frete e vinculação a operação tributada.",
			},
		};
	} else if (regime.regime === "lucro_presumido") {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: "Análise contábil do frete — Lucro Presumido",
			resumo: "No Lucro Presumido não há crédito de PIS/COFINS sobre o frete. O ICMS destacado só gera crédito se a empresa for a tomadora do serviço e o transporte estiver ligado a operação tributada pelo ICMS.",
			alertas,
			creditosEstimados: {
				icms: icmsValor,
				ibsCbs: ibscbs ? r2(ibscbs.vIBS + ibscbs.vCBS) : 0,
				observacao: "Conferir se a empresa figura como tomadora do serviço de transporte.",
			},
		};
	} else {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: `Análise contábil do frete — ${regimeLabel}`,
			resumo: "Empresas no Simples Nacional ou MEI não apropriam créditos diretos de ICMS sobre conhecimentos de transporte tomados. Utilize as chaves de NF-e vinculadas para conciliação de custo de aquisição e estoque.",
			alertas,
			creditosEstimados: null,
		};
	}

	return {
		geral: {
			chave,
			chaveFormatada: chaveEmBlocos(chave),
			modelo: texto(ide, "mod") ?? (chave.length === 44 ? chave.slice(20, 22) : "57"),
			serie: texto(ide, "serie") ?? "",
			numero: texto(ide, "nCT") ?? "",
			cfop: texto(ide, "CFOP") ?? null,
			naturezaOperacao: texto(ide, "natOp") ?? null,
			emitidaEm: texto(ide, "dhEmi") ?? null,
			ambiente: tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null,
			versao: atributo(inf, "versao") ?? null,
			tipoCte: tpCTe,
			tipoCteLabel: tpCTe ? (TIPO_CTE_LABELS[tpCTe] ?? tpCTe) : "—",
			modal,
			modalLabel: modal ? (MODAL_LABELS[modal] ?? modal) : "—",
			tipoServico: tpServ,
			tipoServicoLabel: tpServ ? (SERVICO_LABELS[tpServ] ?? tpServ) : "—",
			inicio: {
				codigo: texto(ide, "cMunIni") ?? null,
				municipio: texto(ide, "xMunIni") ?? null,
				uf: texto(ide, "UFIni") ?? null,
			},
			fim: {
				codigo: texto(ide, "cMunFim") ?? null,
				municipio: texto(ide, "xMunFim") ?? null,
				uf: texto(ide, "UFFim") ?? null,
			},
			tomadorCodigo: tomaCod,
			tomadorPapel: tomaCod ? (TOMADOR_LABELS[tomaCod] ?? tomaCod) : "—",
			protocolo: texto(prot, "nProt") ?? null,
			autorizadaEm: texto(prot, "dhRecbto") ?? null,
			digestValue: texto(prot, "digVal") ?? null,
			cStat: texto(prot, "cStat") ?? null,
			xMotivo: texto(prot, "xMotivo") ?? null,
		},
		emitente: lerParticipante(emit, "enderEmit") as ParticipanteCte,
		remetente: lerParticipante(rem, "enderReme"),
		expedidor: lerParticipante(exped, "enderExped"),
		recebedor: lerParticipante(receb, "enderReceb"),
		destinatario: lerParticipante(dest, "enderDest"),
		tomadorOutros: toma4 ? lerParticipante(toma4, "enderToma") : null,
		prestacao: {
			vTPrest,
			vRec,
			vTotDFe,
			componentes: filhos(vPrest, "Comp").map((c) => ({
				nome: texto(c, "xNome") ?? "Componente",
				valor: num(c, "vComp"),
			})),
		},
		impostos: {
			vTotTrib: num(imp, "vTotTrib"),
			icms: {
				tipo: icmsTipo,
				cst: texto(icmsNo, "CST") ?? (icmsTipo === "ICMSSN" ? "SN" : null),
				vBC: icmsVbc,
				pICMS: icmsAliq,
				vICMS: icmsValor,
				pRedBC: icmsRed,
				vCred: icmsCred,
			},
			ibscbs,
			totalTributosDestacados,
			cargaTributariaPct,
		},
		carga: {
			vCarga: num(infCarga, "vCarga"),
			produtoPredominante: texto(infCarga, "proPred") ?? null,
			outrasCaracteristicas: texto(infCarga, "xOutCat") ?? null,
			medidas: filhos(infCarga, "infQ").map((q) => {
				const cod = texto(q, "cUnid") ?? "";
				return {
					codigo: cod,
					unidade: UNIDADE_CARGA[cod] ?? cod,
					tipo: texto(q, "tpMed") ?? "Medida",
					quantidade: num(q, "qCarga"),
				};
			}),
		},
		documentosOriginarios: { nfes, outros },
		complemento: {
			caracteristicaAdicional: texto(compl, "xCaracAd") ?? null,
			caracteristicaServico: texto(compl, "xCaracSer") ?? null,
			observacoes: texto(compl, "xObs") ?? null,
			infAdFisco: texto(imp, "infAdFisco") ?? null,
		},
		analiseRegime,
	};
}
