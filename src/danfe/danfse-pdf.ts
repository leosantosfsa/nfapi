// DANFSe (Documento Auxiliar da NFS-e Nacional) em PDF, A4 retrato, montado
// a partir do XML arquivado (<NFSe>).
//
// O PDF é gerado sob demanda a cada pedido: traz cabeçalho com logotipo e QR Code
// de consulta pública, dados da NFS-e/DPS, prestador, tomador, serviço prestado,
// tributação (ISSQN e retenções federais), valores e marca d'água de homologação
// ou cancelamento.

import { type PDFFont, type PDFImage, type PDFPage, PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { PRETO, desenharQr, encurtar, imprimivel, matrizQr, quebrar } from "./desenho";
import {
	type Logotipo, type No, atributo, cep, chaveEmBlocos, data, dataHora, decimal, dinheiro, documento, filho, numero, primeiro, raizDoXml,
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
const X0 = 8;
const LARGURA = 194;
const RODAPE_Y = 285;
const CAMPO = 8;
const TITULO = 4;
const MIUDO = 7.5;
const ENTRELINHA = 3.2;

type Alinhar = "esquerda" | "centro" | "direita";

const SIMPLES_NACIONAL: Record<string, string> = {
	"1": "Não optante",
	"2": "MEI (SIMEI)",
	"3": "ME / EPP",
};

const TRIBUTACAO_ISSQN: Record<string, string> = {
	"1": "Operação tributável",
	"2": "Imunidade",
	"3": "Exportação de serviço",
	"4": "Não incidência",
};

const RETENCAO_ISSQN: Record<string, string> = {
	"1": "Não retido",
	"2": "Retido pelo tomador",
	"3": "Retido pelo intermediário",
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

	caixa(x: number, y: number, w: number, h: number): void {
		this.page.drawRectangle({ x: x * MM, y: this.y(y + h), width: w * MM, height: h * MM, borderColor: PRETO, borderWidth: 0.5 });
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
		while (tam > (o.minimo ?? tamanho * 0.7) && fonte.widthOfTextAtSize(s, tam) > w * MM) tam -= 0.25;
		this.texto(encurtar(s, fonte, tam, w * MM), x, y, tam, { negrito: o.negrito, alinhar: o.alinhar, w });
	}

	campo(x: number, y: number, w: number, h: number, rotulo: string, valor: string | undefined, o: { negrito?: boolean; alinhar?: Alinhar; tamanho?: number } = {}): void {
		this.caixa(x, y, w, h);
		this.ajustado(rotulo, x + 1.2, y + 2.5, w - 2.4, 5.5, { minimo: 4 });
		if (valor) this.ajustado(valor, x + 1.2, y + h - 1.6, w - 2.4, o.tamanho ?? 8, { negrito: o.negrito, alinhar: o.alinhar, minimo: 5.5 });
	}

	fileira(y: number, campos: Array<[rotulo: string, valor: string | undefined, w: number, opts?: { negrito?: boolean; alinhar?: Alinhar; tamanho?: number }]>): number {
		let x = X0;
		for (const [rotulo, valor, w, opts] of campos) {
			this.campo(x, y, w, CAMPO, rotulo, valor, opts);
			x += w;
		}
		return y + CAMPO;
	}

	titulo(y: number, t: string): number {
		this.texto(t, X0, y + 3, 6.5, { negrito: true });
		return y + TITULO;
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

function formatarEnderecoNfse(ender: No | undefined, fallbackMunicipio?: string): string {
	if (!ender) return fallbackMunicipio ?? "";
	const logradouro = [texto(ender, "xLgr"), texto(ender, "nro"), texto(ender, "xCpl"), texto(ender, "xBairro")]
		.filter(Boolean)
		.join(", ");
	const endNac = filho(ender, "endNac");
	const uf = texto(ender, "UF");
	const cepTexto = cep(texto(ender, "CEP") ?? texto(endNac, "CEP"));
	const mun = texto(ender, "xMun") ?? fallbackMunicipio;
	const local = [mun && uf ? `${mun} - ${uf}` : (mun ?? uf), cepTexto ? `CEP ${cepTexto}` : undefined].filter(Boolean).join(" · ");
	return [logradouro, local].filter(Boolean).join(" — ");
}

const moedaOpcional = (v: string | undefined) => (v !== undefined ? `R$ ${dinheiro(numero(v))}` : "—");
const moedaValor = (v: number) => `R$ ${dinheiro(v)}`;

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

	const homologacao = texto(infDps, "tpAmb") === "2" || texto(infNfse, "ambGer") === "2";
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

	const folhas: Folha[] = [];
	const novaFolha = (): Folha => {
		const f = new Folha(pdf.addPage([LARGURA_FOLHA * MM, ALTURA_FOLHA * MM]), comum, forte);
		folhas.push(f);
		return f;
	};

	let f = novaFolha();
	let y = 8;

	// ---------- Cabeçalho ----------
	const altCab = 26;
	const largQr = chave ? 26 : 0;
	const largCabTexto = LARGURA - largQr;
	f.caixa(X0, y, largCabTexto, altCab);
	if (logoImg) f.imagem(logoImg, X0 + 2, y + 2, 22, altCab - 4);
	const xTit = logoImg ? X0 + 26 : X0 + 3;
	const wTit = largCabTexto - (logoImg ? 28 : 6);
	f.ajustado("DANFSe v1.0", xTit, y + 6.5, wTit, 11, { negrito: true });
	f.ajustado("Documento Auxiliar da NFS-e (Padrão Nacional)", xTit, y + 11.5, wTit, 8.5, { negrito: true });
	const localEmissor = [texto(infNfse, "xLocEmi"), texto(enderEmit, "UF")].filter(Boolean).join(" - ");
	if (localEmissor) f.ajustado(`Município Emissor: ${localEmissor}`, xTit, y + 16.5, wTit, 7.5);
	f.ajustado(homologacao ? "AMBIENTE DE HOMOLOGAÇÃO — SEM VALOR FISCAL" : "AMBIENTE DE PRODUÇÃO", xTit, y + 21.5, wTit, 7, { negrito: true });

	if (chave) {
		f.caixa(X0 + largCabTexto, y, largQr, altCab);
		f.qr(urlConsulta, X0 + largCabTexto + 2, y + 2, 22);
	}
	y += altCab;

	// ---------- Identificação ----------
	y = f.fileira(y, [
		["NÚMERO DA NFS-e", texto(infNfse, "nNFSe") ?? "—", 32, { negrito: true, alinhar: "centro", tamanho: 9.5 }],
		["COMPETÊNCIA", data(texto(infDps, "dCompet")) || "—", 30, { alinhar: "centro" }],
		["DATA/HORA EMISSÃO", dataHora(texto(infDps, "dhEmi")) || "—", 42, { alinhar: "centro" }],
		["PROCESSAMENTO SEFIN", dataHora(texto(infNfse, "dhProc")) || "—", 42, { alinhar: "centro" }],
		["SÉRIE / Nº DPS", [texto(infDps, "serie"), texto(infDps, "nDPS")].filter(Boolean).join(" / ") || "—", 48, { alinhar: "centro" }],
	]);
	y = f.fileira(y, [
		["CHAVE DE ACESSO DA NFS-e", chave ? chaveEmBlocos(chave) : "—", 154, { negrito: true, tamanho: 7.5 }],
		["Nº DF-e NACIONAL", texto(infNfse, "nDFSe") ?? "—", 40, { alinhar: "centro" }],
	]);
	y += 2;

	// ---------- Prestador ----------
	y = f.titulo(y, "PRESTADOR DO SERVIÇO");
	const docPrest = documento(texto(emit, "CNPJ") ?? texto(emit, "CPF") ?? texto(prest, "CNPJ") ?? texto(prest, "CPF"));
	const imPrest = texto(emit, "IM") ?? texto(prest, "IM");
	const fonePrest = telefone(texto(emit, "fone") ?? texto(prest, "fone"));
	const emailPrest = texto(emit, "email") ?? texto(prest, "email");
	const simpNac = SIMPLES_NACIONAL[texto(regTrib, "opSimpNac") ?? ""] ?? texto(regTrib, "opSimpNac");
	y = f.fileira(y, [
		["NOME / RAZÃO SOCIAL", texto(emit, "xNome") ?? "—", 114, { negrito: true }],
		["CNPJ / CPF", docPrest || "—", 44],
		["INSCRIÇÃO MUNICIPAL", imPrest ?? "—", 36],
	]);
	y = f.fileira(y, [
		["ENDEREÇO", formatarEnderecoNfse(enderEmit, texto(infNfse, "xLocEmi")) || "—", 122],
		["TELEFONE", fonePrest || "—", 32],
		["SIMPLES NACIONAL", simpNac ?? "—", 40],
	]);
	if (emailPrest) {
		y = f.fileira(y, [["E-MAIL DO PRESTADOR", emailPrest, LARGURA]]);
	}
	y += 2;

	// ---------- Tomador ----------
	y = f.titulo(y, "TOMADOR DO SERVIÇO");
	if (toma) {
		const docToma = documento(texto(toma, "CNPJ") ?? texto(toma, "CPF"));
		const endToma = formatarEnderecoNfse(filho(toma, "end"));
		y = f.fileira(y, [
			["NOME / RAZÃO SOCIAL", texto(toma, "xNome") ?? "—", 114, { negrito: true }],
			["CNPJ / CPF", docToma || "—", 44],
			["INSCRIÇÃO MUNICIPAL", texto(toma, "IM") ?? "—", 36],
		]);
		y = f.fileira(y, [
			["ENDEREÇO", endToma || "—", 122],
			["TELEFONE", telefone(texto(toma, "fone")) || "—", 32],
			["E-MAIL", texto(toma, "email") ?? "—", 40],
		]);
	} else {
		y = f.fileira(y, [["TOMADOR", "Tomador não identificado na DPS", LARGURA]]);
	}
	y += 2;

	// ---------- Serviço Prestado ----------
	y = f.titulo(y, "SERVIÇO PRESTADO");
	const codTrib = [texto(cServ, "cTribNac"), texto(infNfse, "xTribNac")].filter(Boolean).join(" — ");
	y = f.fileira(y, [
		["LOCAL DA PRESTAÇÃO", texto(infNfse, "xLocPrestacao") ?? texto(locPrest, "cLocPrestacao") ?? "—", 64],
		["LOCAL DA INCIDÊNCIA", texto(infNfse, "xLocIncid") ?? texto(infNfse, "cLocIncid") ?? "—", 64],
		["CÓD. MUN. / NBS", [texto(cServ, "cTribMun"), texto(cServ, "cNBS")].filter(Boolean).join(" / ") || "—", 66],
	]);
	const linhasTrib = f.quebrar(codTrib || "—", LARGURA - 3, MIUDO);
	const altTrib = Math.max(CAMPO, linhasTrib.length * ENTRELINHA + 5);
	f.caixa(X0, y, LARGURA, altTrib);
	f.ajustado("CÓDIGO DE TRIBUTAÇÃO NACIONAL (LC 116)", X0 + 1.2, y + 2.5, LARGURA - 2.4, 5.5);
	f.bloco(linhasTrib, X0 + 1.2, y + 5.5, MIUDO, ENTRELINHA);
	y += altTrib;

	const descServ = texto(cServ, "xDescServ") ?? "—";
	const linhasDesc = f.quebrar(descServ, LARGURA - 3, MIUDO);
	let idxDesc = 0;
	let primeiroBlocoDesc = true;
	while (idxDesc < linhasDesc.length) {
		const disponivel = RODAPE_Y - 40 - y;
		if (disponivel < 14) {
			f = novaFolha();
			y = 10;
		}
		const maxLinhas = Math.max(1, Math.floor((RODAPE_Y - (primeiroBlocoDesc ? 42 : 12) - y - 6) / ENTRELINHA));
		const fatia = linhasDesc.slice(idxDesc, idxDesc + maxLinhas);
		const altBox = Math.max(16, fatia.length * ENTRELINHA + 6.5);
		f.caixa(X0, y, LARGURA, altBox);
		f.ajustado(primeiroBlocoDesc ? "DESCRIÇÃO DO SERVIÇO" : "DESCRIÇÃO DO SERVIÇO (CONTINUAÇÃO)", X0 + 1.2, y + 2.5, LARGURA - 2.4, 5.5);
		f.bloco(fatia, X0 + 1.2, y + 5.8, MIUDO, ENTRELINHA);
		y += altBox;
		idxDesc += fatia.length;
		primeiroBlocoDesc = false;
	}
	y += 2;

	if (y > RODAPE_Y - 42) {
		f = novaFolha();
		y = 10;
	}

	// ---------- Tributação e Valores ----------
	y = f.titulo(y, "TRIBUTAÇÃO E VALORES");
	const vServNum = numero(texto(vServPrest, "vServ"));
	const vLiqNum = texto(valoresNfse, "vLiq") !== undefined ? numero(texto(valoresNfse, "vLiq")) : vServNum;
	const aliq = texto(valoresNfse, "pAliqAplic") ?? texto(tribMun, "pAliq");
	const retencoes =
		numero(texto(valoresNfse, "vTotalRet")) ||
		numero(texto(tribFed, "vRetCP")) + numero(texto(tribFed, "vRetIRRF")) + numero(texto(tribFed, "vRetCSLL"));
	const tribIssqnDesc = TRIBUTACAO_ISSQN[texto(tribMun, "tribISSQN") ?? ""] ?? "—";
	const retIssqnDesc = RETENCAO_ISSQN[texto(tribMun, "tpRetISSQN") ?? ""] ?? "—";

	let totTribTexto = "Não informado";
	if (texto(totTrib, "pTotTribSN") !== undefined) {
		totTribTexto = `${decimal(texto(totTrib, "pTotTribSN"))}% (Simples Nacional)`;
	} else if (filho(totTrib, "vTotTrib")) {
		const vt = filho(totTrib, "vTotTrib");
		const somaVt = numero(texto(vt, "vTotTribFed")) + numero(texto(vt, "vTotTribEst")) + numero(texto(vt, "vTotTribMun"));
		totTribTexto = moedaValor(somaVt);
	} else if (filho(totTrib, "pTotTrib")) {
		const pt = filho(totTrib, "pTotTrib");
		const somaPt = numero(texto(pt, "pTotTribFed")) + numero(texto(pt, "pTotTribEst")) + numero(texto(pt, "pTotTribMun"));
		totTribTexto = `${dinheiro(somaPt)}%`;
	}

	y = f.fileira(y, [
		["TRIBUTAÇÃO ISSQN", tribIssqnDesc, 52],
		["RETENÇÃO ISSQN", retIssqnDesc, 48],
		["ALÍQUOTA ISSQN", aliq !== undefined ? `${decimal(aliq)}%` : "—", 30, { alinhar: "direita" }],
		["VALOR ISSQN", moedaOpcional(texto(valoresNfse, "vISSQN")), 32, { alinhar: "direita" }],
		["TOTAL APROX. TRIBUTOS", totTribTexto, 32, { alinhar: "direita" }],
	]);

	y = f.fileira(y, [
		["VALOR DO SERVIÇO", moedaValor(vServNum), 38, { alinhar: "direita" }],
		["DESC. INCOND.", moedaOpcional(texto(vDescCondIncond, "vDescIncond")), 32, { alinhar: "direita" }],
		["DESC. COND.", moedaOpcional(texto(vDescCondIncond, "vDescCond")), 30, { alinhar: "direita" }],
		["BASE DE CÁLCULO", moedaOpcional(texto(valoresNfse, "vBC")), 32, { alinhar: "direita" }],
		["RETENÇÕES", moedaValor(retencoes), 28, { alinhar: "direita" }],
		["VALOR LÍQUIDO NFS-e", moedaValor(vLiqNum), 34, { negrito: true, alinhar: "direita" }],
	]);

	if (pisCofins || texto(tribFed, "vRetCP") || texto(tribFed, "vRetIRRF") || texto(tribFed, "vRetCSLL")) {
		y = f.fileira(y, [
			["PIS/COFINS CST", texto(pisCofins, "CST") ?? "—", 32, { alinhar: "centro" }],
			["PIS", moedaOpcional(texto(pisCofins, "vPis")), 34, { alinhar: "direita" }],
			["COFINS", moedaOpcional(texto(pisCofins, "vCofins")), 34, { alinhar: "direita" }],
			["RETENÇÃO CP", moedaOpcional(texto(tribFed, "vRetCP")), 32, { alinhar: "direita" }],
			["RETENÇÃO IRRF", moedaOpcional(texto(tribFed, "vRetIRRF")), 31, { alinhar: "direita" }],
			["RETENÇÃO CSLL", moedaOpcional(texto(tribFed, "vRetCSLL")), 31, { alinhar: "direita" }],
		]);
	}

	const infComp = texto(infoCompl, "xInfComp");
	if (infComp) {
		y += 2;
		const linhasInf = f.quebrar(infComp, LARGURA - 3, MIUDO);
		const altInf = Math.max(12, linhasInf.length * ENTRELINHA + 6);
		if (y + altInf > RODAPE_Y - 8) {
			f = novaFolha();
			y = 10;
		}
		y = f.titulo(y, "INFORMAÇÕES COMPLEMENTARES");
		f.caixa(X0, y, LARGURA, altInf);
		f.bloco(linhasInf, X0 + 1.2, y + 4.2, MIUDO, ENTRELINHA);
	}

	// ---------- Rodapé e marcas d'água ----------
	const notaAutenticidade = urlConsulta
		? `Consulte a autenticidade desta NFS-e pelo QR Code ou no Portal Nacional (${urlConsulta}).`
		: "Documento auxiliar gerado a partir do XML da NFS-e Nacional.";

	for (const folha of folhas) {
		folha.ajustado(notaAutenticidade, X0, RODAPE_Y + 4, LARGURA, 6.5);
		if (opcoes.cancelada) folha.marca("CANCELADA", 85, [0.8, 0, 0], 0.3);
		else if (homologacao) folha.marca("SEM VALOR FISCAL", 58, [0.4, 0.4, 0.4], 0.25);
	}

	return pdf.save();
}
