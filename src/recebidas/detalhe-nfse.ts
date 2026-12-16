// Leitura analítica completa de XML de NFS-e Nacional (<NFSe> / <CompNFSe>)
// para visualização detalhada no painel administrativo.

import { type No, atributo, chaveEmBlocos, filho, numero, primeiro, raizDoXml, texto } from "../danfe/leitura";
import type { RegimeTributarioConfig } from "../store";
import type { EnderecoAnalitico } from "./detalhe-xml";

export interface ParticipanteNfse {
	documento: string | null;
	nome: string | null;
	im: string | null;
	email: string | null;
	fone: string | null;
	regimeSimples: string | null;
	endereco: EnderecoAnalitico;
}

export interface DetalheAnaliticoNfse {
	geral: {
		chave: string;
		chaveFormatada: string;
		numero: string | null;
		numeroDps: string | null;
		serieDps: string | null;
		competencia: string | null;
		emitidaEm: string | null;
		processadaEm: string | null;
		ambiente: "producao" | "homologacao" | null;
		localEmissao: string | null;
		localPrestacao: string | null;
		localIncidencia: string | null;
		codigoTributacao: string | null;
		descricaoTributacao: string | null;
		nDFSe: string | null;
	};
	prestador: ParticipanteNfse;
	tomador: ParticipanteNfse | null;
	intermediario: ParticipanteNfse | null;
	servico: {
		descricao: string | null;
		codigoMunicipal: string | null;
		codigoNbs: string | null;
	};
	valores: {
		vServ: number;
		vDescIncond: number;
		vDescCond: number;
		vBC: number;
		pAliqAplic: number;
		vISSQN: number;
		issRetido: boolean;
		vRetISSQN: number;
		vPis: number;
		vCofins: number;
		vRetCP: number;
		vRetIRRF: number;
		vRetCSLL: number;
		vTotalRet: number;
		vLiq: number;
		vIBS: number;
		vCBS: number;
		totalTributos: number;
		cargaTributariaPct: number;
	};
	analiseRegime: {
		regimeConfigurado: string | null;
		titulo: string;
		resumo: string;
		alertas: string[];
	};
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (pai: No | undefined, nome: string) => numero(texto(pai, nome));

const SIMPLES_LABELS: Record<string, string> = {
	"1": "1 — Não optante",
	"2": "2 — Optante MEI",
	"3": "3 — Optante ME/EPP",
};

const REGIME_LABELS: Record<string, string> = {
	mei: "MEI (CRT 4)",
	simples_nacional: "Simples Nacional (CRT 1)",
	lucro_presumido: "Lucro Presumido (CRT 3)",
	lucro_real: "Lucro Real (CRT 3)",
};

function lerEnderecoNfse(no: No | undefined): EnderecoAnalitico {
	const nac = filho(no, "endNac");
	return {
		logradouro: texto(no, "xLgr") ?? null,
		numero: texto(no, "nro") ?? null,
		complemento: texto(no, "xCpl") ?? null,
		bairro: texto(no, "xBairro") ?? null,
		municipio: texto(no, "xMun") ?? null,
		codigoMunicipio: texto(nac, "cMun") ?? texto(no, "cMun") ?? null,
		uf: texto(no, "UF") ?? texto(nac, "UF") ?? null,
		cep: texto(nac, "CEP") ?? texto(no, "CEP") ?? null,
		fone: null,
	};
}

function lerParticipanteNfse(no: No | undefined, endFallback?: No | undefined): ParticipanteNfse | null {
	if (!no) return null;
	const end = filho(no, "end") ?? filho(no, "enderNac") ?? endFallback;
	const regTrib = filho(no, "regTrib");
	const opSimp = texto(regTrib, "opSimpNac");
	return {
		documento: texto(no, "CNPJ") ?? texto(no, "CPF") ?? texto(no, "NIF") ?? null,
		nome: texto(no, "xNome") ?? null,
		im: texto(no, "IM") ?? null,
		email: texto(no, "email") ?? null,
		fone: texto(no, "fone") ?? null,
		regimeSimples: opSimp ? (SIMPLES_LABELS[opSimp] ?? opSimp) : null,
		endereco: { ...lerEnderecoNfse(end), fone: texto(no, "fone") ?? null },
	};
}

export function analisarXmlNfse(xml: string, regime: RegimeTributarioConfig | null): DetalheAnaliticoNfse | null {
	const raiz = raizDoXml(xml);
	const inf = primeiro(raiz, "infNFSe");
	if (!inf) return null;
	const dps = primeiro(raiz, "infDPS");

	const chave = (atributo(inf, "Id") ?? "").replace(/^NFS/, "");
	const tpAmb = texto(dps, "tpAmb") ?? texto(inf, "ambGer");
	const ambiente: "producao" | "homologacao" | null = tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null;

	const emit = filho(inf, "emit");
	const prest = filho(dps, "prest");
	const toma = filho(dps, "toma");
	const interm = filho(dps, "interm");

	const serv = filho(dps, "serv");
	const cServ = filho(serv, "cServ");
	const locPrest = filho(serv, "locPrest");

	const valNota = filho(inf, "valores");
	const valDps = filho(dps, "valores");
	const desc = filho(valDps, "vDescCondIncond");
	const trib = filho(valDps, "trib");
	const tribMun = filho(trib, "tribMun");
	const tribFed = filho(trib, "tribFed");
	const piscof = filho(tribFed, "piscofins");

	const vServ = num(filho(valDps, "vServPrest"), "vServ");
	const vDescIncond = num(desc, "vDescIncond");
	const vDescCond = num(desc, "vDescCond");
	const vBC = num(valNota, "vBC") || vServ;
	const pAliqAplic = num(valNota, "pAliqAplic");
	const vISSQN = num(valNota, "vISSQN");
	const tpRetIss = texto(tribMun, "tpRetISSQN");
	const issRetido = tpRetIss === "2" || tpRetIss === "3";
	const vRetISSQN = num(valNota, "vRetISSQN") || (issRetido ? vISSQN : 0);
	const vPis = num(piscof, "vPis");
	const vCofins = num(piscof, "vCofins");
	const vRetCP = num(tribFed, "vRetCP");
	const vRetIRRF = num(tribFed, "vRetIRRF");
	const vRetCSLL = num(tribFed, "vRetCSLL");
	const vTotalRet = num(valNota, "vTotalRet");
	const vLiq = num(valNota, "vLiq") || r2(vServ - vDescIncond - vTotalRet);

	const ibsCbsNo = filho(inf, "IBSCBS") ?? filho(dps, "IBSCBS") ?? primeiro(inf, "IBSCBS") ?? primeiro(dps, "IBSCBS");
	const gVal = filho(ibsCbsNo, "valores") ?? filho(ibsCbsNo, "gIBSCBS") ?? ibsCbsNo;
	const gIbs = filho(gVal, "gIBS") ?? gVal;
	const vIBS = num(gIbs, "vIBS") || r2(num(filho(gIbs, "gIBSUF") ?? gVal, "vIBSUF") + num(filho(gIbs, "gIBSMun") ?? gVal, "vIBSMun"));
	const vCBS = num(filho(gVal, "gCBS") ?? gVal, "vCBS");

	const totalTributos = r2(vISSQN + vPis + vCofins + vRetCP + vRetIRRF + vRetCSLL + vIBS + vCBS);
	const baseCarga = vServ || vLiq;
	const cargaTributariaPct = baseCarga > 0 ? r2((totalTributos / baseCarga) * 100) : 0;

	const regimeLabel = regime ? (REGIME_LABELS[regime.regime] ?? regime.regime) : null;
	const alertas: string[] = [];
	if (issRetido || vRetISSQN > 0) {
		alertas.push("ISS retido na fonte: conferir recolhimento da guia de retenção ao município competente.");
	}
	if (vRetIRRF > 0 || vRetCSLL > 0 || vRetCP > 0) {
		alertas.push("Há retenções federais destacadas (IRRF / CSLL / INSS): validar envio na EFD-Reinf e recolhimento em DARF.");
	}
	if (vIBS > 0 || vCBS > 0) {
		alertas.push("NFS-e contém destaque de IBS/CBS (transição Reforma Tributária).");
	}
	const opSimpPrest = texto(filho(prest, "regTrib"), "opSimpNac");
	if (opSimpPrest === "2") {
		alertas.push("Prestador enquadrado como MEI (dispensado de retenção de IRRF/CSRF na fonte).");
	}

	let analiseRegime: DetalheAnaliticoNfse["analiseRegime"];
	if (!regime) {
		analiseRegime = {
			regimeConfigurado: null,
			titulo: "Configure o regime tributário da empresa",
			resumo: "Defina o regime tributário em Configuração para avaliar retenções obrigatórias na fonte e possibilidade de crédito de PIS/COFINS sobre serviços tomados.",
			alertas,
		};
	} else if (regime.regime === "lucro_real") {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: "Análise de serviço tomado — Lucro Real",
			resumo: "No Lucro Real, serviços diretamente aplicados como insumos à atividade produtiva ou comercial podem gerar créditos de PIS/COFINS quando sujeitos à tributação.",
			alertas,
		};
	} else if (regime.regime === "lucro_presumido") {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: "Análise de serviço tomado — Lucro Presumido",
			resumo: "Sem tomada de crédito de PIS/COFINS sobre serviços contratados. Mantenha o controle das retenções na fonte (ISS, INSS, IRRF e CSRF) na escrituração fiscal.",
			alertas,
		};
	} else {
		analiseRegime = {
			regimeConfigurado: regimeLabel,
			titulo: `Análise de serviço tomado — ${regimeLabel}`,
			resumo: "Empresas do Simples Nacional/MEI não apropriam crédito fiscal sobre notas de serviço tomadas, devendo conferir apenas eventuais retenções de ISS e INSS.",
			alertas,
		};
	}

	const prestParsed = lerParticipanteNfse(prest ?? emit, filho(emit, "enderNac")) ?? {
		documento: texto(emit, "CNPJ") ?? texto(emit, "CPF") ?? null,
		nome: texto(emit, "xNome") ?? null,
		im: texto(emit, "IM") ?? null,
		email: texto(emit, "email") ?? null,
		fone: texto(emit, "fone") ?? null,
		regimeSimples: null,
		endereco: lerEnderecoNfse(filho(emit, "enderNac")),
	};
	if (!prestParsed.nome && emit) prestParsed.nome = texto(emit, "xNome") ?? null;

	return {
		geral: {
			chave,
			chaveFormatada: chaveEmBlocos(chave),
			numero: texto(inf, "nNFSe") ?? null,
			numeroDps: texto(dps, "nDPS") ?? null,
			serieDps: texto(dps, "serie") ?? null,
			competencia: texto(dps, "dCompet") ?? null,
			emitidaEm: texto(dps, "dhEmi") ?? null,
			processadaEm: texto(inf, "dhProc") ?? null,
			ambiente,
			localEmissao: texto(inf, "xLocEmi") ?? null,
			localPrestacao: texto(inf, "xLocPrestacao") ?? texto(locPrest, "xMun") ?? null,
			localIncidencia: texto(inf, "xLocIncid") ?? null,
			codigoTributacao: texto(cServ, "cTribNac") ?? null,
			descricaoTributacao: texto(inf, "xTribNac") ?? null,
			nDFSe: texto(inf, "nDFSe") ?? null,
		},
		prestador: prestParsed,
		tomador: lerParticipanteNfse(toma),
		intermediario: lerParticipanteNfse(interm),
		servico: {
			descricao: texto(cServ, "xDescServ") ?? null,
			codigoMunicipal: texto(cServ, "cTribMun") ?? null,
			codigoNbs: texto(cServ, "cNBS") ?? null,
		},
		valores: {
			vServ,
			vDescIncond,
			vDescCond,
			vBC,
			pAliqAplic,
			vISSQN,
			issRetido,
			vRetISSQN,
			vPis,
			vCofins,
			vRetCP,
			vRetIRRF,
			vRetCSLL,
			vTotalRet,
			vLiq,
			vIBS,
			vCBS,
			totalTributos,
			cargaTributariaPct,
		},
		analiseRegime,
	};
}
