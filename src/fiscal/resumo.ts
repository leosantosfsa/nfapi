// Resumo fiscal de uma nota, lido do XML arquivado: natureza da operação, CFOP
// e os totais de impostos. É o que os relatórios e a planilha da exportação
// somam. Nada aqui conhece banco ou rede.

import { type No, atributo, filho, filhos, primeiro, raizDoXml, texto } from "../danfe/leitura";

export interface ValoresFiscais {
	/** Valor total do documento (vNF na NF-e e na NFC-e; valor líquido na NFS-e). */
	total: number;
	produtos: number;
	servicos: number;
	desconto: number;
	frete: number;
	seguro: number;
	outras: number;
	icms: number;
	icmsSt: number;
	fcp: number;
	ipi: number;
	pis: number;
	cofins: number;
	ii: number;
	iss: number;
	issRetido: number;
	irrf: number;
	csll: number;
	inss: number;
	ibs: number;
	cbs: number;
	is: number;
}

export interface ResumoFiscal {
	/** Operação do documento: entrada (`tpNF=0`) ou saída (`tpNF=1` ou NFS-e). */
	tipoOperacao: "entrada" | "saida" | null;
	/** Natureza da operação (NF-e, NFC-e) ou o código de tributação nacional do serviço (NFS-e). */
	natureza: string | null;
	/** Valor dos itens por CFOP (NF-e e NFC-e). */
	cfops: { cfop: string; valor: number }[];
	valores: ValoresFiscais;
	destinatario: { documento: string | null; nome: string | null; uf: string | null } | null;
	/** Data de emissão que está no XML. */
	emitidaEm: string | null;
}

export interface ItemFiscal {
	nItem: number;
	codigo: string;
	descricao: string;
	ncm: string;
	cest: string | null;
	cfop: string;
	cstCsosn: string | null;
	cClassTrib: string | null;
	quantidade: number;
	valorUnitario: number;
	valorTotal: number;
	desconto: number;
	bcIcms: number;
	icms: number;
	icmsSt: number;
	ipi: number;
	pis: number;
	cofins: number;
	difal: number;
	ibs: number;
	cbs: number;
	is: number;
}

export interface EventoFiscal {
	tpEvento: string;
	sequencia: number;
	descricao: string;
	dataHora: string | null;
	protocolo: string | null;
	detalhe: string | null;
}

export const VALORES_ZERADOS: ValoresFiscais = {
	total: 0, produtos: 0, servicos: 0, desconto: 0, frete: 0, seguro: 0, outras: 0,
	icms: 0, icmsSt: 0, fcp: 0, ipi: 0, pis: 0, cofins: 0, ii: 0, iss: 0,
	issRetido: 0, irrf: 0, csll: 0, inss: 0, ibs: 0, cbs: 0, is: 0,
};

const n = (pai: No | undefined, nome: string) => {
	const v = Number(texto(pai, nome) ?? 0);
	return Number.isFinite(v) ? v : 0;
};
const centavos = (v: number) => Math.round(v * 100) / 100;
const quem = (no: No | undefined) =>
	no ? { documento: texto(no, "CNPJ") ?? texto(no, "CPF") ?? texto(no, "idEstrangeiro") ?? texto(no, "NIF") ?? null, nome: texto(no, "xNome") ?? null } : null;

function primeiroFilhoElemento(pai: No | undefined): No | undefined {
	if (!pai) return undefined;
	for (let i = 0; i < pai.childNodes.length; i++) {
		const item = pai.childNodes.item(i) as No;
		if (item.nodeType === 1) return item;
	}
	return undefined;
}

function somarIbsCbsNo(no: No | undefined): { ibs: number; cbs: number } {
	if (!no) return { ibs: 0, cbs: 0 };
	const gIbs = filho(no, "gIBS") ?? primeiro(no, "gIBS");
	const gCbs = filho(no, "gCBS") ?? primeiro(no, "gCBS");
	const gSn = filho(no, "gTribSN") ?? primeiro(no, "gTribSN");
	const gUf = filho(gIbs, "gIBSUF") ?? filho(no, "gIBSUF");
	const gMun = filho(gIbs, "gIBSMun") ?? filho(no, "gIBSMun");
	const vIbsDireto = n(gIbs, "vIBS") || n(no, "vIBS");
	const vIbs = vIbsDireto || centavos(n(gUf, "vIBSUF") + n(gMun, "vIBSMun"));
	const vCbs = n(gCbs, "vCBS") || n(no, "vCBS");
	return {
		ibs: centavos(vIbs + n(gSn, "vIBSSN")),
		cbs: centavos(vCbs + n(gSn, "vCBSSN")),
	};
}

function daNfe(inf: No): ResumoFiscal {
	const ide = filho(inf, "ide");
	const tpNf = texto(ide, "tpNF");
	const tipoOperacao: ResumoFiscal["tipoOperacao"] = tpNf === "0" ? "entrada" : tpNf === "1" ? "saida" : null;
	const total = filho(inf, "total");
	const tot = filho(total, "ICMSTot");
	const rtc = filho(total, "IBSCBSTot");
	const dest = filho(inf, "dest");
	const porCfop = new Map<string, number>();
	for (const det of filhos(inf, "det")) {
		const prod = filho(det, "prod");
		const cfop = texto(prod, "CFOP");
		if (cfop) porCfop.set(cfop, (porCfop.get(cfop) ?? 0) + n(prod, "vProd"));
	}
	const d = quem(dest);
	const ibsCbs = somarIbsCbsNo(rtc);
	return {
		tipoOperacao,
		natureza: texto(ide, "natOp") ?? null,
		cfops: [...porCfop].map(([cfop, valor]) => ({ cfop, valor: centavos(valor) })).sort((a, b) => a.cfop.localeCompare(b.cfop)),
		valores: {
			...VALORES_ZERADOS,
			total: n(tot, "vNF"), produtos: n(tot, "vProd"), desconto: n(tot, "vDesc"), frete: n(tot, "vFrete"), seguro: n(tot, "vSeg"), outras: n(tot, "vOutro"),
			icms: n(tot, "vICMS"), icmsSt: n(tot, "vST"), fcp: centavos(n(tot, "vFCP") + n(tot, "vFCPST")), ipi: n(tot, "vIPI"), pis: n(tot, "vPIS"), cofins: n(tot, "vCOFINS"), ii: n(tot, "vII"),
			ibs: ibsCbs.ibs,
			cbs: ibsCbs.cbs,
			is: n(filho(total, "ISTot"), "vIS"),
		},
		destinatario: d ? { ...d, uf: texto(filho(dest, "enderDest"), "UF") ?? null } : null,
		emitidaEm: texto(ide, "dhEmi") ?? null,
	};
}

function daNfse(raiz: No): ResumoFiscal {
	const nfse = primeiro(raiz, "infNFSe");
	const dps = primeiro(raiz, "infDPS");
	const valoresDaNota = filho(nfse, "valores");
	const valoresDaDps = filho(dps, "valores");
	const servico = n(filho(valoresDaDps, "vServPrest"), "vServ");
	const descontos = filho(valoresDaDps, "vDescCondIncond");
	const trib = filho(valoresDaDps, "trib");
	const tribMun = filho(trib, "tribMun");
	const tribFed = filho(trib, "tribFed");
	const piscofins = filho(tribFed, "piscofins");
	const iss = n(valoresDaNota, "vISSQN");
	const tpRetIss = texto(tribMun, "tpRetISSQN");
	const vRetIssNota = n(valoresDaNota, "vRetISSQN");
	const issRetido = tpRetIss === "2" || tpRetIss === "3" ? (iss || vRetIssNota) : vRetIssNota;
	const ibsCbsNo = filho(nfse, "IBSCBS") ?? filho(dps, "IBSCBS") ?? primeiro(nfse, "IBSCBS") ?? primeiro(dps, "IBSCBS");
	const ibsCbs = somarIbsCbsNo(filho(ibsCbsNo, "valores") ?? filho(ibsCbsNo, "gIBSCBS") ?? ibsCbsNo);
	const toma = filho(dps, "toma");
	const d = quem(toma);
	const codigo = texto(primeiro(dps, "cServ"), "cTribNac");
	return {
		tipoOperacao: "saida",
		natureza: codigo ? `Serviço ${codigo}` : null,
		cfops: [],
		valores: {
			...VALORES_ZERADOS,
			total: valoresDaNota && texto(valoresDaNota, "vLiq") ? n(valoresDaNota, "vLiq") : servico,
			servicos: servico,
			desconto: centavos(n(descontos, "vDescIncond") + n(descontos, "vDescCond")),
			iss,
			issRetido,
			pis: n(piscofins, "vPis"),
			cofins: n(piscofins, "vCofins"),
			inss: n(tribFed, "vRetCP"),
			irrf: n(tribFed, "vRetIRRF"),
			csll: n(tribFed, "vRetCSLL"),
			ibs: ibsCbs.ibs,
			cbs: ibsCbs.cbs,
		},
		destinatario: d ? { ...d, uf: texto(primeiro(toma, "endNac"), "UF") ?? null } : null,
		emitidaEm: texto(dps, "dhEmi") ?? null,
	};
}

function daCte(inf: No): ResumoFiscal {
	const ide = filho(inf, "ide");
	const vPrest = filho(inf, "vPrest");
	const imp = filho(inf, "imp");
	const icmsNo = primeiroFilhoElemento(filho(imp, "ICMS"));
	const ibsCbsNo = filho(imp, "IBSCBS");
	const gIbsCbs = filho(ibsCbsNo, "gIBSCBS") ?? ibsCbsNo;
	const ibsCbs = somarIbsCbsNo(gIbsCbs);
	const dest = filho(inf, "dest");
	const d = quem(dest);
	const cfop = texto(ide, "CFOP");
	const total = n(vPrest, "vTPrest");
	const vIcms = n(icmsNo, "vICMS") || n(icmsNo, "vICMSOutraUF") || n(icmsNo, "vICMSSTRet");
	return {
		tipoOperacao: "entrada",
		natureza: texto(ide, "natOp") ?? null,
		cfops: cfop ? [{ cfop, valor: total }] : [],
		valores: {
			...VALORES_ZERADOS,
			total,
			frete: total,
			icms: vIcms,
			ibs: ibsCbs.ibs,
			cbs: ibsCbs.cbs,
		},
		destinatario: d ? { ...d, uf: texto(filho(dest, "enderDest"), "UF") ?? null } : null,
		emitidaEm: texto(ide, "dhEmi") ?? null,
	};
}

/** Resumo fiscal do XML de uma NF-e, NFC-e, CT-e ou NFS-e; null quando o XML não é uma nota. */
export function resumoFiscal(xml: string): ResumoFiscal | null {
	const raiz = raizDoXml(xml);
	const inf = primeiro(raiz, "infNFe");
	if (inf) return daNfe(inf);
	const cte = primeiro(raiz, "infCte");
	if (cte) return daCte(cte);
	if (raiz && (primeiro(raiz, "infNFSe") || primeiro(raiz, "infDPS"))) return daNfse(raiz);
	return null;
}

/** Itens analíticos de uma NF-e / NFC-e (`<det>`) para conferência contábil e SPED. */
export function extrairItensNfe(xml: string): ItemFiscal[] {
	const raiz = raizDoXml(xml);
	const inf = primeiro(raiz, "infNFe");
	if (!inf) return [];
	const saida: ItemFiscal[] = [];
	for (const det of filhos(inf, "det")) {
		const prod = filho(det, "prod");
		if (!prod) continue;
		const imposto = filho(det, "imposto");
		const icmsGrupo = primeiroFilhoElemento(filho(imposto, "ICMS"));
		const ipiGrupo = primeiroFilhoElemento(filho(imposto, "IPI"));
		const pisGrupo = primeiroFilhoElemento(filho(imposto, "PIS"));
		const cofinsGrupo = primeiroFilhoElemento(filho(imposto, "COFINS"));
		const ibsCbs = filho(imposto, "IBSCBS");
		const gIbsCbs = filho(ibsCbs, "gIBSCBS") ?? ibsCbs;
		const rtc = somarIbsCbsNo(gIbsCbs);
		const isGrupo = filho(imposto, "IS");
		const icmsUfDest = filho(imposto, "ICMSUFDest");
		saida.push({
			nItem: Number(atributo(det, "nItem") ?? saida.length + 1) || saida.length + 1,
			codigo: texto(prod, "cProd") ?? "",
			descricao: texto(prod, "xProd") ?? "",
			ncm: texto(prod, "NCM") ?? "",
			cest: texto(prod, "CEST") ?? null,
			cfop: texto(prod, "CFOP") ?? "",
			cstCsosn: texto(icmsGrupo, "CST") ?? texto(icmsGrupo, "CSOSN") ?? null,
			cClassTrib: texto(ibsCbs, "cClassTrib") ?? null,
			quantidade: n(prod, "qCom"),
			valorUnitario: n(prod, "vUnCom"),
			valorTotal: n(prod, "vProd"),
			desconto: n(prod, "vDesc"),
			bcIcms: n(icmsGrupo, "vBC"),
			icms: n(icmsGrupo, "vICMS"),
			icmsSt: n(icmsGrupo, "vICMSST"),
			ipi: n(ipiGrupo, "vIPI"),
			pis: n(pisGrupo, "vPIS"),
			cofins: n(cofinsGrupo, "vCOFINS"),
			difal: n(icmsUfDest, "vICMSUFDest"),
			ibs: rtc.ibs,
			cbs: rtc.cbs,
			is: n(isGrupo, "vIS"),
		});
	}
	return saida;
}

/** Dados principais de um evento XML arquivado (cancelamento, CC-e, manifestação ou cancelamento NFS-e). */
export function extrairEventoXml(xml: string): EventoFiscal | null {
	const raiz = raizDoXml(xml);
	if (!raiz) return null;
	const infEvento = primeiro(raiz, "infEvento");
	if (infEvento) {
		const detEvento = filho(infEvento, "detEvento");
		const retEvento = primeiro(raiz, "retEvento");
		const retInf = filho(retEvento, "infEvento");
		return {
			tpEvento: texto(infEvento, "tpEvento") ?? "",
			sequencia: Number(texto(infEvento, "nSeqEvento") ?? 1) || 1,
			descricao: texto(detEvento, "descEvento") ?? texto(retInf, "xEvento") ?? texto(infEvento, "tpEvento") ?? "Evento",
			dataHora: texto(infEvento, "dhEvento") ?? texto(retInf, "dhRegEvento") ?? null,
			protocolo: texto(retInf, "nProt") ?? texto(detEvento, "nProt") ?? null,
			detalhe: texto(detEvento, "xCorrecao") ?? texto(detEvento, "xJust") ?? null,
		};
	}
	const infPed = primeiro(raiz, "infPedReg");
	if (infPed) {
		const e101101 = filho(infPed, "e101101");
		const retInfNfse = primeiro(raiz, "infEvento") ?? primeiro(raiz, "infRegEvento");
		return {
			tpEvento: "101101",
			sequencia: 1,
			descricao: texto(e101101, "xDesc") ?? "Cancelamento de NFS-e",
			dataHora: texto(infPed, "dhEvento") ?? null,
			protocolo: texto(retInfNfse, "nProt") ?? null,
			detalhe: texto(e101101, "xMotivo") ?? null,
		};
	}
	return null;
}

/** Soma dois conjuntos de valores, campo a campo. */
export function somarValores(a: ValoresFiscais, b: Partial<ValoresFiscais> | undefined): ValoresFiscais {
	const saida = { ...a };
	for (const campo of Object.keys(VALORES_ZERADOS) as (keyof ValoresFiscais)[]) saida[campo] = centavos(saida[campo] + (b?.[campo] ?? 0));
	return saida;
}
