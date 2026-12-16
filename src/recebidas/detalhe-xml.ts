// Leitura analítica completa de XML de NF-e (modelo 55) e NFC-e (modelo 65) para o
// visualizador estilo Portal Nacional da NF-e com detalhamento contábil por item e imposto.

import { type No, atributo, chaveEmBlocos, filho, filhos, numero, primeiro, raizDoXml, texto } from "../danfe/leitura";
import type { RegimeTributarioConfig } from "../store";

export interface EnderecoAnalitico {
	logradouro: string | null;
	numero: string | null;
	complemento: string | null;
	bairro: string | null;
	municipio: string | null;
	codigoMunicipio: string | null;
	uf: string | null;
	cep: string | null;
	fone: string | null;
}

export interface ImpostoIcmsItem {
	tipo: string | null;
	orig: string | null;
	cst: string | null;
	vBC: number;
	pICMS: number;
	vICMS: number;
	pFCP: number;
	vFCP: number;
	vBCST: number;
	pICMSST: number;
	vICMSST: number;
	vFCPST: number;
	pCredSN: number;
	vCredICMSSN: number;
}

export interface ImpostoSimplesItem {
	cst: string | null;
	vBC: number;
	aliquota: number;
	valor: number;
}

export interface ImpostoIbsCbsItem {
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
}

export interface ImpostoIsItem {
	cst: string | null;
	cClassTrib: string | null;
	vBC: number;
	pIS: number;
	vIS: number;
}

export interface ItemAnaliticoNfe {
	nItem: number;
	codigo: string;
	ean: string | null;
	descricao: string;
	ncm: string;
	cest: string | null;
	cfop: string;
	unidade: string;
	quantidade: number;
	valorUnitario: number;
	valorBruto: number;
	desconto: number;
	frete: number;
	seguro: number;
	outros: number;
	valorLiquido: number;
	infAdProd: string | null;
	impostos: {
		vTotTrib: number;
		totalTributosItem: number;
		icms: ImpostoIcmsItem;
		ipi: ImpostoSimplesItem;
		pis: ImpostoSimplesItem;
		cofins: ImpostoSimplesItem;
		ibscbs: ImpostoIbsCbsItem | null;
		is: ImpostoIsItem | null;
	};
}

export interface ResumoCfop {
	cfop: string;
	itens: number;
	vProd: number;
	vDesc: number;
	vICMS: number;
	vST: number;
	vIPI: number;
	vPIS: number;
	vCOFINS: number;
	vIBS: number;
	vCBS: number;
}

export interface ResumoCst {
	cst: string;
	itens: number;
	vProd: number;
	vBC: number;
	vICMS: number;
	vST: number;
}

export interface AnaliseRegimeNfe {
	regimeConfigurado: string | null;
	titulo: string;
	resumo: string;
	alertas: string[];
	creditosEstimados: {
		icms: number;
		pisCofins: number;
		ibsCbs: number;
		observacao: string;
	} | null;
}

export interface DetalheAnaliticoNfe {
	geral: {
		chave: string;
		chaveFormatada: string;
		modelo: string;
		serie: string;
		numero: string;
		naturezaOperacao: string | null;
		emitidaEm: string | null;
		saidaEm: string | null;
		tipoOperacao: "entrada" | "saida" | null;
		tipoOperacaoLabel: string;
		destinoOperacao: string | null;
		destinoOperacaoLabel: string;
		finalidade: string | null;
		finalidadeLabel: string;
		presenca: string | null;
		presencaLabel: string;
		ambiente: "producao" | "homologacao" | null;
		versao: string | null;
		protocolo: string | null;
		autorizadaEm: string | null;
		digestValue: string | null;
		cStat: string | null;
		xMotivo: string | null;
	};
	emitente: {
		documento: string | null;
		nome: string | null;
		fantasia: string | null;
		ie: string | null;
		iest: string | null;
		im: string | null;
		cnae: string | null;
		crt: string | null;
		crtLabel: string;
		endereco: EnderecoAnalitico;
	};
	destinatario: {
		documento: string | null;
		nome: string | null;
		indIeDest: string | null;
		indIeDestLabel: string;
		ie: string | null;
		email: string | null;
		endereco: EnderecoAnalitico;
	} | null;
	totais: {
		vProd: number;
		vFrete: number;
		vSeg: number;
		vDesc: number;
		vOutro: number;
		vNF: number;
		vNFTot: number | null;
		vTotTrib: number;
		vBC: number;
		vICMS: number;
		vICMSDeson: number;
		vFCP: number;
		vBCST: number;
		vST: number;
		vFCPST: number;
		vFCPSTRet: number;
		vII: number;
		vIPI: number;
		vIPIDevol: number;
		vPIS: number;
		vCOFINS: number;
		vBCIBSCBS: number;
		vIBSUF: number;
		vIBSMun: number;
		vIBS: number;
		vCBS: number;
		vIS: number;
		totalTributosDestacados: number;
		cargaTributariaPct: number;
	};
	itens: ItemAnaliticoNfe[];
	resumoCfop: ResumoCfop[];
	resumoCst: ResumoCst[];
	transporte: {
		modFrete: string | null;
		modFreteLabel: string;
		transportadora: {
			documento: string | null;
			nome: string | null;
			ie: string | null;
			endereco: string | null;
			municipio: string | null;
			uf: string | null;
		} | null;
		veiculo: { placa: string | null; uf: string | null; rntc: string | null } | null;
		volumes: Array<{
			quantidade: number | null;
			especie: string | null;
			marca: string | null;
			numeracao: string | null;
			pesoLiquido: number | null;
			pesoBruto: number | null;
		}>;
	};
	cobranca: {
		fatura: { numero: string | null; valorOriginal: number; desconto: number; valorLiquido: number } | null;
		duplicatas: Array<{ numero: string | null; vencimento: string | null; valor: number }>;
		pagamentos: Array<{
			tPag: string;
			tPagLabel: string;
			indPag: string | null;
			valor: number;
			dataPagamento: string | null;
			autorizacao: string | null;
		}>;
		vTroco: number;
	};
	informacoesAdicionais: {
		infCpl: string | null;
		infAdFisco: string | null;
	};
	analiseRegime: AnaliseRegimeNfe;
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

const CRT_LABELS: Record<string, string> = {
	"1": "1 — Simples Nacional",
	"2": "2 — Simples Nacional (Excesso de sublimite)",
	"3": "3 — Regime Normal",
	"4": "4 — Simples Nacional (MEI)",
};

const DESTINO_LABELS: Record<string, string> = {
	"1": "1 — Operação interna",
	"2": "2 — Operação interestadual",
	"3": "3 — Operação com exterior",
};

const FINALIDADE_LABELS: Record<string, string> = {
	"1": "1 — NF-e normal",
	"2": "2 — NF-e complementar",
	"3": "3 — NF-e de ajuste",
	"4": "4 — Devolução de mercadoria",
	"5": "5 — Nota de crédito",
	"6": "6 — Nota de débito",
};

const PRESENCA_LABELS: Record<string, string> = {
	"0": "0 — Não se aplica",
	"1": "1 — Operação presencial",
	"2": "2 — Operação não presencial (Internet)",
	"3": "3 — Operação não presencial (Teleatendimento)",
	"4": "4 — NFC-e em operação com entrega em domicílio",
	"5": "5 — Operação presencial, fora do estabelecimento",
	"9": "9 — Operação não presencial, outros",
};

const IND_IE_LABELS: Record<string, string> = {
	"1": "1 — Contribuinte ICMS",
	"2": "2 — Contribuinte isento de IE",
	"9": "9 — Não contribuinte",
};

const MOD_FRETE_LABELS: Record<string, string> = {
	"0": "0 — Por conta do remetente (CIF)",
	"1": "1 — Por conta do destinatário (FOB)",
	"2": "2 — Por conta de terceiros",
	"3": "3 — Transporte próprio do remetente",
	"4": "4 — Transporte próprio do destinatário",
	"9": "9 — Sem ocorrência de transporte",
};

const PAGAMENTO_LABELS: Record<string, string> = {
	"01": "Dinheiro",
	"02": "Cheque",
	"03": "Cartão de Crédito",
	"04": "Cartão de Débito",
	"05": "Cartão da Loja (Private Label)",
	"10": "Vale Alimentação",
	"11": "Vale Refeição",
	"12": "Vale Presente",
	"13": "Vale Combustível",
	"14": "Duplicata Mercantil",
	"15": "Boleto Bancário",
	"16": "Depósito Bancário",
	"17": "Pagamento Instantâneo (PIX) — Dinâmico",
	"18": "Transferência bancária / Carteira Digital",
	"19": "Programa de fidelidade / Cashback / Crédito Virtual",
	"20": "Pagamento Instantâneo (PIX) — Estático",
	"21": "Crédito em Loja",
	"22": "Pagamento Eletrônico não Informado",
	"90": "Sem pagamento",
	"99": "Outros",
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

function nomeRegimeFormatado(regime: RegimeTributarioConfig | null): string | null {
	if (!regime) return null;
	const base = REGIME_LABELS[regime.regime] ?? regime.regime;
	if (regime.regime === "simples_nacional" && regime.anexoSimples) {
		const aliq = regime.aliquotaEfetiva !== null ? ` · ${regime.aliquotaEfetiva.toFixed(2)}%` : "";
		return `${base} · Anexo ${regime.anexoSimples}${aliq}`;
	}
	return base;
}

function construirAnaliseRegime(
	regime: RegimeTributarioConfig | null,
	papel: "recebida" | "emitida",
	crtEmitente: string | null,
	idDest: string | null,
	totais: DetalheAnaliticoNfe["totais"],
): AnaliseRegimeNfe {
	const label = nomeRegimeFormatado(regime);
	const alertas: string[] = [];

	if (papel === "emitida") {
		if (!regime) {
			return {
				regimeConfigurado: null,
				titulo: "Enquadramento tributário da empresa não definido",
				resumo: "Configure o regime tributário (MEI, Simples Nacional, Lucro Presumido ou Lucro Real) em Configuração para validar automaticamente o CRT das notas emitidas.",
				alertas,
				creditosEstimados: null,
			};
		}
		if (crtEmitente && crtEmitente !== regime.crt && !(regime.regime === "simples_nacional" && crtEmitente === "2")) {
			alertas.push(`Divergência de CRT: o XML foi emitido com CRT ${crtEmitente}, mas a empresa está configurada como ${label} (CRT esperado: ${regime.crt}).`);
		}
		if (totais.vIBS > 0 || totais.vCBS > 0 || totais.vIS > 0) {
			alertas.push("Documento contém destaque dos tributos da Reforma Tributária (IBS/CBS/IS).");
		}
		return {
			regimeConfigurado: label,
			titulo: `Conferência de saída — ${label}`,
			resumo: `Total da operação ${totais.vNF > 0 ? `com carga tributária destacada de ${totais.cargaTributariaPct.toFixed(2)}% sobre o valor da NF` : "registrado"}.`,
			alertas,
			creditosEstimados: null,
		};
	}

	// Notas recebidas (entradas de mercadorias/insumos)
	if (!regime) {
		return {
			regimeConfigurado: null,
			titulo: "Configure o regime tributário da empresa",
			resumo: "Defina em Configuração > Certificado e Ambiente se a empresa é MEI, Simples Nacional, Lucro Presumido ou Lucro Real para enxergar o potencial de aproveitamento de créditos fiscais e alertas de DIFAL/ST.",
			alertas,
			creditosEstimados: null,
		};
	}

	if (idDest === "2") {
		alertas.push("Operação interestadual (idDest = 2): conferir eventual incidência de DIFAL ou antecipação de ICMS na UF de destino.");
	}
	if (totais.vST > 0) {
		alertas.push(`Nota possui ICMS-ST retido/destacado (${totais.vST.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}): conferir classificação CFOP/CST para evitar bitributação na revenda.`);
	}
	if (totais.vIBS > 0 || totais.vCBS > 0) {
		alertas.push("Nota possui IBS/CBS destacados (transição Reforma Tributária): conferir escrituração conforme cronograma vigente.");
	}

	if (regime.regime === "lucro_real") {
		const pisCofins = r2(totais.vPIS + totais.vCOFINS);
		const ibsCbs = r2(totais.vIBS + totais.vCBS);
		return {
			regimeConfigurado: label,
			titulo: "Análise contábil — Lucro Real (Não Cumulativo)",
			resumo: "No Lucro Real, insumos e mercadorias para revenda permitem em regra aproveitamento de créditos de ICMS, PIS/COFINS (não cumulativos) e IBS/CBS destacados, observando vedações por NCM/CST (ex.: monofásico, ST ou uso e consumo).",
			alertas,
			creditosEstimados: {
				icms: totais.vICMS,
				pisCofins,
				ibsCbs,
				observacao: "Valores nominais destacados no XML sujeitos à conferência de CFOP de entrada e elegibilidade de crédito.",
			},
		};
	}

	if (regime.regime === "lucro_presumido") {
		return {
			regimeConfigurado: label,
			titulo: "Análise contábil — Lucro Presumido (Cumulativo)",
			resumo: "No Lucro Presumido não há tomada de crédito de PIS e COFINS sobre entradas (regime cumulativo). O crédito de ICMS destacado pode ser aproveitado na apuração estadual quando ligado à comercialização ou industrialização.",
			alertas,
			creditosEstimados: {
				icms: totais.vICMS,
				pisCofins: 0,
				ibsCbs: r2(totais.vIBS + totais.vCBS),
				observacao: "PIS/COFINS zerado por ser regime cumulativo; ICMS e IBS/CBS sujeitos à elegibilidade da operação.",
			},
		};
	}

	// MEI ou Simples Nacional
	return {
		regimeConfigurado: label,
		titulo: `Análise contábil — ${label}`,
		resumo: "Empresas no Simples Nacional ou MEI não aproveitam créditos diretos de ICMS, IPI ou PIS/COFINS pelas entradas. O foco de conferência deve estar no controle de ICMS-ST pago na origem e no DIFAL em compras interestaduais.",
		alertas,
		creditosEstimados: null,
	};
}

export function analisarXmlNfe(
	xml: string,
	regime: RegimeTributarioConfig | null,
	papel: "recebida" | "emitida",
): DetalheAnaliticoNfe | null {
	const raiz = raizDoXml(xml);
	const inf = primeiro(raiz, "infNFe");
	if (!inf) return null;

	const ide = filho(inf, "ide");
	const emit = filho(inf, "emit");
	const dest = filho(inf, "dest");
	const total = filho(inf, "total");
	const tot = filho(total, "ICMSTot");
	const rtcTot = filho(total, "IBSCBSTot");
	const isTot = filho(total, "ISTot");
	const prot = primeiro(filho(raiz, "protNFe"), "infProt");

	const chave = (atributo(inf, "Id") ?? "").replace(/^NFe/, "");
	const tpNF = texto(ide, "tpNF");
	const tipoOperacao = tpNF === "0" ? "entrada" : tpNF === "1" ? "saida" : null;
	const idDest = texto(ide, "idDest") ?? null;
	const finNFe = texto(ide, "finNFe") ?? null;
	const indPres = texto(ide, "indPres") ?? null;
	const tpAmb = texto(ide, "tpAmb");
	const crt = texto(emit, "CRT") ?? null;
	const indIeDest = texto(dest, "indIEDest") ?? null;

	const vProd = num(tot, "vProd");
	const vFrete = num(tot, "vFrete");
	const vSeg = num(tot, "vSeg");
	const vDesc = num(tot, "vDesc");
	const vOutro = num(tot, "vOutro");
	const vNF = num(tot, "vNF");
	const vNFTotStr = texto(tot, "vNFTot");
	const vNFTot = vNFTotStr !== undefined ? numero(vNFTotStr) : null;
	const vTotTrib = num(tot, "vTotTrib");
	const vBC = num(tot, "vBC");
	const vICMS = num(tot, "vICMS");
	const vICMSDeson = num(tot, "vICMSDeson");
	const vFCP = num(tot, "vFCP");
	const vBCST = num(tot, "vBCST");
	const vST = num(tot, "vST");
	const vFCPST = num(tot, "vFCPST");
	const vFCPSTRet = num(tot, "vFCPSTRet");
	const vII = num(tot, "vII");
	const vIPI = num(tot, "vIPI");
	const vIPIDevol = num(tot, "vIPIDevol");
	const vPIS = num(tot, "vPIS");
	const vCOFINS = num(tot, "vCOFINS");

	const gIbs = filho(rtcTot, "gIBS") ?? primeiro(rtcTot, "gIBS");
	const gIbsUf = filho(gIbs, "gIBSUF") ?? filho(rtcTot, "gIBSUF");
	const gIbsMun = filho(gIbs, "gIBSMun") ?? filho(rtcTot, "gIBSMun");
	const gCbs = filho(rtcTot, "gCBS") ?? primeiro(rtcTot, "gCBS");
	const vBCIBSCBS = num(rtcTot, "vBCIBSCBS");
	const vIBSUF = num(gIbsUf, "vIBSUF");
	const vIBSMun = num(gIbsMun, "vIBSMun");
	const vIBS = num(gIbs, "vIBS") || r2(vIBSUF + vIBSMun);
	const vCBS = num(gCbs, "vCBS");
	const vIS = num(isTot, "vIS");

	const totalTributosDestacados = r2(vICMS + vST + vFCP + vFCPST + vIPI + vPIS + vCOFINS + vII + vIBS + vCBS + vIS);
	const cargaTributariaPct = vNF > 0 ? r2((totalTributosDestacados / vNF) * 100) : 0;

	const totais: DetalheAnaliticoNfe["totais"] = {
		vProd, vFrete, vSeg, vDesc, vOutro, vNF, vNFTot, vTotTrib,
		vBC, vICMS, vICMSDeson, vFCP, vBCST, vST, vFCPST, vFCPSTRet, vII, vIPI, vIPIDevol, vPIS, vCOFINS,
		vBCIBSCBS, vIBSUF, vIBSMun, vIBS, vCBS, vIS,
		totalTributosDestacados, cargaTributariaPct,
	};

	const itens: ItemAnaliticoNfe[] = [];
	const cfopMap = new Map<string, ResumoCfop>();
	const cstMap = new Map<string, ResumoCst>();

	for (const det of filhos(inf, "det")) {
		const prod = filho(det, "prod");
		if (!prod) continue;
		const imposto = filho(det, "imposto");
		const icmsNo = primeiroFilhoElemento(filho(imposto, "ICMS"));
		const ipiNo = primeiroFilhoElemento(filho(imposto, "IPI"));
		const pisNo = primeiroFilhoElemento(filho(imposto, "PIS"));
		const cofinsNo = primeiroFilhoElemento(filho(imposto, "COFINS"));
		const ibsCbsNo = filho(imposto, "IBSCBS");
		const isNo = filho(imposto, "IS");

		const itemIcms: ImpostoIcmsItem = {
			tipo: icmsNo?.localName ?? null,
			orig: texto(icmsNo, "orig") ?? null,
			cst: texto(icmsNo, "CST") ?? texto(icmsNo, "CSOSN") ?? null,
			vBC: num(icmsNo, "vBC"),
			pICMS: num(icmsNo, "pICMS"),
			vICMS: num(icmsNo, "vICMS"),
			pFCP: num(icmsNo, "pFCP"),
			vFCP: num(icmsNo, "vFCP"),
			vBCST: num(icmsNo, "vBCST"),
			pICMSST: num(icmsNo, "pICMSST"),
			vICMSST: num(icmsNo, "vICMSST"),
			vFCPST: num(icmsNo, "vFCPST"),
			pCredSN: num(icmsNo, "pCredSN"),
			vCredICMSSN: num(icmsNo, "vCredICMSSN"),
		};

		// No IPI, IPITrib fica dentro de IPI; cCST pode estar em IPINT/IPITrib.
		const ipiTarget = icmsSiblingOrChild(filho(imposto, "IPI"), "IPITrib", "IPINT") ?? ipiNo;
		const itemIpi: ImpostoSimplesItem = {
			cst: texto(ipiTarget, "CST") ?? null,
			vBC: num(ipiTarget, "vBC"),
			aliquota: num(ipiTarget, "pIPI"),
			valor: num(ipiTarget, "vIPI"),
		};
		const itemPis: ImpostoSimplesItem = {
			cst: texto(pisNo, "CST") ?? null,
			vBC: num(pisNo, "vBC"),
			aliquota: num(pisNo, "pPIS"),
			valor: num(pisNo, "vPIS"),
		};
		const itemCofins: ImpostoSimplesItem = {
			cst: texto(cofinsNo, "CST") ?? null,
			vBC: num(cofinsNo, "vBC"),
			aliquota: num(cofinsNo, "pCOFINS"),
			valor: num(cofinsNo, "vCOFINS"),
		};

		let itemIbsCbs: ImpostoIbsCbsItem | null = null;
		if (ibsCbsNo) {
			const g = filho(ibsCbsNo, "gIBSCBS") ?? ibsCbsNo;
			const gI = filho(g, "gIBS") ?? g;
			const uf = filho(gI, "gIBSUF") ?? g;
			const mun = filho(gI, "gIBSMun") ?? g;
			const cbs = filho(g, "gCBS") ?? g;
			const vuf = num(uf, "vIBSUF");
			const vmun = num(mun, "vIBSMun");
			const vibs = num(gI, "vIBS") || r2(vuf + vmun);
			itemIbsCbs = {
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

		let itemIs: ImpostoIsItem | null = null;
		if (isNo) {
			itemIs = {
				cst: texto(isNo, "CSTIS") ?? texto(isNo, "CST") ?? null,
				cClassTrib: texto(isNo, "cClassTribIS") ?? texto(isNo, "cClassTrib") ?? null,
				vBC: num(isNo, "vBCIS") || num(isNo, "vBC"),
				pIS: num(isNo, "pIS"),
				vIS: num(isNo, "vIS"),
			};
		}

		const itemBruto = num(prod, "vProd");
		const itemDesc = num(prod, "vDesc");
		const itemFrete = num(prod, "vFrete");
		const itemSeg = num(prod, "vSeg");
		const itemOutro = num(prod, "vOutro");
		const totalTributosItem = r2(
			itemIcms.vICMS + itemIcms.vICMSST + itemIcms.vFCP + itemIcms.vFCPST +
			itemIpi.valor + itemPis.valor + itemCofins.valor +
			(itemIbsCbs ? itemIbsCbs.vIBS + itemIbsCbs.vCBS : 0) +
			(itemIs ? itemIs.vIS : 0),
		);
		const cfop = texto(prod, "CFOP") ?? "";
		const nItem = Number(atributo(det, "nItem") ?? itens.length + 1) || itens.length + 1;

		itens.push({
			nItem,
			codigo: texto(prod, "cProd") ?? "",
			ean: texto(prod, "cEAN") && texto(prod, "cEAN") !== "SEM GTIN" ? (texto(prod, "cEAN") ?? null) : null,
			descricao: texto(prod, "xProd") ?? "",
			ncm: texto(prod, "NCM") ?? "",
			cest: texto(prod, "CEST") ?? null,
			cfop,
			unidade: texto(prod, "uCom") ?? "",
			quantidade: num(prod, "qCom"),
			valorUnitario: num(prod, "vUnCom"),
			valorBruto: itemBruto,
			desconto: itemDesc,
			frete: itemFrete,
			seguro: itemSeg,
			outros: itemOutro,
			valorLiquido: r2(itemBruto - itemDesc + itemFrete + itemSeg + itemOutro),
			infAdProd: texto(det, "infAdProd") ?? null,
			impostos: {
				vTotTrib: num(imposto, "vTotTrib"),
				totalTributosItem,
				icms: itemIcms,
				ipi: itemIpi,
				pis: itemPis,
				cofins: itemCofins,
				ibscbs: itemIbsCbs,
				is: itemIs,
			},
		});

		const cfopChave = cfop || "—";
		const cf = cfopMap.get(cfopChave) ?? { cfop: cfopChave, itens: 0, vProd: 0, vDesc: 0, vICMS: 0, vST: 0, vIPI: 0, vPIS: 0, vCOFINS: 0, vIBS: 0, vCBS: 0 };
		cf.itens++;
		cf.vProd = r2(cf.vProd + itemBruto);
		cf.vDesc = r2(cf.vDesc + itemDesc);
		cf.vICMS = r2(cf.vICMS + itemIcms.vICMS);
		cf.vST = r2(cf.vST + itemIcms.vICMSST);
		cf.vIPI = r2(cf.vIPI + itemIpi.valor);
		cf.vPIS = r2(cf.vPIS + itemPis.valor);
		cf.vCOFINS = r2(cf.vCOFINS + itemCofins.valor);
		cf.vIBS = r2(cf.vIBS + (itemIbsCbs?.vIBS ?? 0));
		cf.vCBS = r2(cf.vCBS + (itemIbsCbs?.vCBS ?? 0));
		cfopMap.set(cfopChave, cf);

		const cstChave = itemIcms.cst ?? "—";
		const cs = cstMap.get(cstChave) ?? { cst: cstChave, itens: 0, vProd: 0, vBC: 0, vICMS: 0, vST: 0 };
		cs.itens++;
		cs.vProd = r2(cs.vProd + itemBruto);
		cs.vBC = r2(cs.vBC + itemIcms.vBC);
		cs.vICMS = r2(cs.vICMS + itemIcms.vICMS);
		cs.vST = r2(cs.vST + itemIcms.vICMSST);
		cstMap.set(cstChave, cs);
	}

	const transp = filho(inf, "transp");
	const modFrete = texto(transp, "modFrete") ?? null;
	const transporta = filho(transp, "transporta");
	const veic = filho(transp, "veicTransp");

	const cobr = filho(inf, "cobr");
	const fat = filho(cobr, "fat");
	const pag = filho(inf, "pag");
	const infAdic = filho(inf, "infAdic");

	return {
		geral: {
			chave,
			chaveFormatada: chaveEmBlocos(chave),
			modelo: texto(ide, "mod") ?? (chave.length === 44 ? chave.slice(20, 22) : ""),
			serie: texto(ide, "serie") ?? "",
			numero: texto(ide, "nNF") ?? "",
			naturezaOperacao: texto(ide, "natOp") ?? null,
			emitidaEm: texto(ide, "dhEmi") ?? null,
			saidaEm: texto(ide, "dhSaiEnt") ?? null,
			tipoOperacao,
			tipoOperacaoLabel: tipoOperacao === "entrada" ? "0 — Entrada" : tipoOperacao === "saida" ? "1 — Saída" : "—",
			destinoOperacao: idDest,
			destinoOperacaoLabel: idDest ? (DESTINO_LABELS[idDest] ?? idDest) : "—",
			finalidade: finNFe,
			finalidadeLabel: finNFe ? (FINALIDADE_LABELS[finNFe] ?? finNFe) : "—",
			presenca: indPres,
			presencaLabel: indPres ? (PRESENCA_LABELS[indPres] ?? indPres) : "—",
			ambiente: tpAmb === "1" ? "producao" : tpAmb === "2" ? "homologacao" : null,
			versao: atributo(inf, "versao") ?? null,
			protocolo: texto(prot, "nProt") ?? null,
			autorizadaEm: texto(prot, "dhRecbto") ?? null,
			digestValue: texto(prot, "digVal") ?? null,
			cStat: texto(prot, "cStat") ?? null,
			xMotivo: texto(prot, "xMotivo") ?? null,
		},
		emitente: {
			documento: texto(emit, "CNPJ") ?? texto(emit, "CPF") ?? null,
			nome: texto(emit, "xNome") ?? null,
			fantasia: texto(emit, "xFant") ?? null,
			ie: texto(emit, "IE") ?? null,
			iest: texto(emit, "IEST") ?? null,
			im: texto(emit, "IM") ?? null,
			cnae: texto(emit, "CNAE") ?? null,
			crt,
			crtLabel: crt ? (CRT_LABELS[crt] ?? crt) : "—",
			endereco: lerEndereco(filho(emit, "enderEmit")),
		},
		destinatario: dest
			? {
					documento: texto(dest, "CNPJ") ?? texto(dest, "CPF") ?? texto(dest, "idEstrangeiro") ?? null,
					nome: texto(dest, "xNome") ?? null,
					indIeDest,
					indIeDestLabel: indIeDest ? (IND_IE_LABELS[indIeDest] ?? indIeDest) : "—",
					ie: texto(dest, "IE") ?? null,
					email: texto(dest, "email") ?? null,
					endereco: lerEndereco(filho(dest, "enderDest")),
			  }
			: null,
		totais,
		itens,
		resumoCfop: [...cfopMap.values()].sort((a, b) => a.cfop.localeCompare(b.cfop)),
		resumoCst: [...cstMap.values()].sort((a, b) => a.cst.localeCompare(b.cst)),
		transporte: {
			modFrete,
			modFreteLabel: modFrete ? (MOD_FRETE_LABELS[modFrete] ?? modFrete) : "—",
			transportadora: transporta
				? {
						documento: texto(transporta, "CNPJ") ?? texto(transporta, "CPF") ?? null,
						nome: texto(transporta, "xNome") ?? null,
						ie: texto(transporta, "IE") ?? null,
						endereco: texto(transporta, "xEnder") ?? null,
						municipio: texto(transporta, "xMun") ?? null,
						uf: texto(transporta, "UF") ?? null,
				  }
				: null,
			veiculo: veic ? { placa: texto(veic, "placa") ?? null, uf: texto(veic, "UF") ?? null, rntc: texto(veic, "RNTC") ?? null } : null,
			volumes: filhos(transp, "vol").map((v) => ({
				quantidade: texto(v, "qVol") ? numero(texto(v, "qVol")) : null,
				especie: texto(v, "esp") ?? null,
				marca: texto(v, "marca") ?? null,
				numeracao: texto(v, "nVol") ?? null,
				pesoLiquido: texto(v, "pesoL") ? numero(texto(v, "pesoL")) : null,
				pesoBruto: texto(v, "pesoB") ? numero(texto(v, "pesoB")) : null,
			})),
		},
		cobranca: {
			fatura: fat
				? {
						numero: texto(fat, "nFat") ?? null,
						valorOriginal: num(fat, "vOrig"),
						desconto: num(fat, "vDesc"),
						valorLiquido: num(fat, "vLiq"),
				  }
				: null,
			duplicatas: filhos(cobr, "dup").map((d) => ({
				numero: texto(d, "nDup") ?? null,
				vencimento: texto(d, "dVenc") ?? null,
				valor: num(d, "vDup"),
			})),
			pagamentos: filhos(pag, "detPag").map((p) => {
				const tPag = texto(p, "tPag") ?? "";
				const card = filho(p, "card");
				return {
					tPag,
					tPagLabel: PAGAMENTO_LABELS[tPag] ?? (texto(p, "xPag") || tPag || "Não informado"),
					indPag: texto(p, "indPag") ?? null,
					valor: num(p, "vPag"),
					dataPagamento: texto(p, "dPag") ?? null,
					autorizacao: texto(card, "cAut") ?? null,
				};
			}),
			vTroco: num(pag, "vTroco"),
		},
		informacoesAdicionais: {
			infCpl: texto(infAdic, "infCpl") ?? null,
			infAdFisco: texto(infAdic, "infAdFisco") ?? null,
		},
		analiseRegime: construirAnaliseRegime(regime, papel, crt, idDest, totais),
	};
}

function icmsSiblingOrChild(pai: No | undefined, preferido: string, fallback: string): No | undefined {
	return filho(pai, preferido) ?? filho(pai, fallback);
}
