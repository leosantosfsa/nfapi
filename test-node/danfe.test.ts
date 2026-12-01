// Peças do DANFE e do DANFE NFC-e que dá para conferir sem abrir o PDF:
// o código de barras da chave de acesso, o QR Code e o texto que vai impresso.

import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { DacceError, gerarDaccePdf } from "../src/danfe/dacce-pdf";
import { DanfseError, gerarDanfsePdf } from "../src/danfe/danfse-pdf";
import { barrasCode128, code128, encurtar, imprimivel, matrizQr, quebrar } from "../src/danfe/desenho";
import { cep, chaveEmBlocos, decimal, dinheiro, documento, telefone } from "../src/danfe/leitura";

describe("código de barras da chave de acesso (Code 128)", () => {
	it("codifica pares de dígitos no conjunto C, com o dígito verificador", () => {
		// Início C (105), os três pares e o verificador: (105 + 12×1 + 34×2 + 56×3) mod 103.
		expect(code128("123456")).toEqual([105, 12, 34, 56, 44]);
		const chave = "35261111222333000181550010000123451123456788";
		expect(code128(chave)).toHaveLength(1 + 22 + 1);
		// 24 símbolos de 11 módulos e a parada, de 13.
		expect(barrasCode128(chave).reduce((s, l) => s + l, 0)).toBe(24 * 11 + 13);
	});

	it("mistura os conjuntos B e C na chave com CNPJ alfanumérico", () => {
		// 35, 26, 11 no conjunto C; troca para o B (100) nas letras; volta ao C (99) nos dígitos seguintes.
		const valores = code128("3526111A2B3C4D000109550010000000021140291657");
		expect(valores.slice(0, 14)).toEqual([105, 35, 26, 11, 100, 17, 33, 18, 34, 19, 35, 20, 36, 99]);
		expect(code128("AB12")).toEqual([104, 33, 34, 17, 18, (104 + 33 + 34 * 2 + 17 * 3 + 18 * 4) % 103]);
		expect(() => code128("chave com acento: é")).toThrow();
	});

	it("todo símbolo tem 11 módulos, com as barras somando par, e nenhum se repete", () => {
		const vistos = new Set<string>();
		const conferir = (texto: string) => {
			const larguras = barrasCode128(texto).slice(6, 12);
			expect(larguras.reduce((s, l) => s + l, 0), texto).toBe(11);
			expect(((larguras[0] as number) + (larguras[2] as number) + (larguras[4] as number)) % 2, texto).toBe(0);
			vistos.add(larguras.join(""));
		};
		for (let c = 32; c < 127; c++) conferir(String.fromCharCode(c));
		for (const par of ["95", "96", "97", "98", "99"]) conferir(par + par);
		expect(vistos.size).toBe(100);
	});
});

describe("QR Code do DANFE NFC-e", () => {
	it("usa o nível M de correção e o menor tamanho que comporta o texto", () => {
		const qr = matrizQr(`https://www.homologacao.nfce.fazenda.sp.gov.br/qrcode?p=${"3".repeat(44)}|3|2`);
		// 94 caracteres: versão 6 no nível M, com 41 módulos de lado.
		expect(qr.modulos).toBe(41);
		// Os três marcadores de canto: borda escura, anel claro, miolo escuro.
		for (const [l, c] of [[0, 0], [0, 34], [34, 0]] as const) {
			expect([qr.escuro(l, c), qr.escuro(l + 1, c + 1), qr.escuro(l + 3, c + 3)]).toEqual([true, false, true]);
		}
		expect(qr.escuro(34, 34)).not.toBe(undefined);
	});
});

describe("texto impresso", () => {
	it("formata valores, documentos e a chave como no DANFE", () => {
		expect(dinheiro(1234567.5)).toBe("1.234.567,50");
		expect(dinheiro(612.25, 3)).toBe("612,250");
		expect([decimal("1.0000"), decimal("1.2500"), decimal("0.123456"), decimal(undefined)]).toEqual(["1,00", "1,25", "0,1235", ""]);
		expect([documento("11222333000181"), documento("12ABC34501DE35"), documento("12345678909"), documento(undefined)]).toEqual([
			"11.222.333/0001-81", "12.ABC.345/01DE-35", "123.456.789-09", "",
		]);
		expect([cep("01001000"), telefone("1133334444"), telefone("11988887777"), telefone("123")]).toEqual(["01001-000", "(11) 3333-4444", "(11) 98888-7777", "123"]);
		expect(chaveEmBlocos("35261111222333000181550010000123451123456788")).toBe("3526 1111 2223 3300 0181 5500 1000 0123 4511 2345 6788");
	});

	it("troca o que a fonte do PDF não tem e quebra as linhas na largura", async () => {
		expect(imprimivel("Ação nº 5 – café\tcom “aspas” 😀")).toBe("Ação nº 5 ? café com ?aspas? ?");
		const fonte = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
		const linhas = quebrar("Mercadoria sujeita a conferência no ato da entrega", fonte, 10, 120);
		expect(linhas.join(" ")).toBe("Mercadoria sujeita a conferência no ato da entrega");
		expect(linhas.length).toBeGreaterThan(1);
		for (const l of linhas) expect(fonte.widthOfTextAtSize(l, 10)).toBeLessThanOrEqual(120);
		// Uma palavra maior que a linha é cortada, sem perder caracteres.
		const endereco = "https://www.homologacao.nfce.fazenda.sp.gov.br/consulta";
		expect(quebrar(endereco, fonte, 10, 100).join("")).toBe(endereco);
		expect(quebrar("linha um\nlinha dois", fonte, 10, 500)).toEqual(["linha um", "linha dois"]);
		expect(fonte.widthOfTextAtSize(encurtar("Transportadora de nome muito comprido Ltda", fonte, 10, 80), 10)).toBeLessThanOrEqual(80);
	});
});

describe("DANFSe em PDF", () => {
	const NFSE_COMPLETA =
		`<?xml version="1.0" encoding="utf-8"?>` +
		`<NFSe versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
		`<infNFSe Id="NFS29274082262863396000158000000000000126124801558849">` +
		`<xLocEmi>Salvador</xLocEmi><xLocPrestacao>Salvador</xLocPrestacao><nNFSe>1</nNFSe>` +
		`<cLocIncid>2927408</cLocIncid><xLocIncid>Salvador</xLocIncid>` +
		`<xTribNac>Suporte técnico em informática.</xTribNac><ambGer>2</ambGer><dhProc>2026-12-01T15:32:17-03:00</dhProc><nDFSe>4688</nDFSe>` +
		`<emit><CNPJ>62863396000158</CNPJ><xNome>EMPRESA TESTE MEI</xNome>` +
		`<enderNac><xLgr>AVENIDA MARIA LUCIA</xLgr><nro>129</nro><xBairro>SAO MARCOS</xBairro><cMun>2927408</cMun><UF>BA</UF><CEP>41250280</CEP></enderNac>` +
		`<fone>7131908550</fone><email>teste@empresa.com.br</email></emit>` +
		`<valores><vLiq>100.00</vLiq></valores>` +
		`<DPS versao="1.01"><infDPS Id="DPS292740826286339600015800001000000000000001">` +
		`<tpAmb>2</tpAmb><dhEmi>2026-12-01T15:32:17-03:00</dhEmi><serie>1</serie><nDPS>1</nDPS><dCompet>2026-12-01</dCompet>` +
		`<prest><CNPJ>62863396000158</CNPJ><regTrib><opSimpNac>2</opSimpNac><regEspTrib>0</regEspTrib></regTrib></prest>` +
		`<toma><CPF>12345678909</CPF><xNome>Tomador Teste</xNome></toma>` +
		`<serv><locPrest><cLocPrestacao>2927408</cLocPrestacao></locPrest><cServ><cTribNac>010701</cTribNac><xDescServ>Suporte técnico</xDescServ></cServ></serv>` +
		`<valores><vServPrest><vServ>100.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><indTotTrib>0</indTotTrib></totTrib></trib></valores>` +
		`</infDPS></DPS></infNFSe></NFSe>`;

	it("gera PDF válido para NFS-e completa e cancelada, e recusa XML inválido", async () => {
		const bytes = await gerarDanfsePdf(NFSE_COMPLETA);
		expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
		const doc = await PDFDocument.load(bytes);
		expect(doc.getPageCount()).toBe(1);

		const cancelada = await gerarDanfsePdf(NFSE_COMPLETA, { cancelada: true });
		const docCancelada = await PDFDocument.load(cancelada);
		expect(docCancelada.getPageCount()).toBe(1);

		await expect(gerarDanfsePdf("<NFe><infNFe/></NFe>")).rejects.toThrow(DanfseError);
	});
});

describe("DACCE em PDF", () => {
	const CCE_XML =
		`<procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00">` +
		`<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00">` +
		`<infEvento Id="ID1101102926126286339600015855001000000001181695439001">` +
		`<cOrgao>29</cOrgao><tpAmb>2</tpAmb><CNPJ>62863396000158</CNPJ>` +
		`<chNFe>29261262863396000158550010000000011816954390</chNFe>` +
		`<dhEvento>2026-12-01T16:09:18-03:00</dhEvento><tpEvento>110110</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento>` +
		`<detEvento versao="1.00"><descEvento>Carta de Correcao</descEvento>` +
		`<xCorrecao>Correcao de teste: endereco de entrega atualizado para Rua Teste, 200.</xCorrecao>` +
		`<xCondUso>A Carta de Correcao e disciplinada pelo paragrafo 1o-A do art. 7o do Convenio S/N.</xCondUso>` +
		`</detEvento></infEvento></evento>` +
		`<retEvento versao="1.00" xmlns="http://www.portalfiscal.inf.br/nfe"><infEvento>` +
		`<tpAmb>2</tpAmb><cStat>135</cStat><xMotivo>Evento registrado e vinculado a NFe</xMotivo>` +
		`<dhRegEvento>2026-12-01T16:09:21-03:00</dhRegEvento><nProt>129261005762348</nProt>` +
		`</infEvento></retEvento></procEventoNFe>`;

	it("gera PDF válido para CC-e (110110) e recusa outros XML", async () => {
		const bytes = await gerarDaccePdf(CCE_XML);
		expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
		const doc = await PDFDocument.load(bytes);
		expect(doc.getPageCount()).toBe(1);

		await expect(gerarDaccePdf("<NFe><infNFe/></NFe>")).rejects.toThrow(DacceError);
	});
});
