// DACCE (Documento Auxiliar da Carta de Correção Eletrônica) em PDF, A4 retrato,
// montado sob demanda a partir do XML arquivado (<procEventoNFe> com tpEvento=110110).

import { type PDFFont, type PDFImage, type PDFPage, PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { PRETO, desenharCode128, encurtar, imprimivel, quebrar } from "./desenho";
import {
	type Logotipo, chaveEmBlocos, dataHora, documento, filho, primeiro, raizDoXml, texto,
} from "./leitura";

export class DacceError extends Error {}

export interface OpcoesDacce {
	logotipo?: Logotipo;
}

const MM = 72 / 25.4;
const LARGURA_FOLHA = 210;
const ALTURA_FOLHA = 297;
const X0 = 8;
const LARGURA = 194;
const FIM_FOLHA = 285;
const CAMPO = 9;
const ENTRELINHA = 3.6;

type Alinhar = "esquerda" | "centro" | "direita";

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

	texto(t: string, x: number, y: number, tamanho: number, o: { negrito?: boolean; alinhar?: Alinhar; w?: number } = {}): void {
		const s = imprimivel(t);
		if (!s) return;
		const fonte = o.negrito ? this.forte : this.comum;
		const largura = fonte.widthOfTextAtSize(s, tamanho) / MM;
		const dx = o.alinhar === "centro" ? ((o.w ?? 0) - largura) / 2 : o.alinhar === "direita" ? (o.w ?? 0) - largura : 0;
		this.page.drawText(s, { x: (x + dx) * MM, y: this.y(y), size: tamanho, font: fonte, color: PRETO });
	}

	ajustado(t: string, x: number, y: number, w: number, tamanho: number, o: { negrito?: boolean; alinhar?: Alinhar; minimo?: number } = {}): void {
		const fonte = o.negrito ? this.forte : this.comum;
		const s = imprimivel(t);
		let tam = tamanho;
		while (tam > (o.minimo ?? tamanho * 0.72) && fonte.widthOfTextAtSize(s, tam) > w * MM) tam -= 0.25;
		this.texto(encurtar(s, fonte, tam, w * MM), x, y, tam, { negrito: o.negrito, alinhar: o.alinhar, w });
	}

	campo(x: number, y: number, w: number, h: number, rotulo: string, valor: string | undefined, o: { negrito?: boolean; alinhar?: Alinhar; tamanho?: number } = {}): void {
		this.caixa(x, y, w, h);
		this.ajustado(rotulo, x + 1.2, y + 2.6, w - 2.4, 5.5, { negrito: true, minimo: 4.5 });
		if (valor) this.ajustado(valor, x + 1.2, y + h - 1.8, w - 2.4, o.tamanho ?? 8.5, { negrito: o.negrito, alinhar: o.alinhar, minimo: 5.5 });
	}

	fileira(y: number, campos: Array<[rotulo: string, valor: string | undefined, w: number, o?: { negrito?: boolean; alinhar?: Alinhar; tamanho?: number }]>): number {
		let x = X0;
		for (const [rotulo, valor, w, o] of campos) {
			this.campo(x, y, w, CAMPO, rotulo, valor, o);
			x += w;
		}
		return y + CAMPO;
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
		this.page.drawImage(imagem, { x: x * MM + (w * MM - lw) / 2, y: this.y(y + h) + (h * MM - lh) / 2, width: lw, height: lh });
	}

	barras(conteudo: string, x: number, y: number, w: number, h: number): void {
		desenharCode128(this.page, conteudo, x * MM, this.y(y + h), w * MM, h * MM);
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

export async function gerarDaccePdf(xml: string, opcoes: OpcoesDacce = {}): Promise<Uint8Array> {
	const raiz = raizDoXml(xml);
	const evento = primeiro(raiz, "evento") ?? raiz;
	const infEvento = filho(evento, "infEvento");
	if (!raiz || !infEvento || texto(infEvento, "tpEvento") !== "110110") {
		throw new DacceError("O XML não é de uma Carta de Correção (evento 110110).");
	}
	const detEvento = filho(infEvento, "detEvento");
	const retEvento = primeiro(raiz, "retEvento");
	const infRet = filho(retEvento, "infEvento");

	const chNFe = texto(infEvento, "chNFe") ?? "";
	const docAutor = documento(texto(infEvento, "CNPJ") ?? texto(infEvento, "CPF"));
	const seq = texto(infEvento, "nSeqEvento") ?? "1";
	const dhEvento = dataHora(texto(infEvento, "dhEvento"));
	const tpAmb = texto(infEvento, "tpAmb") ?? texto(infRet, "tpAmb");
	const homologacao = tpAmb === "2";

	const modelo = chNFe.length === 44 ? chNFe.slice(20, 22) : "55";
	const serie = chNFe.length === 44 ? String(Number(chNFe.slice(22, 25))) : "—";
	const numeroNfe = chNFe.length === 44 ? String(Number(chNFe.slice(25, 34))) : "—";

	const nProt = texto(infRet, "nProt") ?? "—";
	const dhReg = dataHora(texto(infRet, "dhRegEvento")) || dhEvento || "—";
	const cStat = texto(infRet, "cStat");
	const xMotivo = texto(infRet, "xMotivo");
	const situacao = cStat ? `${cStat} — ${xMotivo ?? ""}` : (xMotivo ?? "Registrada");

	const xCorrecao = texto(detEvento, "xCorrecao") ?? "—";
	const xCondUso =
		texto(detEvento, "xCondUso") ??
		"A Carta de Correcao e disciplinada pelo paragrafo 1o-A do art. 7o do Convenio S/N, de 15 de dezembro de 1970.";

	const pdf = await PDFDocument.create();
	const comum = await pdf.embedFont(StandardFonts.Helvetica);
	const forte = await pdf.embedFont(StandardFonts.HelveticaBold);
	const logoImg = opcoes.logotipo
		? opcoes.logotipo.tipo === "image/png"
			? await pdf.embedPng(opcoes.logotipo.bytes)
			: await pdf.embedJpg(opcoes.logotipo.bytes)
		: undefined;

	const folhas: Folha[] = [];
	const novaFolha = (): Folha => {
		const f = new Folha(pdf.addPage([LARGURA_FOLHA * MM, ALTURA_FOLHA * MM]), comum, forte);
		folhas.push(f);
		return f;
	};

	let f = novaFolha();
	let y = 10;

	// ---------- 1. Cabeçalho ----------
	const hCab = 30;
	const wEsq = 94;
	const wDir = LARGURA - wEsq;
	f.caixa(X0, y, wEsq, hCab, 0.7);
	if (logoImg) f.imagem(logoImg, X0 + 2, y + 3, 22, hCab - 6);
	const xTit = logoImg ? X0 + 26 : X0 + 3;
	const wTit = wEsq - (logoImg ? 28 : 6);
	f.ajustado("DACCE", xTit, y + 7.5, wTit, 13, { negrito: true, alinhar: "centro" });
	f.ajustado("Documento Auxiliar da Carta de Correção Eletrônica", xTit, y + 13.5, wTit, 8, { negrito: true, alinhar: "centro" });
	f.ajustado("NF-e — Evento 110110 (Carta de Correção)", xTit, y + 19, wTit, 7.5, { alinhar: "centro" });
	f.ajustado(homologacao ? "AMBIENTE DE HOMOLOGAÇÃO — SEM VALOR FISCAL" : "AMBIENTE DE PRODUÇÃO", xTit, y + 25, wTit, 7, {
		negrito: true,
		alinhar: "centro",
	});

	f.caixa(X0 + wEsq, y, wDir, hCab, 0.7);
	f.ajustado("CHAVE DE ACESSO DA NF-e VINCULADA", X0 + wEsq + 2, y + 3, wDir - 4, 5.5, { negrito: true });
	if (/^[\x20-\x7e]+$/.test(chNFe) && chNFe.length > 0) {
		f.barras(chNFe, X0 + wEsq + 4, y + 5.5, wDir - 8, 13);
	}
	f.ajustado(chNFe ? chaveEmBlocos(chNFe) : "—", X0 + wEsq + 2, y + 23.5, wDir - 4, 7.5, {
		negrito: true,
		alinhar: "centro",
	});
	y += hCab;

	// ---------- 2. Identificação da NF-e e do Evento ----------
	y = f.fileira(y, [
		["CNPJ / CPF DO EMITENTE", docAutor || "—", 52, { negrito: true }],
		["MODELO", modelo, 22, { alinhar: "centro" }],
		["SÉRIE", serie, 22, { alinhar: "centro" }],
		["NÚMERO DA NF-e", numeroNfe, 48, { negrito: true, alinhar: "centro" }],
		["SEQUÊNCIA DO EVENTO", seq.padStart(2, "0"), 50, { negrito: true, alinhar: "centro" }],
	]);

	y = f.fileira(y, [
		["DATA / HORA DO EVENTO", dhEvento || "—", 48, { alinhar: "centro" }],
		["PROTOCOLO DE REGISTRO", nProt, 56, { negrito: true, alinhar: "centro" }],
		["DATA / HORA DO REGISTRO", dhReg, 48, { alinhar: "centro" }],
		["SITUAÇÃO DO EVENTO", situacao, 42],
	]);
	y += 3;

	// ---------- 3. Texto da Correção ----------
	f.texto("TEXTO DA CORREÇÃO", X0, y + 3, 7, { negrito: true });
	y += 4.5;
	const linhasCorr = f.quebrar(xCorrecao, LARGURA - 4, 8.5);
	let idx = 0;
	let primeira = true;
	while (idx < linhasCorr.length) {
		const maxLinhas = Math.max(1, Math.floor((FIM_FOLHA - (primeira ? 46 : 16) - y - 5) / ENTRELINHA));
		const fatia = linhasCorr.slice(idx, idx + maxLinhas);
		const altBox = Math.max(24, fatia.length * ENTRELINHA + 7);
		f.caixa(X0, y, LARGURA, altBox);
		f.bloco(fatia, X0 + 2, y + 5, 8.5, ENTRELINHA);
		y += altBox;
		idx += fatia.length;
		if (idx < linhasCorr.length) {
			f = novaFolha();
			y = 12;
			f.texto("TEXTO DA CORREÇÃO (CONTINUAÇÃO)", X0, y + 3, 7, { negrito: true });
			y += 4.5;
		}
		primeira = false;
	}
	y += 4;

	// ---------- 4. Condições de Uso ----------
	const linhasCond = f.quebrar(xCondUso, LARGURA - 4, 7.2);
	const altCond = Math.max(16, linhasCond.length * 3.1 + 7);
	if (y + altCond > FIM_FOLHA - 4) {
		f = novaFolha();
		y = 12;
	}
	f.texto("CONDIÇÕES DE USO", X0, y + 3, 7, { negrito: true });
	y += 4.5;
	f.caixa(X0, y, LARGURA, altCond);
	f.bloco(linhasCond, X0 + 2, y + 4.8, 7.2, 3.1);

	for (const folha of folhas) {
		folha.ajustado("Este documento é uma representação gráfica da Carta de Correção Eletrônica (CC-e).", X0, FIM_FOLHA + 4, LARGURA, 6.5);
		if (homologacao) folha.marca("SEM VALOR FISCAL", 60, [0.4, 0.4, 0.4], 0.25);
	}

	return pdf.save();
}
