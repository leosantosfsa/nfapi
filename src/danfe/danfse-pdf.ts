// DANFSe v2.0 (Documento Auxiliar da NFS-e Nacional) em PDF, A4 retrato,
// montado sob demanda a partir do XML arquivado (<NFSe>).

import { type PDFFont, type PDFImage, type PDFPage, PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { PRETO, desenharQr, encurtar, imprimivel, matrizQr, quebrar } from "./desenho";
import {
	type Logotipo, type No, atributo, data, dataHora, decimal, dinheiro, documento, filho, numero, primeiro, raizDoXml,
	telefone, texto,
} from "./leitura";

export class DanfseError extends Error {}

export interface OpcoesDanfse {
	cancelada?: boolean;
	logotipo?: Logotipo;
}

const MM = 72 / 25.4;
const LARGURA_FOLHA = 210;
const ALTURA_FOLHA = 297;
const X0 = 5;
const LARGURA = 200;
const TOPO = 5;
const FIM_QUADRO = 280;
const COL = [X0 + 1.5, X0 + 51, X0 + 101, X0 + 151] as const;

const VERDE_NFSE = rgb(0.11, 0.56, 0.36);
const CINZA_NFSE = rgb(0.35, 0.42, 0.48);
const VERMELHO_AVISO = rgb(0.82, 0.08, 0.08);

type Alinhar = "esquerda" | "centro" | "direita";

const EMITENTE_DPS: Record<string, string> = {
	"1": "Prestador",
	"2": "Tomador",
	"3": "Intermediário",
};

const FINALIDADE_NFSE: Record<string, string> = {
	"0": "NFS-e regular",
	"1": "Substituição",
};

const SIMPLES_COMPETENCIA: Record<string, string> = {
	"1": "Não Optante",
	"2": "Optante - Microempreendedor Individual (MEI)",
	"3": "Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)",
};

const APURACAO_SN: Record<string, string> = {
	"1": "Regime de apuração dos tributos federais e municipal pelo SN",
	"2": "Regime de apuração dos tributos federais pelo SN e ISSQN fora",
	"3": "Regime de apuração dos tributos federais e ISSQN fora do SN",
};

const TRIBUTACAO_ISSQN: Record<string, string> = {
	"1": "Operação Tributável",
	"2": "Imunidade",
	"3": "Exportação de Serviço",
	"4": "Não Incidência",
};

const RETENCAO_ISSQN: Record<string, string> = {
	"1": "Não Retido",
	"2": "Retido pelo Tomador",
	"3": "Retido pelo Intermediário",
};

class Folha {
	readonly page: PDFPage;
	readonly comum: PDFFont;
	readonly forte: PDFFont;

	constructor(page: PDFPage, comum: PDFFont, forte: PDFFont) {
		this.page = page;
		this.comum = comum;
		this.forte = forte;
	}

	private y(mm: number): number {
		return (ALTURA_FOLHA - mm) * MM;
	}

	caixa(x: number, y: number, w: number, h: number, espessura = 0.5): void {
		this.page.drawRectangle({
			x: x * MM,
			y: this.y(y + h),
			width: w * MM,
			height: h * MM,
			borderColor: PRETO,
			borderWidth: espessura,
		});
	}

	linha(y: number, x1 = X0, x2 = X0 + LARGURA, espessura = 0.5): void {
		this.page.drawLine({
			start: { x: x1 * MM, y: this.y(y) },
			end: { x: x2 * MM, y: this.y(y) },
			thickness: espessura,
			color: PRETO,
		});
	}

	texto(
		t: string,
		x: number,
		y: number,
		tamanho: number,
		o: { negrito?: boolean; alinhar?: Alinhar; w?: number; cor?: ReturnType<typeof rgb> } = {},
	): void {
		const s = imprimivel(t);
		if (!s) return;
		const fonte = o.negrito ? this.forte : this.comum;
		const largura = fonte.widthOfTextAtSize(s, tamanho) / MM;
		const dx = o.alinhar === "centro" ? ((o.w ?? 0) - largura) / 2 : o.alinhar === "direita" ? (o.w ?? 0) - largura : 0;
		this.page.drawText(s, {
			x: (x + dx) * MM,
			y: this.y(y),
			size: tamanho,
			font: fonte,
			color: o.cor ?? PRETO,
		});
	}

	ajustado(
		t: string,
		x: number,
		y: number,
		w: number,
		tamanho: number,
		o: { negrito?: boolean; alinhar?: Alinhar; minimo?: number; cor?: ReturnType<typeof rgb> } = {},
	): void {
		const fonte = o.negrito ? this.forte : this.comum;
		const s = imprimivel(t);
		let tam = tamanho;
		while (tam > (o.minimo ?? tamanho * 0.72) && fonte.widthOfTextAtSize(s, tam) > w * MM) tam -= 0.2;
		this.texto(encurtar(s, fonte, tam, w * MM), x, y, tam, {
			negrito: o.negrito,
			alinhar: o.alinhar,
			w,
			cor: o.cor,
		});
	}

	par(
		x: number,
		y: number,
		w: number,
		rotulo: string,
		valor: string | undefined,
		o: { negrito?: boolean; tamRotulo?: number; tamValor?: number } = {},
	): void {
		this.ajustado(rotulo, x, y + 2.4, w, o.tamRotulo ?? 6.2, { negrito: true, minimo: 4.8 });
		this.ajustado(valor && valor.length > 0 ? valor : "-", x, y + 5.2, w, o.tamValor ?? 6.8, {
			negrito: o.negrito,
			minimo: 5.2,
		});
	}

	quebrar(t: string, w: number, tamanho: number, negrito = false): string[] {
		return quebrar(t, negrito ? this.forte : this.comum, tamanho, w * MM);
	}

	bloco(linhas: string[], x: number, y: number, tamanho: number, entrelinha: number): void {
		linhas.forEach((l, i) => this.texto(l, x, y + i * entrelinha, tamanho));
	}

	imagem(imagem: PDFImage, x: number, y: number, w: number, h: number): void {
		const escala = Math.min((w * MM) / imagem.width, (h * MM) / imagem.height);
		const lw = imagem.width * escala;
		const lh = imagem.height * escala;
		this.page.drawImage(imagem, {
			x: x * MM + (w * MM - lw) / 2,
			y: this.y(y + h) + (h * MM - lh) / 2,
			width: lw,
			height: lh,
		});
	}

	qr(conteudo: string, x: number, y: number, ladoMm: number): void {
		const m = matrizQr(conteudo);
		const modulo = (ladoMm * MM) / m.modulos;
		desenharQr(this.page, m, x * MM, this.y(y), modulo);
	}

	marca(t: string, tamanho: number, cor: [number, number, number], opacidade: number): void {
		const largura = this.forte.widthOfTextAtSize(t, tamanho);
		const seno = Math.SQRT1_2;
		this.page.drawText(t, {
			x: (LARGURA_FOLHA * MM) / 2 - (largura / 2) * seno + tamanho * 0.25 * seno,
			y: (ALTURA_FOLHA * MM) / 2 - (largura / 2) * seno - tamanho * 0.25 * seno,
			size: tamanho,
			font: this.forte,
			color: rgb(...cor),
			opacity: opacidade,
			rotate: degrees(45),
		});
	}
}

function formatarCTribNac(codigo: string | undefined): string {
	if (!codigo) return "-";
	if (/^\d{6}$/.test(codigo)) return `${codigo.slice(0, 2)}.${codigo.slice(2, 4)}.${codigo.slice(4, 6)}`;
	return codigo;
}

function formatarIbge(codigo: string | undefined): string {
	if (!codigo) return "-";
	if (/^\d{7}$/.test(codigo)) return `${codigo.slice(0, 2)}.${codigo.slice(2)}`;
	return codigo;
}

function formatarCep(valor: string | undefined): string {
	if (!valor) return "-";
	if (/^\d{8}$/.test(valor)) return `${valor.slice(0, 2)}.${valor.slice(2, 5)}-${valor.slice(5)}`;
	return valor;
}

function formatarLogradouro(ender: No | undefined): string {
	if (!ender) return "-";
	const textoEnd = [texto(ender, "xLgr"), texto(ender, "nro"), texto(ender, "xCpl"), texto(ender, "xBairro")]
		.filter(Boolean)
		.join(", ");
	return textoEnd || "-";
}

function moeda(v: string | number | undefined): string {
	if (v === undefined || v === "") return "-";
	const n = typeof v === "number" ? v : Number(v);
	return Number.isFinite(n) ? `R$ ${dinheiro(n)}` : "-";
}

function percentual(v: string | number | undefined): string {
	if (v === undefined || v === "") return "-";
	const n = typeof v === "number" ? v : Number(v);
	return Number.isFinite(n) ? `${decimal(String(n))}%` : "-";
}

export async function gerarDanfsePdf(xml: string, opcoes: OpcoesDanfse = {}): Promise<Uint8Array> {
	const raiz = raizDoXml(xml);
	const infNfse = primeiro(raiz, "infNFSe");
	if (!raiz || !infNfse) throw new DanfseError("O XML não é uma NFS-e autorizada.");

	const chave = (atributo(infNfse, "Id") ?? "").replace(/^NFS/i, "");
	const dps = filho(infNfse, "DPS");
	const infDps = filho(dps, "infDPS");
	const emit = filho(infNfse, "emit");
	const enderEmit = filho(emit, "enderNac");
	const valoresNfse = filho(infNfse, "valores");
	const prest = filho(infDps, "prest");
	const regTrib = filho(prest, "regTrib");
	const toma = filho(infDps, "toma");
	const enderToma = filho(toma, "end");
	const endNacToma = filho(enderToma, "endNac");
	const interm = filho(infDps, "interm");
	const serv = filho(infDps, "serv");
	const locPrest = filho(serv, "locPrest");
	const cServ = filho(serv, "cServ");
	const infoCompl = filho(serv, "infoCompl");
	const valoresDps = filho(infDps, "valores");
	const vServPrest = filho(valoresDps, "vServPrest");
	const vDescCondIncond = filho(valoresDps, "vDescCondIncond");
	const trib = filho(valoresDps, "trib");
	const tribMun = filho(trib, "tribMun");
	const tribFed = filho(trib, "tribFed");
	const pisCofins = filho(tribFed, "piscofins");
	const totTrib = filho(trib, "totTrib");

	const ambGer = texto(infNfse, "ambGer");
	const tpAmb = texto(infDps, "tpAmb");
	const homologacao = tpAmb === "2" || ambGer === "2";
	const urlConsulta = chave
		? homologacao
			? `https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${chave}`
			: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${chave}`
		: "";

	const pdf = await PDFDocument.create();
	const comum = await pdf.embedFont(StandardFonts.Helvetica);
	const forte = await pdf.embedFont(StandardFonts.HelveticaBold);
	const logoImg = opcoes.logotipo
		? opcoes.logotipo.tipo === "image/png"
			? await pdf.embedPng(opcoes.logotipo.bytes)
			: await pdf.embedJpg(opcoes.logotipo.bytes)
		: undefined;

	const page = pdf.addPage([LARGURA_FOLHA * MM, ALTURA_FOLHA * MM]);
	const f = new Folha(page, comum, forte);
	let y = TOPO;

	// ---------- 1. Cabeçalho ----------
	const hCab = 14;
	if (logoImg) {
		f.imagem(logoImg, X0 + 2, y + 1.5, 46, hCab - 3);
	} else {
		f.texto("NFSe", X0 + 2, y + 9.2, 20, { negrito: true, cor: VERDE_NFSE });
		f.texto("Nota Fiscal de", X0 + 24, y + 6, 6.2, { cor: CINZA_NFSE });
		f.texto("Serviço eletrônica", X0 + 24, y + 8.8, 6.2, { cor: CINZA_NFSE });
	}

	f.ajustado("DANFSe v2.0", X0 + 52, y + 4.3, 96, 9.5, { negrito: true, alinhar: "centro" });
	f.ajustado("Documento Auxiliar da NFS-e", X0 + 52, y + 8.2, 96, 8, { negrito: true, alinhar: "centro" });
	if (opcoes.cancelada) {
		f.ajustado("NFS-e CANCELADA", X0 + 52, y + 12.1, 96, 8, { negrito: true, alinhar: "centro", cor: VERMELHO_AVISO });
	} else if (homologacao) {
		f.ajustado("NFS-e SEM VALIDADE JURÍDICA", X0 + 52, y + 12.1, 96, 8, { negrito: true, alinhar: "centro", cor: VERMELHO_AVISO });
	}

	const ufEmit = texto(enderEmit, "UF");
	const munEmit = texto(infNfse, "xLocEmi");
	f.ajustado(`Município: ${munEmit ?? "-"}${ufEmit ? ` - ${ufEmit}` : ""}`, COL[3], y + 4.5, 47, 7.2);
	f.ajustado(`Ambiente Gerador: ${ambGer ?? (homologacao ? "2" : "1")}`, COL[3], y + 8.2, 47, 6);
	f.ajustado(`Tipo de Ambiente: ${tpAmb ?? (homologacao ? "2" : "1")}`, COL[3], y + 11.4, 47, 6);
	y += hCab;
	f.linha(y);

	// ---------- 2. Chave, Identificação e QR Code ----------
	const yIdent = y;
	f.par(COL[0], y, 146, "CHAVE DE ACESSO DA NFS-e", chave || "-", { tamValor: 7 });
	y += 6.5;

	const sitNfse = opcoes.cancelada
		? "NFS-e Cancelada"
		: texto(regTrib, "opSimpNac") === "2"
			? "NFS-e MEI"
			: "NFS-e Autorizada";
	const emitenteDps = EMITENTE_DPS[texto(infDps, "tpEmit") ?? "1"] ?? "Prestador";
	const finalidade = FINALIDADE_NFSE[texto(infDps, "finNFSe") ?? "0"] ?? "NFS-e regular";

	f.par(COL[0], y, 48, "NÚMERO DA NFS-e", texto(infNfse, "nNFSe") ?? "-");
	f.par(COL[1], y, 48, "COMPETÊNCIA DA NFS-e", data(texto(infDps, "dCompet")) || "-");
	f.par(COL[2], y, 48, "DATA E HORA DA EMISSÃO DA NFS-e", dataHora(texto(infNfse, "dhProc")) || dataHora(texto(infDps, "dhEmi")) || "-");
	y += 7.5;

	f.par(COL[0], y, 48, "NÚMERO DA DPS", texto(infDps, "nDPS") ?? "-");
	f.par(COL[1], y, 48, "SÉRIE DA DPS", texto(infDps, "serie") ?? "-");
	f.par(COL[2], y, 48, "DATA E HORA DA EMISSÃO DA DPS", dataHora(texto(infDps, "dhEmi")) || "-");
	y += 7.5;

	f.par(COL[0], y, 48, "EMITENTE DA NFS-e", emitenteDps);
	f.par(COL[1], y, 48, "SITUAÇÃO DA NFS-e", sitNfse);
	f.par(COL[2], y, 48, "FINALIDADE", finalidade);
	y += 8.5;

	if (urlConsulta) {
		f.qr(urlConsulta, COL[3] + 13, yIdent + 1.5, 18.5);
	}
	const linhasQr = f.quebrar(
		"A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e",
		47,
		5.6,
	);
	f.bloco(linhasQr, COL[3], yIdent + 22, 5.6, 2.3);
	f.linha(y);

	// ---------- 3. Prestador / Fornecedor ----------
	f.texto("PRESTADOR / FORNECEDOR", COL[0], y + 3.2, 6.8, { negrito: true });
	const docPrest = documento(texto(emit, "CNPJ") ?? texto(emit, "CPF") ?? texto(prest, "CNPJ") ?? texto(prest, "CPF"));
	const imPrest = texto(emit, "IM") ?? texto(prest, "IM");
	const fonePrest = telefone(texto(emit, "fone") ?? texto(prest, "fone"));
	f.par(COL[1], y, 48, "CNPJ / CPF / NIF", docPrest || "-");
	f.par(COL[2], y, 48, "Indicador Municipal (Inscrição)", imPrest ?? "-");
	f.par(COL[3], y, 47, "Telefone", fonePrest || "-");
	y += 7;

	const cMunEmit = texto(enderEmit, "cMun");
	const cepEmit = texto(enderEmit, "CEP");
	const ibgeCepPrest = [cMunEmit ? formatarIbge(cMunEmit) : "-", cepEmit ? formatarCep(cepEmit) : "-"].join(" / ");
	f.par(COL[0], y, 98, "Nome / Nome Empresarial", texto(emit, "xNome") ?? "-");
	f.par(COL[2], y, 48, "Município / Sigla UF", munEmit || ufEmit ? `${munEmit ?? "-"} / ${ufEmit ?? "-"}` : "-");
	f.par(COL[3], y, 47, "Código IBGE / CEP", ibgeCepPrest);
	y += 7;

	f.par(COL[0], y, 98, "Endereço", formatarLogradouro(enderEmit));
	f.par(COL[2], y, 97, "E-mail", texto(emit, "email") ?? texto(prest, "email") ?? "-");
	y += 7;

	const opSimp = texto(regTrib, "opSimpNac");
	const apSimp = texto(regTrib, "regApTribSN");
	f.par(COL[0], y, 48, "Simples Nacional na Data de Competência", opSimp ? (SIMPLES_COMPETENCIA[opSimp] ?? opSimp) : "-");
	f.par(COL[1], y, 147, "Regime de Apuração Tributária pelo SN", apSimp ? (APURACAO_SN[apSimp] ?? apSimp) : "-");
	y += 7.5;
	f.linha(y);

	// ---------- 4. Tomador / Adquirente ----------
	f.texto("TOMADOR / ADQUIRENTE", COL[0], y + 3.2, 6.8, { negrito: true });
	const docToma = toma ? documento(texto(toma, "CNPJ") ?? texto(toma, "CPF")) : "-";
	f.par(COL[1], y, 48, "CNPJ / CPF / NIF", docToma || "-");
	f.par(COL[2], y, 48, "Indicador Municipal (Inscrição)", texto(toma, "IM") ?? "-");
	f.par(COL[3], y, 47, "Telefone", telefone(texto(toma, "fone")) || "-");
	y += 7;

	const cMunToma = texto(endNacToma, "cMun");
	const cepToma = texto(endNacToma, "CEP") ?? texto(enderToma, "CEP");
	const ibgeCepToma = cMunToma || cepToma ? `${cMunToma ? formatarIbge(cMunToma) : "-"} / ${cepToma ? formatarCep(cepToma) : "-"}` : "-";
	const munToma = texto(enderToma, "xMun");
	const ufToma = texto(enderToma, "UF");
	f.par(COL[0], y, 98, "Nome / Nome Empresarial", texto(toma, "xNome") ?? "Tomador não identificado");
	f.par(COL[2], y, 48, "Município / Sigla UF", munToma || ufToma ? `${munToma ?? "-"} / ${ufToma ?? "-"}` : "-");
	f.par(COL[3], y, 47, "Código IBGE / CEP", ibgeCepToma);
	y += 7;

	f.par(COL[0], y, 98, "Endereço", formatarLogradouro(enderToma));
	f.par(COL[2], y, 97, "E-mail", texto(toma, "email") ?? "-");
	y += 7.5;
	f.linha(y);

	// ---------- 5. Faixas de Destinatário e Intermediário ----------
	const indDest = texto(infDps, "indDest");
	const msgDest = indDest === "1"
		? "DESTINATÁRIO DIFERENTE DO TOMADOR/ADQUIRENTE DA OPERAÇÃO"
		: "O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO";
	f.ajustado(msgDest, X0 + 2, y + 2.8, LARGURA - 4, 6.4, { alinhar: "centro" });
	y += 4;
	f.linha(y);

	const msgInterm = interm
		? `INTERMEDIÁRIO: ${texto(interm, "xNome") ?? documento(texto(interm, "CNPJ") ?? texto(interm, "CPF"))}`
		: "INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e";
	f.ajustado(msgInterm, X0 + 2, y + 2.8, LARGURA - 4, 6.4, { alinhar: "centro" });
	y += 4;
	f.linha(y);

	// ---------- 6. Serviço Prestado ----------
	f.texto("SERVIÇO PRESTADO", COL[0], y + 3.2, 6.8, { negrito: true });
	const cTribNac = formatarCTribNac(texto(cServ, "cTribNac"));
	const cTribMun = texto(cServ, "cTribMun") ?? "-";
	const locPrestTexto = [texto(infNfse, "xLocPrestacao") ?? texto(locPrest, "cLocPrestacao") ?? "-", ufEmit ?? "-", "-"].join(" / ");
	f.par(COL[1], y, 48, "Código de Tributação Nacional/Municipal", `${cTribNac} / ${cTribMun}`);
	f.par(COL[2], y, 48, "Código da NBS", texto(cServ, "cNBS") ?? "-");
	f.par(COL[3], y, 47, "Local da Prestação / Sigla UF / País", locPrestTexto);
	y += 7;

	const xTribNac = texto(infNfse, "xTribNac");
	if (xTribNac) {
		const linhasTrib = f.quebrar(xTribNac, LARGURA - 3, 6.6);
		f.bloco(linhasTrib, COL[0], y + 2.2, 6.6, 2.8);
		y += linhasTrib.length * 2.8 + 1.5;
	}

	f.texto("Descrição do Serviço", COL[0], y + 2.4, 6.2, { negrito: true });
	const linhasDesc = f.quebrar(texto(cServ, "xDescServ") ?? "-", LARGURA - 3, 6.6).slice(0, 6);
	f.bloco(linhasDesc, COL[0], y + 5.2, 6.6, 2.8);
	y += 4 + Math.max(1, linhasDesc.length) * 2.8 + 1.5;
	f.linha(y);

	// ---------- 7. Tributação Municipal (ISSQN) ----------
	f.texto("TRIBUTAÇÃO MUNICIPAL (ISSQN)", COL[0], y + 3.2, 6.8, { negrito: true });
	const tribIssqn = TRIBUTACAO_ISSQN[texto(tribMun, "tribISSQN") ?? ""] ?? "-";
	const locIncid = [texto(infNfse, "xLocIncid") ?? texto(infNfse, "cLocIncid") ?? "-", ufEmit ?? "-", "-"].join(" / ");
	f.par(COL[1], y, 48, "Tipo de Tributação do ISSQN", tribIssqn);
	f.par(COL[2], y, 97, "Município / Sigla UF / País de Incidência do ISSQN", locIncid);
	y += 7;

	const aliqIss = texto(valoresNfse, "pAliqAplic") ?? texto(tribMun, "pAliq");
	const retIssqn = RETENCAO_ISSQN[texto(tribMun, "tpRetISSQN") ?? ""] ?? "-";
	f.par(COL[0], y, 48, "BC ISSQN", moeda(texto(valoresNfse, "vBC")));
	f.par(COL[1], y, 48, "Alíquota Aplicada", percentual(aliqIss));
	f.par(COL[2], y, 48, "Retenção do ISSQN", retIssqn);
	f.par(COL[3], y, 47, "ISSQN Apurado", moeda(texto(valoresNfse, "vISSQN")));
	y += 7.5;
	f.linha(y);

	// ---------- 8. Tributação Federal (Exceto CBS) ----------
	f.texto("TRIBUTAÇÃO FEDERAL (EXCETO CBS)", COL[0], y + 3.2, 6.8, { negrito: true });
	const vRetIrrf = texto(tribFed, "vRetIRRF");
	const vRetCp = texto(tribFed, "vRetCP");
	const vRetCsll = texto(tribFed, "vRetCSLL");
	f.par(COL[1], y, 48, "IRRF", moeda(vRetIrrf));
	f.par(COL[2], y, 48, "Contribuição Previdenciária - Retida", moeda(vRetCp));
	f.par(COL[3], y, 47, "Contribuições Sociais - Retidas", moeda(vRetCsll));
	y += 7;

	f.par(COL[0], y, 48, "PIS - Débito Apuração Própria", moeda(texto(pisCofins, "vPis")));
	f.par(COL[1], y, 48, "COFINS - Débito Apuração Própria", moeda(texto(pisCofins, "vCofins")));
	f.par(COL[2], y, 97, "Descrição Contrib. Sociais - Retidas", texto(pisCofins, "CST") ? `CST ${texto(pisCofins, "CST")}` : "-");
	y += 7.5;
	f.linha(y);

	// ---------- 9. Tributação IBS/CBS ----------
	f.texto("TRIBUTAÇÃO IBS/CBS", COL[0], y + 3.2, 6.8, { negrito: true });
	f.par(COL[1], y, 48, "CST / cClassTrib", "- / -");
	f.par(COL[2], y, 97, "Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF", "- / - / - / -");
	y += 6.8;

	f.par(COL[0], y, 48, "Exclusões e Reduções da Base de Cálculo", "R$ 0,00");
	f.par(COL[1], y, 48, "Base de Cálculo Após Exclusões e Reduções", "-");
	f.par(COL[2], y, 48, "Red. Alíquota IBS / Red. Alíquota CBS", "- / - / -");
	f.par(COL[3], y, 47, "Alíquota - IBS UF / IBS Mun", "- / -");
	y += 6.8;

	f.par(COL[0], y, 48, "Alíq. Efetiva Municipal - IBS", "-");
	f.par(COL[1], y, 48, "Valor Apurado Municipal - IBS", "-");
	f.par(COL[2], y, 48, "Alíq. Efetiva Estadual - IBS", "-");
	f.par(COL[3], y, 47, "Valor Apurado Estadual - IBS", "-");
	y += 6.8;

	f.par(COL[0], y, 48, "Valor Total Apurado - IBS", "-");
	f.par(COL[1], y, 48, "Alíquota - CBS", "-");
	f.par(COL[2], y, 48, "Alíquota Efetiva - CBS", "-");
	f.par(COL[3], y, 47, "Valor Total Apurado - CBS", "-");
	y += 7.5;
	f.linha(y);

	// ---------- 10. Valor Total da NFS-e ----------
	const vServ = numero(texto(vServPrest, "vServ"));
	const vLiq = texto(valoresNfse, "vLiq") !== undefined ? numero(texto(valoresNfse, "vLiq")) : vServ;
	const vTotRet = texto(valoresNfse, "vTotalRet")
		? numero(texto(valoresNfse, "vTotalRet"))
		: numero(vRetCp) + numero(vRetIrrf) + numero(vRetCsll);

	f.texto("VALOR TOTAL DA NFS-e", COL[0], y + 3.2, 6.8, { negrito: true });
	f.par(COL[1], y, 48, "VALOR DA OPERAÇÃO / SERVIÇO", moeda(vServ));
	f.par(COL[2], y, 48, "Desconto Incondicionado", moeda(texto(vDescCondIncond, "vDescIncond")));
	f.par(COL[3], y, 47, "Desconto Condicionado", moeda(texto(vDescCondIncond, "vDescCond")));
	y += 7;

	f.par(COL[0], y, 48, "Total das Retenções (ISSQN / Federais)", vTotRet > 0 ? moeda(vTotRet) : "-");
	f.par(COL[1], y, 48, "VALOR LÍQUIDO DA NFS-e", moeda(vLiq), { negrito: true });
	f.par(COL[2], y, 48, "Total do IBS/CBS", "R$ 0,00");
	f.par(COL[3], y, 47, "VALOR LÍQUIDO DA NFS-e + IBS/CBS", `R$ ${dinheiro(vLiq)}`, { negrito: true });
	y += 7.5;
	f.linha(y);

	// ---------- 11. Informações Complementares ----------
	f.texto("INFORMAÇÕES COMPLEMENTARES", COL[0], y + 3.2, 6.8, { negrito: true });
	let yInfo = y + 6.5;

	let tribLei = "Totais aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: -; Estaduais: -; Municipais: -;";
	if (texto(totTrib, "pTotTribSN") !== undefined) {
		tribLei = `Totais aproximados dos Tributos cfe. Lei nº 12.741/2012 (Simples Nacional): ${decimal(texto(totTrib, "pTotTribSN"))}%.`;
	} else if (filho(totTrib, "vTotTrib")) {
		const vt = filho(totTrib, "vTotTrib");
		tribLei = `Totais aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: ${moeda(texto(vt, "vTotTribFed"))}; Estaduais: ${moeda(texto(vt, "vTotTribEst"))}; Municipais: ${moeda(texto(vt, "vTotTribMun"))};`;
	} else if (filho(totTrib, "pTotTrib")) {
		const pt = filho(totTrib, "pTotTrib");
		tribLei = `Totais aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: ${percentual(texto(pt, "pTotTribFed"))}; Estaduais: ${percentual(texto(pt, "pTotTribEst"))}; Municipais: ${percentual(texto(pt, "pTotTribMun"))};`;
	}

	const infComp = texto(infoCompl, "xInfComp");
	const textoComplementar = infComp ? `${tribLei}\n${infComp}` : tribLei;
	const maxLinhasInfo = Math.max(1, Math.floor((FIM_QUADRO - yInfo - 2) / 3));
	const linhasInfo = f.quebrar(textoComplementar, LARGURA - 3, 6.5).slice(0, maxLinhasInfo);
	f.bloco(linhasInfo, COL[0], yInfo, 6.5, 3);

	// Moldura externa única do documento (topo 5 até 280 mm).
	f.caixa(X0, TOPO, LARGURA, FIM_QUADRO - TOPO, 0.7);

	// ---------- 12. Canhoto inferior ----------
	const yCanhoto = 282.5;
	const hCanhoto = 9.5;
	f.caixa(X0, yCanhoto, 50, hCanhoto, 0.7);
	f.texto("DATA CIENTIFICAÇÃO:", X0 + 1.5, yCanhoto + 2.8, 6, { negrito: true });

	f.caixa(X0 + 50, yCanhoto, 50, hCanhoto, 0.7);
	f.texto("IDENTIFICAÇÃO E ASSINATURA", X0 + 51.5, yCanhoto + 2.8, 6, { negrito: true });

	f.caixa(X0 + 100, yCanhoto, 100, hCanhoto, 0.7);
	f.par(X0 + 101.5, yCanhoto + 0.3, 97, "Nº NFS-e / CHAVE NFS-e", `${texto(infNfse, "nNFSe") ?? "-"} / ${chave || "-"}`, {
		tamRotulo: 6,
		tamValor: 6.6,
	});

	if (opcoes.cancelada) {
		f.marca("CANCELADA", 85, [0.8, 0, 0], 0.28);
	}

	return pdf.save();
}
