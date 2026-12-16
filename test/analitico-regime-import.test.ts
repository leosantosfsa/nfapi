import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { executarAgendado } from "../src/agendador";
import { type AppEnv, createApp } from "../src/app";
import { digitoVerificador, montarChave } from "../src/nfe/chave";
import { gzipBase64, textoParaBase64 } from "../src/nfse";
import * as recebidasBanco from "../src/recebidas/banco";
import { analisarXmlCte } from "../src/recebidas/detalhe-cte";
import { analisarXmlNfse } from "../src/recebidas/detalhe-nfse";
import { analisarXmlNfe } from "../src/recebidas/detalhe-xml";
import { SETUP_JS } from "../src/setup/page";
import * as store from "../src/store";
import type { Transport } from "../src/transport";
import { CNPJ_TESTE, SENHA_TESTE, pfxModerno } from "./helpers";

const ORIGIN = "https://cofre.exemplo.workers.dev";
const FORNECEDOR = "44555666000181";
const FILIAL_TESTE = `${CNPJ_TESTE.slice(0, 8)}000262`;
const OUTRO_CNPJ = "99888777000155";
const SENHA_CONTADOR = "contador-teste-forte-2026";
const SENHA_BACKUP = "BackupForte#2026!";

const NS = 'xmlns="http://www.portalfiscal.inf.br/nfe"';

function chaveDe(cnpj: string, modelo: "55" | "65" | "57" | "67", numero: number): string {
	if (modelo === "55" || modelo === "65") {
		return montarChave({ cUF: "35", emissao: "2026-12-10", cnpj, modelo, serie: 1, numero, tpEmis: "1", cNF: "12345678" });
	}
	const base = `352612${cnpj.padStart(14, "0")}${modelo}007${String(numero).padStart(9, "0")}112345678`;
	return base + digitoVerificador(base);
}

function xmlNfeCompleta(opts: {
	chave: string;
	emitCnpj?: string;
	destCnpj?: string | null;
	modelo?: "55" | "65";
	tpAmb?: "1" | "2";
	crt?: "1" | "3" | "4";
	idDest?: "1" | "2";
}): string {
	const modelo = opts.modelo ?? "55";
	const tpAmb = opts.tpAmb ?? "2";
	const emitCnpj = opts.emitCnpj ?? FORNECEDOR;
	const crt = opts.crt ?? "3";
	const idDest = opts.idDest ?? "2";
	const destBloco =
		opts.destCnpj === null
			? ""
			: `<dest><CNPJ>${opts.destCnpj ?? CNPJ_TESTE}</CNPJ><xNome>Destinatario Teste Ltda</xNome><indIEDest>1</indIEDest><IE>111222333444</IE><email>fiscal@teste.com.br</email><enderDest><xLgr>Av Paulista</xLgr><nro>1000</nro><xBairro>Bela Vista</xBairro><cMun>3550308</cMun><xMun>Sao Paulo</xMun><UF>SP</UF><CEP>01310100</CEP></enderDest></dest>`;

	return (
		`<nfeProc ${NS} versao="4.00"><NFe><infNFe Id="NFe${opts.chave}" versao="4.00">` +
		`<ide><cUF>35</cUF><cNF>12345678</cNF><natOp>VENDA DE MERCADORIA</natOp><mod>${modelo}</mod><serie>1</serie><nNF>${Number(opts.chave.slice(25, 34))}</nNF>` +
		`<dhEmi>2026-12-10T10:15:00-03:00</dhEmi><dhSaiEnt>2026-12-10T11:00:00-03:00</dhSaiEnt><tpNF>1</tpNF><idDest>${idDest}</idDest><tpAmb>${tpAmb}</tpAmb><finNFe>1</finNFe><indPres>1</indPres></ide>` +
		`<emit><CNPJ>${emitCnpj}</CNPJ><xNome>Fornecedor Analitico SA</xNome><xFant>Fornecedor Fantasia</xFant><IE>123456789012</IE><CRT>${crt}</CRT><enderEmit><xLgr>Rua A</xLgr><nro>10</nro><xBairro>Centro</xBairro><cMun>3550308</cMun><xMun>Sao Paulo</xMun><UF>SP</UF><CEP>01001000</CEP></enderEmit></emit>` +
		destBloco +
		`<det nItem="1"><prod><cProd>P001</cProd><cEAN>7891234567890</cEAN><xProd>Notebook Corporativo</xProd><NCM>84713019</NCM><CEST>2103000</CEST><CFOP>6102</CFOP><uCom>UN</uCom><qCom>2.0000</qCom><vUnCom>1000.00</vUnCom><vProd>2000.00</vProd><vDesc>100.00</vDesc><vFrete>50.00</vFrete></prod>` +
		`<imposto><vTotTrib>450.00</vTotTrib><ICMS><ICMS10><orig>0</orig><CST>10</CST><vBC>1950.00</vBC><pICMS>12.00</pICMS><vICMS>234.00</vICMS><vBCST>2500.00</vBCST><pICMSST>18.00</pICMSST><vICMSST>216.00</vICMSST><vFCPST>25.00</vFCPST></ICMS10></ICMS>` +
		`<IPI><IPITrib><CST>50</CST><vBC>2000.00</vBC><pIPI>5.00</pIPI><vIPI>100.00</vIPI></IPITrib></IPI>` +
		`<PIS><PISAliq><CST>01</CST><vBC>1900.00</vBC><pPIS>1.65</pPIS><vPIS>31.35</vPIS></PISAliq></PIS>` +
		`<COFINS><COFINSAliq><CST>01</CST><vBC>1900.00</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>144.40</vCOFINS></COFINSAliq></COFINS>` +
		`<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>1900.00</vBC><gIBS><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>1.90</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>1.90</vIBS></gIBS><gCBS><pCBS>0.90</pCBS><vCBS>17.10</vCBS></gCBS></gIBSCBS></IBSCBS></imposto><infAdProd>Garantia 12 meses</infAdProd></det>` +
		`<det nItem="2"><prod><cProd>P002</cProd><xProd>Mouse Sem Fio</xProd><NCM>84716053</NCM><CFOP>6403</CFOP><uCom>UN</uCom><qCom>5.0000</qCom><vUnCom>40.00</vUnCom><vProd>200.00</vProd></prod>` +
		`<imposto><ICMS><ICMS60><orig>0</orig><CST>60</CST></ICMS60></ICMS><IPI><IPINT><CST>53</CST></IPINT></IPI><PIS><PISNT><CST>04</CST></PISNT></PIS><COFINS><COFINSNT><CST>04</CST></COFINSNT></COFINS></imposto></det>` +
		`<total><ICMSTot><vBC>1950.00</vBC><vICMS>234.00</vICMS><vFCP>0.00</vFCP><vBCST>2500.00</vBCST><vST>216.00</vST><vFCPST>25.00</vFCPST><vProd>2200.00</vProd><vFrete>50.00</vFrete><vSeg>0.00</vSeg><vDesc>100.00</vDesc><vII>0.00</vII><vIPI>100.00</vIPI><vPIS>31.35</vPIS><vCOFINS>144.40</vCOFINS><vOutro>0.00</vOutro><vNF>2491.00</vNF><vNFTot>2510.00</vNFTot><vTotTrib>450.00</vTotTrib></ICMSTot>` +
		`<IBSCBSTot><vBCIBSCBS>1900.00</vBCIBSCBS><gIBS><gIBSUF><vIBSUF>1.90</vIBSUF></gIBSUF><gIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>1.90</vIBS></gIBS><gCBS><vCBS>17.10</vCBS></gCBS></IBSCBSTot></total>` +
		`<transp><modFrete>0</modFrete><transporta><CNPJ>55666777000199</CNPJ><xNome>Transportadora Rapida</xNome><UF>SP</UF></transporta><vol><qVol>2</qVol><esp>CAIXA</esp><pesoL>4.500</pesoL><pesoB>5.200</pesoB></vol></transp>` +
		`<cobr><fat><nFat>FAT-100</nFat><vOrig>2491.00</vOrig><vDesc>0.00</vDesc><vLiq>2491.00</vLiq></fat><dup><nDup>001</nDup><dVenc>2027-01-10</dVenc><vDup>2491.00</vDup></dup></cobr>` +
		`<pag><detPag><tPag>17</tPag><vPag>2500.00</vPag><dPag>2026-12-10</dPag></detPag><vTroco>9.00</vTroco></pag>` +
		`<infAdic><infCpl>Documento emitido para conferencia fiscal.</infCpl></infAdic>` +
		`</infNFe></NFe>` +
		`<protNFe versao="4.00"><infProt><tpAmb>${tpAmb}</tpAmb><chNFe>${opts.chave}</chNFe><dhRecbto>2026-12-10T10:16:00-03:00</dhRecbto><nProt>135260000012345</nProt><digVal>digestTeste=</digVal><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></nfeProc>`
	);
}

async function limparTudo(destinoEnv: AppEnv = env) {
	const docs = await destinoEnv.DB.prepare("SELECT key FROM documents").all<{ key: string }>();
	const keysToDelete = docs.results.map((d) => `docs/${d.key}`);
	if (keysToDelete.length) await destinoEnv.DOCS.delete(keysToDelete);
	await destinoEnv.DB.batch(
		["exportacoes", "dfe_documentos", "recebidas", "dfe_cursores", "inutilizacoes", "emissions", "series", "api_keys", "documents", "settings", "audit", "certificate"].map((t) =>
			destinoEnv.DB.prepare(`DELETE FROM ${t}`),
		),
	);
}

const fakeTransport = {
	async transmit() {
		throw new Error("não deveria transmitir neste teste");
	},
};

let app: ReturnType<typeof createApp>;

const admin = (path: string, init: RequestInit = {}, secret = env.VAULT_SECRET) =>
	app.request(ORIGIN + path, { ...init, headers: { ...init.headers, authorization: `Bearer ${secret}` } }, env);

beforeEach(async () => {
	app = createApp(() => fakeTransport);
	await limparTudo(env);
});

describe("painel JS compilação estrita (CSP / String.raw)", () => {
	it("gera SETUP_JS sintaticamente válido", () => {
		expect(() => new Function(SETUP_JS)).not.toThrow();
		expect(SETUP_JS).not.toContain("innerHTML");
	});
});

describe("leitura analítica estilo Portal NF-e (detalhe-xml.ts)", () => {
	it("extrai itens, impostos clássicos e RTC (IBS/CBS), resumos CFOP/CST, transporte e pagamentos", () => {
		const chave = chaveDe(FORNECEDOR, "55", 101);
		const xml = xmlNfeCompleta({ chave });
		const regimeReal: store.RegimeTributarioConfig = {
			regime: "lucro_real",
			crt: "3",
			anexoSimples: null,
			aliquotaEfetiva: null,
			atualizadoEm: "2026-12-16T00:00:00.000Z",
		};
		const d = analisarXmlNfe(xml, regimeReal, "recebida");
		expect(d).not.toBeNull();
		expect(d?.geral.chave).toBe(chave);
		expect(d?.geral.modelo).toBe("55");
		expect(d?.geral.protocolo).toBe("135260000012345");
		expect(d?.emitente.documento).toBe(FORNECEDOR);
		expect(d?.destinatario?.documento).toBe(CNPJ_TESTE);
		expect(d?.totais.vNF).toBe(2491);
		expect(d?.totais.vNFTot).toBe(2510);
		expect(d?.totais.vICMS).toBe(234);
		expect(d?.totais.vST).toBe(216);
		expect(d?.totais.vFCPST).toBe(25);
		expect(d?.totais.vIPI).toBe(100);
		expect(d?.totais.vPIS).toBe(31.35);
		expect(d?.totais.vCOFINS).toBe(144.4);
		expect(d?.totais.vIBS).toBe(1.9);
		expect(d?.totais.vCBS).toBe(17.1);
		expect(d?.totais.totalTributosDestacados).toBe(769.75);
		expect(d?.itens).toHaveLength(2);
		expect(d?.itens[0]?.impostos.ibscbs?.vCBS).toBe(17.1);
		expect(d?.resumoCfop.map((c) => c.cfop)).toEqual(["6102", "6403"]);
		expect(d?.resumoCst.map((c) => c.cst)).toEqual(["10", "60"]);
		expect(d?.cobranca.pagamentos[0]?.tPagLabel).toContain("PIX");
		expect(d?.cobranca.vTroco).toBe(9);
		expect(d?.analiseRegime.creditosEstimados).toEqual({
			icms: 234,
			pisCofins: 175.75,
			ibsCbs: 19,
			observacao: expect.any(String),
		});
		expect(d?.analiseRegime.alertas.length).toBeGreaterThanOrEqual(2);
	});

	it("trata NFC-e sem destinatário, alerta divergência de CRT em emitidas e devolve null para não-NFe", () => {
		const chave = chaveDe(CNPJ_TESTE, "65", 22);
		const xml = xmlNfeCompleta({ chave, emitCnpj: CNPJ_TESTE, destCnpj: null, modelo: "65", crt: "3", idDest: "1" });
		const simples: store.RegimeTributarioConfig = {
			regime: "simples_nacional",
			crt: "1",
			anexoSimples: "I",
			aliquotaEfetiva: 6.5,
			atualizadoEm: "2026-12-16T00:00:00.000Z",
		};
		const d = analisarXmlNfe(xml, simples, "emitida");
		expect(d?.destinatario).toBeNull();
		expect(d?.analiseRegime.alertas.some((a) => a.includes("Divergência de CRT"))).toBe(true);
		expect(analisarXmlNfe("<NFSe><infNFSe /></NFSe>", simples, "emitida")).toBeNull();
	});
});

describe("regime tributário da empresa e backup", () => {
	it("salva regime tributário no painel, bloqueia Contador e preserva no Backup & Restore", async () => {
		expect(
			(
				await admin("/admin/contador", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ senha: SENHA_CONTADOR }),
				})
			).status,
		).toBe(200);

		// Contador não altera regime (403)
		const negado = await admin(
			"/admin/regime",
			{ method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ regime: "mei" }) },
			SENHA_CONTADOR,
		);
		expect(negado.status).toBe(403);

		// Admin define Simples Nacional
		const saveSimples = await admin("/admin/regime", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ regime: "simples_nacional", anexoSimples: "III", aliquotaEfetiva: 8.4 }),
		});
		expect(saveSimples.status).toBe(200);
		const j1 = (await saveSimples.json()) as { regimeTributario: store.RegimeTributarioConfig };
		expect(j1.regimeTributario).toMatchObject({ regime: "simples_nacional", crt: "1", anexoSimples: "III", aliquotaEfetiva: 8.4 });

		// Contador lê via /admin/status
		const stContador = await admin("/admin/status", {}, SENHA_CONTADOR);
		expect(stContador.status).toBe(200);
		expect(((await stContador.json()) as { regimeTributario: store.RegimeTributarioConfig }).regimeTributario.regime).toBe("simples_nacional");

		// Troca para Lucro Presumido limpa campos do Simples
		const savePresumido = await admin("/admin/regime", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ regime: "lucro_presumido", anexoSimples: "I", aliquotaEfetiva: 5 }),
		});
		const j2 = (await savePresumido.json()) as { regimeTributario: store.RegimeTributarioConfig };
		expect(j2.regimeTributario).toMatchObject({ regime: "lucro_presumido", crt: "3", anexoSimples: null, aliquotaEfetiva: null });

		// Exporta backup, limpa e restaura -> regime preservado
		const expRes = await admin("/admin/backup", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ senha: SENHA_BACKUP }),
		});
		expect(expRes.status).toBe(200);
		const backupBytes = new Uint8Array(await expRes.arrayBuffer());

		await limparTudo(env);
		expect(await store.getRegimeTributario(env.DB)).toBeNull();

		const restFd = new FormData();
		restFd.append("arquivo", new File([backupBytes], "cofre.internf"));
		restFd.append("senha", SENHA_BACKUP);
		restFd.append("confirmacao", "RESTAURAR");
		expect((await admin("/admin/backup/restaurar", { method: "POST", body: restFd })).status).toBe(200);
		expect((await store.getRegimeTributario(env.DB))?.regime).toBe("lucro_presumido");
	});
});

describe("importação de XML de NF-e recebidas (Regra 1) e visualizador analítico em recebidas e emitidas (Regra 2)", () => {
	it("exige certificado, restringe pelo CNPJ titular/filial, atualiza resumo existente e bloqueia Contador", async () => {
		const chaveTitular = chaveDe(FORNECEDOR, "55", 501);
		const xmlTitular = xmlNfeCompleta({ chave: chaveTitular, destCnpj: CNPJ_TESTE });

		// Sem certificado -> 409
		const fdSemCert = new FormData();
		fdSemCert.append("xml", new File([xmlTitular], "nota1.xml", { type: "application/xml" }));
		expect((await admin("/admin/recebidas/importar", { method: "POST", body: fdSemCert })).status).toBe(409);

		// Instala certificado e senha de contador
		const pfxForm = new FormData();
		pfxForm.append("pfx", new File([pfxModerno()], "a1.pfx"));
		pfxForm.append("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: pfxForm })).status).toBe(200);
		expect(
			(
				await admin("/admin/contador", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ senha: SENHA_CONTADOR }),
				})
			).status,
		).toBe(200);

		// Contador bloqueado (403)
		const fdContador = new FormData();
		fdContador.append("xml", new File([xmlTitular], "nota1.xml"));
		expect((await admin("/admin/recebidas/importar", { method: "POST", body: fdContador }, SENHA_CONTADOR)).status).toBe(403);

		// Seed prévio de nota só com resumo e manifestação para testar upgrade para XML completo
		const chaveResumo = chaveDe(FORNECEDOR, "55", 502);
		const { recebida: notaResumo } = await recebidasBanco.salvarRecebida(
			env.DB,
			{ docId: CNPJ_TESTE, environment: "homologacao", accessKey: chaveResumo },
			{
				role: "destinatario",
				emitDoc: FORNECEDOR,
				emitName: "Fornecedor",
				value: 2491,
				situation: "autorizada",
				summaryKey: `recebidas/homologacao/${chaveResumo}/resumo.xml`,
				extra: {
					manifestacoes: [{ tipo: "ciencia", sequencia: 1, protocolo: "891260000111", em: "2026-12-10T12:00:00Z", justificativa: null, documentKey: null, origem: "admin" }],
				},
			},
		);

		const chaveFilial = chaveDe(FORNECEDOR, "55", 503);
		const xmlFilial = xmlNfeCompleta({ chave: chaveFilial, destCnpj: FILIAL_TESTE });
		const xmlResumoUpgrade = xmlNfeCompleta({ chave: chaveResumo, destCnpj: CNPJ_TESTE });
		const xmlTerceiro = xmlNfeCompleta({ chave: chaveDe(FORNECEDOR, "55", 504), destCnpj: OUTRO_CNPJ });
		const xmlNfce = xmlNfeCompleta({ chave: chaveDe(FORNECEDOR, "65", 505), destCnpj: CNPJ_TESTE, modelo: "65" });
		const xmlSemProtocolo = "<NFe xmlns=\"http://www.portalfiscal.inf.br/nfe\"><infNFe Id=\"NFe" + chaveDe(FORNECEDOR, "55", 506) + "\" versao=\"4.00\"></infNFe></NFe>";

		const lote = new FormData();
		lote.append("xml", new File([xmlTitular], "titular.xml"));
		lote.append("xml", new File([xmlFilial], "filial.xml"));
		lote.append("xml", new File([xmlResumoUpgrade], "upgrade.xml"));
		lote.append("xml", new File([xmlTerceiro], "terceiro.xml"));
		lote.append("xml", new File([xmlNfce], "nfce.xml"));
		lote.append("xml", new File([xmlSemProtocolo], "rascunho.xml"));

		const res = await admin("/admin/recebidas/importar", { method: "POST", body: lote });
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			total: number;
			importadas: number;
			atualizadas: number;
			jaExistiam: number;
			erros: number;
			itens: Array<{ arquivo: string; status: string; codigo?: string; id?: string }>;
		};
		expect(body.total).toBe(6);
		expect(body.importadas).toBe(2);
		expect(body.atualizadas).toBe(1);
		expect(body.erros).toBe(3);

		const byName = Object.fromEntries(body.itens.map((i) => [i.arquivo, i]));
		expect(byName["titular.xml"]?.status).toBe("importada");
		expect(byName["filial.xml"]?.status).toBe("importada");
		expect(byName["upgrade.xml"]?.status).toBe("atualizada");
		expect(byName["terceiro.xml"]).toMatchObject({ status: "erro", codigo: "destinatario_divergente" });
		expect(byName["nfce.xml"]).toMatchObject({ status: "erro", codigo: "modelo_nao_suportado" });
		expect(byName["rascunho.xml"]).toMatchObject({ status: "erro", codigo: "xml_sem_protocolo" });

		// Upgrade preservou a manifestação anterior
		const atualizada = await recebidasBanco.getRecebida(env.DB, notaResumo.id);
		expect(atualizada?.xmlKey).toBe(`recebidas/homologacao/${chaveResumo}/nfe.xml`);
		expect(atualizada?.extra.manifestacoes).toHaveLength(1);

		// Reenvio da mesma nota é idempotente
		const reenvio = new FormData();
		reenvio.append("xml", new File([xmlTitular], "titular.xml"));
		const resRe = await admin("/admin/recebidas/importar", { method: "POST", body: reenvio });
		const bodyRe = (await resRe.json()) as { jaExistiam: number; itens: Array<{ status: string }> };
		expect(bodyRe.jaExistiam).toBe(1);
		expect(bodyRe.itens[0]?.status).toBe("ja_existia");

		// Visualizador analítico em GET /admin/painel/recebidas/:id
		const detRes = await admin(`/admin/painel/recebidas/${byName["titular.xml"]?.id}`);
		expect(detRes.status).toBe(200);
		const det = (await detRes.json()) as { analitico: { itens: unknown[]; totais: { vNF: number } } | null };
		expect(det.analitico?.itens).toHaveLength(2);
		expect(det.analitico?.totais.vNF).toBe(2491);
	});

	it("expõe analítico em GET /admin/painel/emitidas/:id para NF-e/NFC-e e mantém null para NFS-e (Regra 2)", async () => {
		const chave = chaveDe(CNPJ_TESTE, "55", 77);
		const xml = xmlNfeCompleta({ chave, emitCnpj: CNPJ_TESTE, destCnpj: FORNECEDOR });
		const docKey = `nfe/homologacao/${chave}/nfe.xml`;
		await store.putDocument(env.DB, env.DOCS, {
			key: docKey,
			body: new TextEncoder().encode(xml).buffer as ArrayBuffer,
			contentType: "application/xml",
			meta: { tipo: "nfe", chaveAcesso: chave, ambiente: "homologacao", numero: 77, serie: 1, valor: 2491 },
		});
		const idNfe = "nfe_teste_analitico_1";
		await env.DB
			.prepare(
				`INSERT INTO emissions (id, doc_id, kind, environment, serie, number, document_id, status, access_key, fiscal_number, messages, document_key, request_hash, protocol, extra, created_at, updated_at, issued_at, issued_day, value)
				 VALUES (?, ?, 'nfe', 'homologacao', '1', 77, ?, 'autorizada', ?, '77', '[]', ?, 'h1', '135260000012345', '{}', ?, ?, '2026-12-10T10:15:00-03:00', '2026-12-10', 2491)`,
			)
			.bind(idNfe, CNPJ_TESTE, idNfe, chave, docKey, Date.now(), Date.now())
			.run();

		const detNfe = await admin(`/admin/painel/emitidas/${idNfe}`);
		expect(detNfe.status).toBe(200);
		const jsonNfe = (await detNfe.json()) as { analitico: { itens: unknown[]; resumoCfop: unknown[] } | null };
		expect(jsonNfe.analitico?.itens).toHaveLength(2);
		expect(jsonNfe.analitico?.resumoCfop).toHaveLength(2);

		const idNfse = "nfs_teste_sem_analitico";
		await env.DB
			.prepare(
				`INSERT INTO emissions (id, doc_id, kind, environment, serie, number, document_id, status, access_key, fiscal_number, messages, document_key, request_hash, protocol, extra, created_at, updated_at, issued_at, issued_day, value)
				 VALUES (?, ?, 'nfse', 'homologacao', '1', 12, ?, 'autorizada', 'NFSECHAVE1', '12', '[]', NULL, 'h2', NULL, '{}', ?, ?, '2026-12-10T10:15:00-03:00', '2026-12-10', 500)`,
			)
			.bind(idNfse, CNPJ_TESTE, idNfse, Date.now(), Date.now())
			.run();

		const detNfse = await admin(`/admin/painel/emitidas/${idNfse}`);
		expect(detNfse.status).toBe(200);
		const jsonNfse = (await detNfse.json()) as { analitico: unknown };
		expect(jsonNfse.analitico).toBeNull();
	});

	it("importa histórico completo de NF-e (resNFe, procEventoNFe e resEvento) em ordem segura", async () => {
		const pfxForm = new FormData();
		pfxForm.append("pfx", new File([pfxModerno()], "a1.pfx"));
		pfxForm.append("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: pfxForm })).status).toBe(200);

		const chaveRes = chaveDe(FORNECEDOR, "55", 810);
		const chaveOrfa = chaveDe(FORNECEDOR, "55", 811);
		const chavePropria = chaveDe(CNPJ_TESTE, "55", 812);

		const xmlResNfe =
			`<resNFe ${NS} versao="1.01"><chNFe>${chaveRes}</chNFe><CNPJ>${FORNECEDOR}</CNPJ><xNome>Fornecedor Resumo SA</xNome><IE>12345</IE>` +
			`<dhEmi>2026-12-10T09:00:00-03:00</dhEmi><tpNF>1</tpNF><vNF>793.27</vNF><digVal>abc=</digVal><dhRecbto>2026-12-10T09:01:00-03:00</dhRecbto><nProt>129250876534630</nProt><cSitNFe>1</cSitNFe></resNFe>`;
		const xmlResPropria =
			`<resNFe ${NS} versao="1.01"><chNFe>${chavePropria}</chNFe><CNPJ>${CNPJ_TESTE}</CNPJ><xNome>Titular</xNome><IE>1</IE>` +
			`<dhEmi>2026-12-10T09:00:00-03:00</dhEmi><tpNF>1</tpNF><vNF>100.00</vNF><digVal>abc=</digVal><dhRecbto>2026-12-10T09:01:00-03:00</dhRecbto><nProt>1</nProt><cSitNFe>1</cSitNFe></resNFe>`;
		const xmlCiencia =
			`<procEventoNFe ${NS} versao="1.00"><evento versao="1.00"><infEvento Id="ID210210${chaveRes}01"><cOrgao>91</cOrgao><tpAmb>1</tpAmb><CNPJ>${CNPJ_TESTE}</CNPJ><chNFe>${chaveRes}</chNFe>` +
			`<dhEvento>2026-12-10T10:00:00-03:00</dhEvento><tpEvento>210210</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Ciencia da Operacao</descEvento></detEvento></infEvento></evento>` +
			`<retEvento versao="1.00"><infEvento><cStat>135</cStat><chNFe>${chaveRes}</chNFe><nProt>8912600000123</nProt></infEvento></retEvento></procEventoNFe>`;
		const xmlCanc =
			`<procEventoNFe ${NS} versao="1.00"><evento versao="1.00"><infEvento Id="ID110111${chaveRes}01"><cOrgao>35</cOrgao><tpAmb>1</tpAmb><CNPJ>${FORNECEDOR}</CNPJ><chNFe>${chaveRes}</chNFe>` +
			`<dhEvento>2026-12-10T11:00:00-03:00</dhEvento><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><xJust>Erro operacional</xJust></detEvento></infEvento></evento>` +
			`<retEvento versao="1.00"><infEvento><cStat>135</cStat><chNFe>${chaveRes}</chNFe><nProt>1352600000999</nProt></infEvento></retEvento></procEventoNFe>`;
		const xmlPassagem =
			`<resEvento ${NS} versao="1.01"><cOrgao>29</cOrgao><CNPJ>33683111000107</CNPJ><chNFe>${chaveRes}</chNFe>` +
			`<dhEvento>2026-12-10T12:00:00-03:00</dhEvento><tpEvento>610514</tpEvento><nSeqEvento>1</nSeqEvento><xEvento>Registro de Passagem</xEvento><dhRecbto>2026-12-10T12:00:00-03:00</dhRecbto><nProt>591254246464590</nProt></resEvento>`;
		const xmlEventoOrfao =
			`<resEvento ${NS} versao="1.01"><cOrgao>29</cOrgao><CNPJ>33683111000107</CNPJ><chNFe>${chaveOrfa}</chNFe>` +
			`<dhEvento>2026-12-10T12:00:00-03:00</dhEvento><tpEvento>610514</tpEvento><nSeqEvento>1</nSeqEvento><xEvento>Registro de Passagem</xEvento><dhRecbto>2026-12-10T12:00:00-03:00</dhRecbto><nProt>591254246464591</nProt></resEvento>`;
		const xmlCte = `<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="4.00"><CTe><infCte Id="CTe123" versao="4.00" /></CTe></cteProc>`;

		// Envia propositalmente eventos ANTES do resNFe no mesmo lote para testar ordenação automática
		const lote = new FormData();
		lote.append("ambiente", "producao");
		lote.append("xml", new File([xmlPassagem], "passagem.xml"));
		lote.append("xml", new File([xmlCanc], "canc.xml"));
		lote.append("xml", new File([xmlCiencia], "ciencia.xml"));
		lote.append("xml", new File([xmlResNfe], "resumo.xml"));
		lote.append("xml", new File([xmlResPropria], "propria.xml"));
		lote.append("xml", new File([xmlEventoOrfao], "orfao.xml"));
		lote.append("xml", new File([xmlCte], "cte.xml"));

		const res = await admin("/admin/recebidas/importar", { method: "POST", body: lote });
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			importadas: number;
			eventos: number;
			erros: number;
			itens: Array<{ arquivo: string; status: string; codigo?: string; id?: string }>;
		};
		expect(body.importadas).toBe(1);
		expect(body.eventos).toBe(3);
		expect(body.erros).toBe(3);

		const map = Object.fromEntries(body.itens.map((i) => [i.arquivo, i]));
		expect(map["resumo.xml"]?.status).toBe("importada");
		expect(map["ciencia.xml"]?.status).toBe("evento");
		expect(map["canc.xml"]?.status).toBe("evento");
		expect(map["passagem.xml"]?.status).toBe("evento");
		expect(map["propria.xml"]).toMatchObject({ status: "erro", codigo: "emitente_titular" });
		expect(map["orfao.xml"]).toMatchObject({ status: "erro", codigo: "nota_nao_encontrada" });
		expect(map["cte.xml"]).toMatchObject({ status: "erro", codigo: "chave_invalida" });

		const detRes = await admin(`/admin/painel/recebidas/${map["resumo.xml"]?.id}`);
		expect(detRes.status).toBe(200);
		const det = (await detRes.json()) as {
			nota: { situacao: string; ambiente: string; manifestacoes: Array<{ tipo: string }> };
			eventos: Array<{ codigo: string }>;
		};
		expect(det.nota.ambiente).toBe("producao");
		expect(det.nota.situacao).toBe("cancelada");
		expect(det.nota.manifestacoes.map((m) => m.tipo)).toEqual(["ciencia"]);
		expect(det.eventos.map((e) => e.codigo).sort()).toEqual(["110111", "210210", "610514"]);

		// Reenvio dos eventos é idempotente
		const reenvio = new FormData();
		reenvio.append("ambiente", "producao");
		reenvio.append("xml", new File([xmlCiencia], "ciencia.xml"));
		reenvio.append("xml", new File([xmlPassagem], "passagem.xml"));
		const reBody = (await (await admin("/admin/recebidas/importar", { method: "POST", body: reenvio })).json()) as { jaExistiam: number };
		expect(reBody.jaExistiam).toBe(2);
	});

	it("suporta CT-e completo (cteProc) + procEventoCTe, visualizador analítico e isolamento de /v1/nfe-recebidas", async () => {
		const NS_CTE = 'xmlns="http://www.portalfiscal.inf.br/cte"';
		const chaveCte = chaveDe(FORNECEDOR, "57", 901);
		const chaveCteAlheio = chaveDe(FORNECEDOR, "57", 902);
		const chaveNfeVinc = chaveDe(FORNECEDOR, "55", 905);

		const montarCteXml = (chave: string, destCnpj: string) =>
			`<cteProc ${NS_CTE} versao="4.00"><CTe ${NS_CTE}><infCte versao="4.00" Id="CTe${chave}">` +
			`<ide><cUF>35</cUF><CFOP>5932</CFOP><natOp>Prestacao de servico de transporte</natOp><mod>57</mod><serie>7</serie><nCT>901</nCT>` +
			`<dhEmi>2026-12-10T08:00:00-03:00</dhEmi><tpCTe>0</tpCTe><tpAmb>2</tpAmb><modal>01</modal><tpServ>2</tpServ>` +
			`<xMunIni>LAURO DE FREITAS</xMunIni><UFIni>BA</UFIni><xMunFim>SALVADOR</xMunFim><UFFim>BA</UFFim><toma3><toma>1</toma></toma3></ide>` +
			`<compl><xCaracAd>Redespacho</xCaracAd><xObs>Carga fragil</xObs></compl>` +
			`<emit><CNPJ>${FORNECEDOR}</CNPJ><xNome>Transportadora Express Ltda</xNome><IE>070150133</IE><CRT>3</CRT></emit>` +
			`<rem><CNPJ>34693883000184</CNPJ><xNome>Remetente Ltda</xNome></rem>` +
			`<exped><CNPJ>${FILIAL_TESTE}</CNPJ><xNome>Expedidor Filial</xNome></exped>` +
			`<dest><CNPJ>${destCnpj}</CNPJ><xNome>Destinatario Titular</xNome></dest>` +
			`<vPrest><vTPrest>150.00</vTPrest><vRec>150.00</vRec><Comp><xNome>VALOR FRETE</xNome><vComp>130.00</vComp></Comp><Comp><xNome>ICMS</xNome><vComp>20.00</vComp></Comp></vPrest>` +
			`<imp><vTotTrib>20.00</vTotTrib><ICMS><ICMSOutraUF><CST>90</CST><vBCOutraUF>150.00</vBCOutraUF><pICMSOutraUF>12.00</pICMSOutraUF><vICMSOutraUF>18.00</vICMSOutraUF></ICMSOutraUF></ICMS>` +
			`<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>132.00</vBC><gIBS><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>0.13</vIBSUF></gIBSUF><gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.13</vIBS></gIBS><gCBS><pCBS>0.90</pCBS><vCBS>1.19</vCBS></gCBS></gIBSCBS></IBSCBS></imp>` +
			`<infCTeNorm><infCarga><vCarga>2500.00</vCarga><proPred>CAIXA</proPred><infQ><cUnid>01</cUnid><tpMed>PESO BRUTO</tpMed><qCarga>12.5000</qCarga></infQ></infCarga>` +
			`<infDoc><infNFe><chave>${chaveNfeVinc}</chave></infNFe></infDoc></infCTeNorm>` +
			`</infCte></CTe><protCTe versao="4.00"><infProt><tpAmb>2</tpAmb><chCTe>${chave}</chCTe><dhRecbto>2026-12-10T08:01:00-03:00</dhRecbto><nProt>123456789012345</nProt><cStat>100</cStat></infProt></protCTe></cteProc>`;

		const cteXml = montarCteXml(chaveCte, CNPJ_TESTE);
		const parsedCte = analisarXmlCte(cteXml, { regime: "lucro_real", crt: "3", anexoSimples: null, aliquotaEfetiva: null, atualizadoEm: "2026-12-16T00:00:00Z" });
		expect(parsedCte).not.toBeNull();
		expect(parsedCte?.geral.modelo).toBe("57");
		expect(parsedCte?.prestacao.vTPrest).toBe(150);
		expect(parsedCte?.prestacao.componentes).toHaveLength(2);
		expect(parsedCte?.impostos.icms.vICMS).toBe(18);
		expect(parsedCte?.impostos.ibscbs?.vIBS).toBe(0.13);
		expect(parsedCte?.documentosOriginarios.nfes).toEqual([chaveNfeVinc]);
		expect(parsedCte?.analiseRegime.creditosEstimados?.icms).toBe(18);

		// Instala certificado e cria chave de API para validar /v1/nfe-recebidas
		const pfxForm = new FormData();
		pfxForm.append("pfx", new File([pfxModerno()], "a1.pfx"));
		pfxForm.append("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: pfxForm })).status).toBe(200);
		const chRes = await admin("/admin/chaves", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nome: "ERP", escopo: "homologacao" }) });
		const apiKey = ((await chRes.json()) as { chave: { valor: string } }).chave.valor;

		const evMdfe =
			`<procEventoCTe ${NS_CTE} versao="4.00"><eventoCTe ${NS_CTE} versao="4.00"><infEvento Id="ID310610${chaveCte}001">` +
			`<cOrgao>29</cOrgao><tpAmb>2</tpAmb><CNPJ>${FORNECEDOR}</CNPJ><chCTe>${chaveCte}</chCTe><dhEvento>2026-12-10T09:00:00-03:00</dhEvento>` +
			`<tpEvento>310610</tpEvento><nSeqEvento>001</nSeqEvento><detEvento versaoEvento="4.00"><evCTeAutorizadoMDFe><descEvento>MDF-e Autorizado</descEvento><MDFe><nProt>923260006734748</nProt></MDFe></evCTeAutorizadoMDFe></detEvento>` +
			`</infEvento></eventoCTe></procEventoCTe>`;
		const evCanc =
			`<procEventoCTe ${NS_CTE} versao="4.00"><eventoCTe ${NS_CTE} versao="4.00"><infEvento Id="ID110111${chaveCte}001">` +
			`<cOrgao>35</cOrgao><tpAmb>2</tpAmb><CNPJ>${FORNECEDOR}</CNPJ><chCTe>${chaveCte}</chCTe><dhEvento>2026-12-10T10:00:00-03:00</dhEvento>` +
			`<tpEvento>110111</tpEvento><nSeqEvento>001</nSeqEvento><detEvento versaoEvento="4.00"><evCancCTe><descEvento>Cancelamento</descEvento><xJust>Frete cancelado</xJust></evCancCTe></detEvento>` +
			`</infEvento></eventoCTe><retEventoCTe versao="4.00"><infEvento><cStat>135</cStat><nProt>1352600000888</nProt></infEvento></retEventoCTe></procEventoCTe>`;
		const cteAlheioXml =
			`<cteProc ${NS_CTE} versao="4.00"><CTe ${NS_CTE}><infCte versao="4.00" Id="CTe${chaveCteAlheio}">` +
			`<ide><mod>57</mod><tpAmb>2</tpAmb></ide><emit><CNPJ>${FORNECEDOR}</CNPJ></emit><dest><CNPJ>${OUTRO_CNPJ}</CNPJ></dest><vPrest><vTPrest>90.00</vTPrest></vPrest>` +
			`</infCte></CTe><protCTe versao="4.00"><infProt><cStat>100</cStat></infProt></protCTe></cteProc>`;

		const lote = new FormData();
		lote.append("xml", new File([evMdfe], "mdfe.xml"));
		lote.append("xml", new File([evCanc], "canc-cte.xml"));
		lote.append("xml", new File([cteXml], "cte-titular.xml"));
		lote.append("xml", new File([cteAlheioXml], "cte-alheio.xml"));

		const impRes = await admin("/admin/recebidas/importar", { method: "POST", body: lote });
		expect(impRes.status).toBe(200);
		const imp = (await impRes.json()) as { importadas: number; eventos: number; erros: number; itens: Array<{ arquivo: string; status: string; codigo?: string; id?: string }> };
		expect(imp.importadas).toBe(1);
		expect(imp.eventos).toBe(2);
		expect(imp.erros).toBe(1);

		const map = Object.fromEntries(imp.itens.map((i) => [i.arquivo, i]));
		expect(map["cte-titular.xml"]?.status).toBe("importada");
		expect(map["mdfe.xml"]?.status).toBe("evento");
		expect(map["canc-cte.xml"]?.status).toBe("evento");
		expect(map["cte-alheio.xml"]).toMatchObject({ status: "erro", codigo: "destinatario_divergente" });

		// Filtro por modelo no painel
		const listCte = (await (await admin("/admin/painel/recebidas?modelo=cte")).json()) as { itens: Array<{ modelo: string; chaveAcesso: string }> };
		expect(listCte.itens.map((i) => [i.modelo, i.chaveAcesso])).toEqual([["cte", chaveCte]]);
		const listNfe = (await (await admin("/admin/painel/recebidas?modelo=nfe")).json()) as { itens: unknown[] };
		expect(listNfe.itens).toHaveLength(0);

		// /v1/nfe-recebidas não vaza CT-es
		const v1Res = await app.request(ORIGIN + "/v1/nfe-recebidas", { headers: { authorization: `Bearer ${apiKey}` } }, env);
		expect(((await v1Res.json()) as { recebidas: unknown[] }).recebidas).toHaveLength(0);

		// Detalhe analítico + eventos + download XML do CT-e
		const cteId = map["cte-titular.xml"]?.id as string;
		const detCte = (await (await admin(`/admin/painel/recebidas/${cteId}`)).json()) as {
			nota: { modelo: string; situacao: string };
			analitico: unknown;
			analiticoCte: { documentosOriginarios: { nfes: string[] } } | null;
			eventos: Array<{ codigo: string; descricao: string | null }>;
		};
		expect(detCte.nota.modelo).toBe("cte");
		expect(detCte.nota.situacao).toBe("cancelada");
		expect(detCte.analitico).toBeNull();
		expect(detCte.analiticoCte?.documentosOriginarios.nfes).toEqual([chaveNfeVinc]);
		expect(detCte.eventos.map((e) => e.codigo).sort()).toEqual(["110111", "310610"]);

		const dlXml = await admin(`/admin/recebidas/arquivo?id=${cteId}`);
		expect(dlXml.status).toBe(200);
		expect(dlXml.headers.get("content-disposition")).toContain(`${chaveCte}-cte.xml`);
		expect((await admin(`/admin/recebidas/arquivo?id=${cteId}&tipo=danfe`)).status).toBe(409);
	});

	it("analisa e importa XML de NFS-e Nacional e sincroniza automaticamente CT-e e NFS-e via DF-e/ADN", async () => {
		const chaveNfse = "29274082244555666000181000000000000126124801558849";
		const chaveNfseTerceiro = "29274082299888777000155000000000000226124801558850";
		const chaveCteDfe = chaveDe(FORNECEDOR, "57", 77);

		const montarXmlNfse = (opts: { chave: string; numero: string; emitCnpj: string; tomaCnpj: string }) =>
			`<?xml version="1.0" encoding="utf-8"?>` +
			`<NFSe versao="1.00" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
			`<infNFSe Id="NFS${opts.chave}">` +
			`<xLocEmi>Salvador</xLocEmi><xLocPrestacao>Salvador</xLocPrestacao><nNFSe>${opts.numero}</nNFSe>` +
			`<cLocIncid>2927408</cLocIncid><xLocIncid>Salvador</xLocIncid><xTribNac>14.01.01 - Manutencao</xTribNac>` +
			`<verAplic>SefinNacional_1.4.0</verAplic><ambGer>2</ambGer><tpEmis>1</tpEmis><procEmi>1</procEmi>` +
			`<cStat>100</cStat><dhProc>2026-12-15T14:30:00-03:00</dhProc><nDFSe>987654</nDFSe>` +
			`<emit><CNPJ>${opts.emitCnpj}</CNPJ><xNome>Prestador Servicos Ltda</xNome><enderNac><xLgr>Av Tancredo Neves</xLgr><nro>500</nro><xBairro>Caminho das Arvores</xBairro><cMun>2927408</cMun><UF>BA</UF><CEP>41820021</CEP></enderNac><fone>7133330000</fone><email>contato@prestador.com.br</email></emit>` +
			`<valores><vBC>1000.00</vBC><pAliqAplic>5.00</pAliqAplic><vISSQN>50.00</vISSQN><vTotalRet>65.00</vTotalRet><vLiq>935.00</vLiq></valores>` +
			`<DPS versao="1.00"><infDPS Id="DPS29274082${opts.emitCnpj}009000000000000000${opts.numero}">` +
			`<tpAmb>2</tpAmb><dhEmi>2026-12-15T14:29:00-03:00</dhEmi><verAplic>InterNF</verAplic><serie>900</serie><nDPS>${opts.numero}</nDPS><dCompet>2026-12-15</dCompet><tpEmit>1</tpEmit><cLocEmi>2927408</cLocEmi>` +
			`<prest><CNPJ>${opts.emitCnpj}</CNPJ><regTrib><opSimpNac>1</opSimpNac><regEspTrib>0</regEspTrib></regTrib></prest>` +
			`<toma><CNPJ>${opts.tomaCnpj}</CNPJ><xNome>Empresa Tomadora SA</xNome><end><endNac><cMun>3550308</cMun><CEP>01310100</CEP></endNac><xLgr>Av Paulista</xLgr><nro>1000</nro><xBairro>Bela Vista</xBairro></end></toma>` +
			`<serv><locPrest><cLocPrestacao>2927408</cLocPrestacao></locPrest><cServ><cTribNac>140101</cTribNac><xDescServ>Consultoria em TI</xDescServ><cNBS>115021000</cNBS></cServ></serv>` +
			`<valores><vServPrest><vServ>1000.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>2</tpRetISSQN></tribMun>` +
			`<tribFed><piscofins><CST>01</CST><vPis>6.50</vPis><vCofins>30.00</vCofins></piscofins><vRetCP>0.00</vRetCP><vRetIRRF>15.00</vRetIRRF><vRetCSLL>0.00</vRetCSLL></tribFed>` +
			`<totTrib><vTotTrib><vTotTribFed>36.50</vTotTribFed><vTotTribEst>0.00</vTotTribEst><vTotTribMun>50.00</vTotTribMun></vTotTrib></totTrib></trib></valores>` +
			`</infDPS></DPS></infNFSe></NFSe>`;

		const xmlNfse = montarXmlNfse({ chave: chaveNfse, numero: "42", emitCnpj: FORNECEDOR, tomaCnpj: CNPJ_TESTE });
		const analise = analisarXmlNfse(xmlNfse, {
			regime: "lucro_presumido",
			crt: "3",
			anexoSimples: null,
			aliquotaEfetiva: null,
			atualizadoEm: "2026-12-16T00:00:00.000Z",
		});
		expect(analise).not.toBeNull();
		expect(analise?.geral.chave).toBe(chaveNfse);
		expect(analise?.geral.numero).toBe("42");
		expect(analise?.valores.vServ).toBe(1000);
		expect(analise?.valores.vISSQN).toBe(50);
		expect(analise?.valores.issRetido).toBe(true);
		expect(analise?.valores.vRetIRRF).toBe(15);
		expect(analise?.valores.vTotalRet).toBe(65);
		expect(analise?.valores.vLiq).toBe(935);
		expect(analise?.analiseRegime.alertas.length).toBeGreaterThan(0);

		const xmlNfseTerceiro = montarXmlNfse({ chave: chaveNfseTerceiro, numero: "99", emitCnpj: FORNECEDOR, tomaCnpj: OUTRO_CNPJ });
		const pfx = await pfxModerno();
		const formCert = new FormData();
		formCert.set("pfx", new Blob([pfx], { type: "application/x-pkcs12" }), "cert.p12");
		formCert.set("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: formCert })).status).toBe(200);

		// Importação manual de NFS-e valida CNPJ do titular e rejeita terceiros
		const loteNfse = new FormData();
		loteNfse.append("xml", new File([xmlNfse], "nfse-tomada.xml"));
		loteNfse.append("xml", new File([xmlNfseTerceiro], "nfse-terceiro.xml"));
		const impRes = await admin("/admin/recebidas/importar", {
			method: "POST",
			body: loteNfse,
		});
		expect(impRes.status).toBe(200);
		const impJson = (await impRes.json()) as {
			importadas: number;
			erros: number;
			itens: Array<{ arquivo: string; status: string; codigo?: string; id?: string }>;
		};
		expect(impJson.importadas).toBe(1);
		expect(impJson.erros).toBe(1);
		const nfseImportada = impJson.itens.find((r) => r.arquivo === "nfse-tomada.xml");
		expect(nfseImportada?.status).toBe("importada");
		expect(impJson.itens.find((r) => r.arquivo === "nfse-terceiro.xml")?.codigo).toBe("destinatario_divergente");

		// Download de XML e renderização de DANFSe em PDF para NFS-e recebida
		const nfseId = nfseImportada?.id as string;
		const pdfRes = await admin(`/admin/recebidas/arquivo?id=${nfseId}&tipo=danfe`);
		expect(pdfRes.status).toBe(200);
		expect(pdfRes.headers.get("content-type")).toBe("application/pdf");
		const pdfHeader = new TextDecoder().decode(new Uint8Array(await pdfRes.arrayBuffer()).slice(0, 5));
		expect(pdfHeader).toBe("%PDF-");

		// Sincronização automática de CT-e (SEFAZ DF-e) e NFS-e Nacional (ADN) com transporte mockado
		const xmlCteDfe =
			`<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="4.00"><CTe><infCte Id="CTe${chaveCteDfe}" versao="4.00">` +
			`<ide><cUF>35</cUF><CFOP>6353</CFOP><natOp>TRANSPORTE</natOp><mod>57</mod><serie>7</serie><nCT>77</nCT><dhEmi>2026-12-15T10:00:00-03:00</dhEmi><tpAmb>2</tpAmb><modal>01</modal><tpServ>0</tpServ></ide>` +
			`<emit><CNPJ>${FORNECEDOR}</CNPJ><xNome>Transportadora DF-e SA</xNome><enderEmit><UF>SP</UF></enderEmit></emit>` +
			`<rem><CNPJ>${FORNECEDOR}</CNPJ><xNome>Remetente</xNome></rem>` +
			`<dest><CNPJ>${CNPJ_TESTE}</CNPJ><xNome>Destinatario Teste</xNome><enderDest><UF>SP</UF></enderDest></dest>` +
			`<vPrest><vTPrest>150.00</vTPrest><vRec>150.00</vRec></vPrest>` +
			`<imp><ICMS><ICMS00><CST>00</CST><vBC>150.00</vBC><pICMS>12.00</pICMS><vICMS>18.00</vICMS></ICMS00></ICMS></imp>` +
			`</infCte></CTe><protCTe versao="4.00"><infProt><tpAmb>2</tpAmb><chCTe>${chaveCteDfe}</chCTe><dhRecbto>2026-12-15T10:01:00-03:00</dhRecbto><nProt>135260000099999</nProt><cStat>100</cStat></infProt></protCTe></cteProc>`;
		const cteZipB64 = await gzipBase64(xmlCteDfe);

		const chaveNfseAdn = "29274082244555666000181000000000000326124801558851";
		const xmlNfseAdn = montarXmlNfse({ chave: chaveNfseAdn, numero: "88", emitCnpj: FORNECEDOR, tomaCnpj: CNPJ_TESTE });
		const nfseZipB64 = await gzipBase64(xmlNfseAdn);
		const xmlEvtCancNfse =
			`<evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">` +
			`<infEvento Id="EVT1"><chNFSe>${chaveNfseAdn}</chNFSe><dhEvento>2026-12-15T16:00:00-03:00</dhEvento><nPedRegEvento>1</nPedRegEvento>` +
			`<pedRegEvento><e101101><xDesc>Cancelamento de NFS-e</xDesc></e101101></pedRegEvento></infEvento></evento>`;
		const evtZipB64 = await gzipBase64(xmlEvtCancNfse);

		let chamadasCte = 0;
		let chamadasAdn = 0;
		const chamadasUrls: string[] = [];
		const mockTransport: Transport = {
			async transmit(req) {
				chamadasUrls.push(req.url);
				const tls = { protocol: "TLSv1.2", cipher: null, peerIssuer: null };
				if (req.url.includes("cte.fazenda.gov.br")) {
					chamadasCte++;
					const body =
						`<?xml version="1.0" encoding="utf-8"?>` +
						`<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>` +
						`<cteDistDFeInteresseResponse xmlns="http://www.portalfiscal.inf.br/cte/wsdl/CTeDistribuicaoDFe"><cteDistDFeInteresseResult>` +
						`<retDistDFeInt xmlns="http://www.portalfiscal.inf.br/cte" versao="1.00">` +
						`<tpAmb>2</tpAmb><verAplic>1.0</verAplic><cStat>138</cStat><xMotivo>Documento localizado</xMotivo>` +
						`<ultNSU>000000000000010</ultNSU><maxNSU>000000000000010</maxNSU>` +
						`<loteDistDFeInt><docZip NSU="000000000000010" schema="procCTe_v4.00.xsd">${cteZipB64}</docZip></loteDistDFeInt>` +
						`</retDistDFeInt></cteDistDFeInteresseResult></cteDistDFeInteresseResponse>` +
						`</soap:Body></soap:Envelope>`;
					return { status: 200, headers: { "content-type": "application/soap+xml" }, bodyB64: textoParaBase64(body), tls, ms: 5 };
				}
				if (req.url.includes("adn.producaorestrita.nfse.gov.br")) {
					chamadasAdn++;
					if (chamadasAdn === 1) {
						const body = JSON.stringify({
							StatusProcessamento: "DOCUMENTOS_LOCALIZADOS",
							LoteDFe: [
								{ NSU: "15", TipoDocumento: "NFSE", ChaveAcesso: chaveNfseAdn, ArquivoXml: nfseZipB64 },
								{ NSU: "16", TipoDocumento: "EVENTO", TipoEvento: "e101101", ChaveAcesso: chaveNfseAdn, ArquivoXml: evtZipB64 },
							],
						});
						return { status: 200, headers: { "content-type": "application/json" }, bodyB64: textoParaBase64(body), tls, ms: 5 };
					}
					const body = JSON.stringify({ StatusProcessamento: "NENHUM_DOCUMENTO_LOCALIZADO", LoteDFe: [] });
					return { status: 200, headers: { "content-type": "application/json" }, bodyB64: textoParaBase64(body), tls, ms: 5 };
				}
				throw new Error(`URL inesperada no teste: ${req.url}`);
			},
		};

		app = createApp(() => mockTransport);

		expect(
			(
				await admin("/admin/distribuicao/cte", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ambiente: "homologacao", uf: "SP", consultaAutomatica: true }),
				})
			).status,
		).toBe(200);
		expect(
			(
				await admin("/admin/distribuicao/nfse", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ambiente: "homologacao", uf: "BA", consultaAutomatica: true }),
				})
			).status,
		).toBe(200);

		const syncCteRes = await admin("/admin/distribuicao/cte/sincronizar", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ ambiente: "homologacao" }),
		});
		expect(syncCteRes.status).toBe(200);
		const syncCteJson = (await syncCteRes.json()) as { consultou: boolean; documentos: number; notasNovas: number; distribuicao: { ultimoNsu: number } };
		expect(syncCteJson.consultou).toBe(true);
		expect(syncCteJson.documentos).toBe(1);
		expect(syncCteJson.notasNovas).toBe(1);
		expect(syncCteJson.distribuicao.ultimoNsu).toBe(10);

		const syncNfseRes = await admin("/admin/distribuicao/nfse/sincronizar", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ ambiente: "homologacao" }),
		});
		expect(syncNfseRes.status).toBe(200);
		const syncNfseJson = (await syncNfseRes.json()) as { consultou: boolean; documentos: number; notasNovas: number; distribuicao: { ultimoNsu: number } };
		expect(syncNfseJson.consultou).toBe(true);
		expect(syncNfseJson.documentos).toBe(2);
		expect(syncNfseJson.notasNovas).toBe(1);
		expect(syncNfseJson.distribuicao.ultimoNsu).toBe(16);
		expect(chamadasUrls.some((u) => u.includes(`/contribuintes/DFe/0?cnpjConsulta=${CNPJ_TESTE}&lote=true`))).toBe(true);

		// Filtro ?modelo=nfse + detalhe analítico + situação cancelada pelo evento e101101 do ADN
		const listNfse = (await (await admin("/admin/painel/recebidas?modelo=nfse")).json()) as {
			itens: Array<{ id: string; modelo: string; chaveAcesso: string; situacao: string }>;
		};
		expect(listNfse.itens).toHaveLength(2);
		const itemAdn = listNfse.itens.find((i) => i.chaveAcesso === chaveNfseAdn);
		expect(itemAdn?.modelo).toBe("nfse");
		expect(itemAdn?.situacao).toBe("cancelada");

		const detNfse = (await (await admin(`/admin/painel/recebidas/${itemAdn?.id}`)).json()) as {
			nota: { modelo: string; situacao: string };
			analiticoNfse: { geral: { numero: string | null }; valores: { vLiq: number } } | null;
			eventos: Array<{ codigo: string; descricao: string | null }>;
		};
		expect(detNfse.nota.modelo).toBe("nfse");
		expect(detNfse.analiticoNfse?.geral.numero).toBe("88");
		expect(detNfse.analiticoNfse?.valores.vLiq).toBe(935);
		expect(detNfse.eventos.map((e) => e.codigo)).toContain("e101101");

		// GET /admin/distribuicao retorna cursores NF-e, CT-e e NFS-e
		const distGet = (await (await admin("/admin/distribuicao")).json()) as {
			distribuicoes: unknown[];
			distribuicoesCte: Array<{ ultimoNsu: number }>;
			distribuicoesNfse: Array<{ ultimoNsu: number }>;
		};
		expect(distGet.distribuicoesCte[0]?.ultimoNsu).toBe(10);
		expect(distGet.distribuicoesNfse[0]?.ultimoNsu).toBe(16);

		// Cron executa automaticamente CT-e e NFS-e quando nextAt venceu
		const cronRes = await executarAgendado(env, mockTransport, Date.now() + 3 * 60 * 60_000);
		expect(cronRes).not.toBeNull();
		expect(chamadasCte).toBe(2);
		expect(chamadasAdn).toBe(2);
	});

	it("roteia NFS-e emitida pelo titular para Notas emitidas, reclassifica antigas e cancela via ADN", async () => {
		const pfx = await pfxModerno();
		const formCert = new FormData();
		formCert.set("pfx", new Blob([pfx], { type: "application/x-pkcs12" }), "cert.p12");
		formCert.set("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: formCert })).status).toBe(200);

		const montarNfseEmitida = (chave: string, numero: string, tomadorCnpj: string) =>
			`<?xml version="1.0" encoding="utf-8"?>` +
			`<NFSe versao="1.00" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
			`<infNFSe Id="NFS${chave}">` +
			`<xLocEmi>Salvador</xLocEmi><xLocPrestacao>Salvador</xLocPrestacao><nNFSe>${numero}</nNFSe>` +
			`<cLocIncid>2927408</cLocIncid><xLocIncid>Salvador</xLocIncid><xTribNac>14.01.01 - Manutencao</xTribNac>` +
			`<verAplic>SefinNacional_1.4.0</verAplic><ambGer>2</ambGer><tpEmis>1</tpEmis><procEmi>1</procEmi>` +
			`<cStat>100</cStat><dhProc>2026-12-15T14:30:00-03:00</dhProc><nDFSe>987654</nDFSe>` +
			`<emit><CNPJ>${CNPJ_TESTE}</CNPJ><xNome>Titular Prestador SA</xNome><enderNac><xLgr>Av Tancredo Neves</xLgr><nro>500</nro><xBairro>Caminho das Arvores</xBairro><cMun>2927408</cMun><UF>BA</UF><CEP>41820021</CEP></enderNac></emit>` +
			`<valores><vBC>500.00</vBC><pAliqAplic>5.00</pAliqAplic><vISSQN>25.00</vISSQN><vTotalRet>0.00</vTotalRet><vLiq>500.00</vLiq></valores>` +
			`<DPS versao="1.00"><infDPS Id="DPS29274082${CNPJ_TESTE}009000000000000000${numero}">` +
			`<tpAmb>2</tpAmb><dhEmi>2026-12-15T14:29:00-03:00</dhEmi><verAplic>InterNF</verAplic><serie>900</serie><nDPS>${numero}</nDPS><dCompet>2026-12-15</dCompet><tpEmit>1</tpEmit><cLocEmi>2927408</cLocEmi>` +
			`<prest><CNPJ>${CNPJ_TESTE}</CNPJ><regTrib><opSimpNac>1</opSimpNac><regEspTrib>0</regEspTrib></regTrib></prest>` +
			`<toma><CNPJ>${tomadorCnpj}</CNPJ><xNome>Cliente Tomador Ltda</xNome></toma>` +
			`<serv><locPrest><cLocPrestacao>2927408</cLocPrestacao></locPrest><cServ><cTribNac>140101</cTribNac><xDescServ>Servico proprio</xDescServ></cServ></serv>` +
			`<valores><vServPrest><vServ>500.00</vServ></vServPrest></valores>` +
			`</infDPS></DPS></infNFSe></NFSe>`;

		// 1) Importação manual de NFS-e emitida pelo titular vai para Notas emitidas
		const chaveImp = `292740822${CNPJ_TESTE}000000000000226113757548551`;
		const xmlImp = montarNfseEmitida(chaveImp, "2", OUTRO_CNPJ);
		const lote1 = new FormData();
		lote1.append("xml", new File([xmlImp], "nfse-propria.xml"));
		const r1 = await admin("/admin/recebidas/importar", { method: "POST", body: lote1 });
		expect(r1.status).toBe(200);
		const j1 = (await r1.json()) as { importadas: number; itens: Array<{ status: string; id?: string }> };
		expect(j1.importadas).toBe(1);
		const emissaoId = j1.itens[0]?.id as string;

		expect(((await (await admin("/admin/painel/recebidas?modelo=nfse")).json()) as { itens: unknown[] }).itens).toHaveLength(0);
		const emList = (await (await admin("/admin/painel/emitidas?modelo=nfse")).json()) as {
			itens: Array<{ id: string; chaveAcesso: string; destinatario: { documento: string | null } | null }>;
		};
		expect(emList.itens).toHaveLength(1);
		expect(emList.itens[0]?.chaveAcesso).toBe(chaveImp);
		expect(emList.itens[0]?.destinatario?.documento).toBe(OUTRO_CNPJ);

		// Reimportar retorna ja_existia sem duplicar
		const loteDup = new FormData();
		loteDup.append("xml", new File([xmlImp], "nfse-propria.xml"));
		const jDup = (await (await admin("/admin/recebidas/importar", { method: "POST", body: loteDup })).json()) as { jaExistiam: number };
		expect(jDup.jaExistiam).toBe(1);

		// Detalhe em /admin/painel/emitidas/:id traz analiticoNfse e mantém analitico null; PDF funciona
		const det = (await (await admin(`/admin/painel/emitidas/${emissaoId}`)).json()) as {
			analitico: unknown;
			analiticoNfse: { geral: { numero: string | null }; valores: { vLiq: number } } | null;
			arquivos: Array<{ tipo: string; key: string }>;
		};
		expect(det.analitico).toBeNull();
		expect(det.analiticoNfse?.geral.numero).toBe("2");
		expect(det.analiticoNfse?.valores.vLiq).toBe(500);
		const arqNfse = det.arquivos.find((a) => a.tipo === "nfse");
		expect(arqNfse).toBeTruthy();
		const pdfEmit = await admin(`/admin/notas/pdf?key=${encodeURIComponent(arqNfse!.key)}`);
		expect(pdfEmit.status).toBe(200);
		expect(new TextDecoder().decode(new Uint8Array(await pdfEmit.arrayBuffer()).slice(0, 5))).toBe("%PDF-");

		// 2) Reclassificação automática de NFS-e emitida gravada erroneamente em `recebidas`
		const chaveLegada = `292740822${CNPJ_TESTE}000000000000326113757548552`;
		const xmlLegada = montarNfseEmitida(chaveLegada, "3", OUTRO_CNPJ);
		const keyLegada = `recebidas/homologacao/${chaveLegada}/nfse.xml`;
		await store.putDocument(env.DB, env.DOCS, {
			key: keyLegada,
			body: new TextEncoder().encode(xmlLegada).buffer as ArrayBuffer,
			contentType: "application/xml",
			meta: { tipo: "recebida_nfse", chaveAcesso: chaveLegada, ambiente: "homologacao" },
		});
		await recebidasBanco.salvarRecebida(
			env.DB,
			{ docId: CNPJ_TESTE, environment: "homologacao", accessKey: chaveLegada },
			{
				role: "terceiro",
				emitDoc: CNPJ_TESTE,
				emitName: "Titular Prestador SA",
				issuedAt: "2026-12-15T14:29:00-03:00",
				operation: "saida",
				value: 500,
				situation: "autorizada",
				xmlKey: keyLegada,
			},
			Date.now(),
		);
		expect(((await (await admin("/admin/painel/recebidas?modelo=nfse")).json()) as { itens: unknown[] }).itens).toHaveLength(0);
		const emAposReclass = (await (await admin("/admin/painel/emitidas?modelo=nfse")).json()) as { itens: Array<{ chaveAcesso: string }> };
		expect(emAposReclass.itens.map((i) => i.chaveAcesso)).toContain(chaveLegada);

		// 3) Sincronização ADN de NFS-e emitida + evento de cancelamento atualiza `emissions`
		const chaveAdnEmit = `292740822${CNPJ_TESTE}000000000000426113757548553`;
		const xmlAdnEmit = montarNfseEmitida(chaveAdnEmit, "4", OUTRO_CNPJ);
		const zipNfse = await gzipBase64(xmlAdnEmit);
		const xmlEvCanc =
			`<evento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">` +
			`<infEvento Id="EVT2"><chNFSe>${chaveAdnEmit}</chNFSe><dhEvento>2026-12-15T18:00:00-03:00</dhEvento>` +
			`<pedRegEvento><e101101><xDesc>Cancelamento de NFS-e</xDesc></e101101></pedRegEvento></infEvento></evento>`;
		const zipEvCanc = await gzipBase64(xmlEvCanc);

		const mockAdnTransport: Transport = {
			async transmit(req) {
				const tls = { protocol: "TLSv1.2", cipher: null, peerIssuer: null };
				if (req.url.includes("adn.producaorestrita.nfse.gov.br")) {
					const body = JSON.stringify({
						StatusProcessamento: "DOCUMENTOS_LOCALIZADOS",
						LoteDFe: [
							{ NSU: "20", TipoDocumento: "NFSE", ChaveAcesso: chaveAdnEmit, ArquivoXml: zipNfse },
							{ NSU: "21", TipoDocumento: "EVENTO", TipoEvento: "e101101", ChaveAcesso: chaveAdnEmit, ArquivoXml: zipEvCanc },
						],
					});
					return { status: 200, headers: { "content-type": "application/json" }, bodyB64: textoParaBase64(body), tls, ms: 5 };
				}
				throw new Error(`URL inesperada: ${req.url}`);
			},
		};
		app = createApp(() => mockAdnTransport);
		expect(
			(
				await admin("/admin/distribuicao/nfse", {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ambiente: "homologacao", uf: "BA", consultaAutomatica: false }),
				})
			).status,
		).toBe(200);
		expect(
			(
				await admin("/admin/distribuicao/nfse/sincronizar", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ambiente: "homologacao" }),
				})
			).status,
		).toBe(200);

		expect(((await (await admin("/admin/painel/recebidas?modelo=nfse")).json()) as { itens: unknown[] }).itens).toHaveLength(0);
		const emFinal = (await (await admin("/admin/painel/emitidas?modelo=nfse")).json()) as {
			itens: Array<{ chaveAcesso: string; situacao: string }>;
		};
		expect(emFinal.itens.find((i) => i.chaveAcesso === chaveAdnEmit)?.situacao).toBe("cancelada");
	});

	it("atualiza consultas /v1 (recebidas ?modelo=, /danfe em NFS-e, /distribuicao/:tipo, exportação e OpenAPI)", async () => {
		const pfx = await pfxModerno();
		const formCert = new FormData();
		formCert.set("pfx", new Blob([pfx], { type: "application/x-pkcs12" }), "cert.p12");
		formCert.set("password", SENHA_TESTE);
		expect((await admin("/admin/certificate", { method: "POST", body: formCert })).status).toBe(200);

		const chHomRes = await admin("/admin/chaves", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ nome: "Integração ERP", escopo: "homologacao" }),
		});
		const chFullRes = await admin("/admin/chaves", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ nome: "Integração Completa", escopo: "completo" }),
		});
		const apiHom = ((await chHomRes.json()) as { chave: { valor: string } }).chave.valor;
		const apiFull = ((await chFullRes.json()) as { chave: { valor: string } }).chave.valor;

		const chaveNfeRec = chaveDe(FORNECEDOR, "55", 201);
		const chaveCteRec = chaveDe(FORNECEDOR, "57", 202);
		const chaveNfseRec = `292740822${FORNECEDOR}000000000077726121234567891`;

		const xmlNfeRec = xmlNfeCompleta({ chave: chaveNfeRec, tpAmb: "2" });
		const xmlCteRec =
			`<cteProc xmlns="http://www.portalfiscal.inf.br/cte" versao="4.00"><CTe><infCte Id="CTe${chaveCteRec}" versao="4.00">` +
			`<ide><cUF>35</cUF><CFOP>6353</CFOP><natOp>TRANSPORTE</natOp><mod>57</mod><serie>3</serie><nCT>202</nCT><dhEmi>2026-12-15T10:00:00-03:00</dhEmi><tpAmb>2</tpAmb><modal>01</modal><tpServ>0</tpServ></ide>` +
			`<emit><CNPJ>${FORNECEDOR}</CNPJ><xNome>Transportadora Query SA</xNome><enderEmit><UF>SP</UF></enderEmit></emit>` +
			`<rem><CNPJ>${FORNECEDOR}</CNPJ><xNome>Remetente</xNome></rem>` +
			`<dest><CNPJ>${CNPJ_TESTE}</CNPJ><xNome>Destinatario</xNome><enderDest><UF>SP</UF></enderDest></dest>` +
			`<vPrest><vTPrest>180.00</vTPrest><vRec>180.00</vRec></vPrest>` +
			`<imp><ICMS><ICMS00><CST>00</CST><vBC>180.00</vBC><pICMS>12.00</pICMS><vICMS>21.60</vICMS></ICMS00></ICMS></imp>` +
			`</infCte></CTe><protCTe versao="4.00"><infProt><tpAmb>2</tpAmb><chCTe>${chaveCteRec}</chCTe><dhRecbto>2026-12-15T10:01:00-03:00</dhRecbto><nProt>135260000077777</nProt><cStat>100</cStat></infProt></protCTe></cteProc>`;
		const xmlNfseRec =
			`<?xml version="1.0" encoding="utf-8"?>` +
			`<NFSe versao="1.00" xmlns="http://www.sped.fazenda.gov.br/nfse">` +
			`<infNFSe Id="NFS${chaveNfseRec}">` +
			`<xLocEmi>Salvador</xLocEmi><xLocPrestacao>Salvador</xLocPrestacao><nNFSe>777</nNFSe>` +
			`<cLocIncid>2927408</cLocIncid><xLocIncid>Salvador</xLocIncid><xTribNac>14.01.01 - Manutencao</xTribNac>` +
			`<verAplic>SefinNacional_1.4.0</verAplic><ambGer>2</ambGer><tpEmis>1</tpEmis><procEmi>1</procEmi>` +
			`<cStat>100</cStat><dhProc>2026-12-15T14:30:00-03:00</dhProc><nDFSe>555444</nDFSe>` +
			`<emit><CNPJ>${FORNECEDOR}</CNPJ><xNome>Prestador Query Ltda</xNome><enderNac><xLgr>Av Tancredo Neves</xLgr><nro>500</nro><xBairro>Caminho das Arvores</xBairro><cMun>2927408</cMun><UF>BA</UF><CEP>41820021</CEP></enderNac></emit>` +
			`<valores><vBC>250.00</vBC><pAliqAplic>5.00</pAliqAplic><vISSQN>12.50</vISSQN><vTotalRet>0.00</vTotalRet><vLiq>250.00</vLiq></valores>` +
			`<DPS versao="1.00"><infDPS Id="DPS29274082${FORNECEDOR}009000000000000777">` +
			`<tpAmb>2</tpAmb><dhEmi>2026-12-15T14:29:00-03:00</dhEmi><verAplic>InterNF</verAplic><serie>900</serie><nDPS>777</nDPS><dCompet>2026-12-15</dCompet><tpEmit>1</tpEmit><cLocEmi>2927408</cLocEmi>` +
			`<prest><CNPJ>${FORNECEDOR}</CNPJ></prest>` +
			`<toma><CNPJ>${CNPJ_TESTE}</CNPJ><xNome>Tomador Teste SA</xNome></toma>` +
			`<serv><locPrest><cLocPrestacao>2927408</cLocPrestacao></locPrest><cServ><cTribNac>140101</cTribNac><xDescServ>Suporte</xDescServ></cServ></serv>` +
			`<valores><vServPrest><vServ>250.00</vServ></vServPrest></valores>` +
			`</infDPS></DPS></infNFSe></NFSe>`;

		const lote = new FormData();
		lote.append("xml", new File([xmlNfeRec], "nfe.xml"));
		lote.append("xml", new File([xmlCteRec], "cte.xml"));
		lote.append("xml", new File([xmlNfseRec], "nfse.xml"));
		expect((await admin("/admin/recebidas/importar", { method: "POST", body: lote })).status).toBe(200);

		const getV1 = (path: string, key = apiFull) =>
			app.request(ORIGIN + path, { headers: { authorization: `Bearer ${key}` } }, env);

		// /v1/nfe-recebidas preserva padrão só NF-e e aceita ?modelo=cte|nfse|todos
		const v1Padrao = (await (await getV1("/v1/nfe-recebidas")).json()) as { recebidas: Array<{ id: string; modelo: string }> };
		expect(v1Padrao.recebidas.map((r) => r.modelo)).toEqual(["nfe"]);

		const v1Cte = (await (await getV1("/v1/nfe-recebidas?modelo=cte")).json()) as { recebidas: Array<{ id: string; modelo: string }> };
		expect(v1Cte.recebidas.map((r) => r.modelo)).toEqual(["cte"]);

		const v1Nfse = (await (await getV1("/v1/nfe-recebidas?modelo=nfse")).json()) as { recebidas: Array<{ id: string; modelo: string; numero: number; serie: number }> };
		expect(v1Nfse.recebidas.map((r) => [r.modelo, r.serie, r.numero])).toEqual([["nfse", 900, 777]]);

		const v1Todos = (await (await getV1("/v1/nfe-recebidas?modelo=todos")).json()) as { recebidas: Array<{ modelo: string }> };
		expect(v1Todos.recebidas.map((r) => r.modelo).sort()).toEqual(["cte", "nfe", "nfse"]);

		expect((await getV1("/v1/nfe-recebidas?modelo=invalido")).status).toBe(400);

		// /v1/nfe-recebidas/:id/danfe gera DANFSe em PDF para NFS-e e devolve 409 para CT-e
		const pdfNfse = await getV1(`/v1/nfe-recebidas/${v1Nfse.recebidas[0]?.id}/danfe`);
		expect(pdfNfse.status).toBe(200);
		expect(new TextDecoder().decode(new Uint8Array(await pdfNfse.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
		expect((await getV1(`/v1/nfe-recebidas/${v1Cte.recebidas[0]?.id}/danfe`)).status).toBe(409);

		// /v1/distribuicao + POST /v1/distribuicao/:tipo/sincronizar
		const mockTransport: Transport = {
			async transmit(req) {
				const tls = { protocol: "TLSv1.2", cipher: null, peerIssuer: null };
				if (req.url.includes("cte.fazenda.gov.br")) {
					const body =
						`<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>` +
						`<cteDistDFeInteresseResponse xmlns="http://www.portalfiscal.inf.br/cte/wsdl/CTeDistribuicaoDFe"><cteDistDFeInteresseResult>` +
						`<retDistDFeInt xmlns="http://www.portalfiscal.inf.br/cte" versao="1.00"><cStat>137</cStat><xMotivo>Nenhum documento localizado</xMotivo><ultNSU>000000000000000</ultNSU><maxNSU>000000000000000</maxNSU></retDistDFeInt>` +
						`</cteDistDFeInteresseResult></cteDistDFeInteresseResponse></soap:Body></soap:Envelope>`;
					return { status: 200, headers: { "content-type": "application/soap+xml" }, bodyB64: textoParaBase64(body), tls, ms: 5 };
				}
				if (req.url.includes("adn.producaorestrita.nfse.gov.br")) {
					return {
						status: 200,
						headers: { "content-type": "application/json" },
						bodyB64: textoParaBase64(JSON.stringify({ StatusProcessamento: "NENHUM_DOCUMENTO_LOCALIZADO", LoteDFe: [] })),
						tls,
						ms: 5,
					};
				}
				throw new Error(`URL inesperada: ${req.url}`);
			},
		};
		app = createApp(() => mockTransport);

		expect((await admin("/admin/distribuicao/cte", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ambiente: "homologacao", uf: "SP", consultaAutomatica: false }) })).status).toBe(200);
		expect((await admin("/admin/distribuicao/nfse", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ambiente: "homologacao", uf: "BA", consultaAutomatica: false }) })).status).toBe(200);

		const v1Dist = (await (await getV1("/v1/distribuicao")).json()) as { distribuicoes: unknown[]; distribuicoesCte: unknown[]; distribuicoesNfse: unknown[] };
		expect(v1Dist.distribuicoesCte).toHaveLength(1);
		expect(v1Dist.distribuicoesNfse).toHaveLength(1);

		const syncCte = await app.request(
			ORIGIN + "/v1/distribuicao/cte/sincronizar",
			{ method: "POST", headers: { authorization: `Bearer ${apiHom}`, "content-type": "application/json" }, body: JSON.stringify({ ambiente: "homologacao" }) },
			env,
		);
		expect(syncCte.status).toBe(200);
		expect(((await syncCte.json()) as { consultou: boolean }).consultou).toBe(true);

		const syncProdBloq = await app.request(
			ORIGIN + "/v1/distribuicao/nfse/sincronizar",
			{ method: "POST", headers: { authorization: `Bearer ${apiHom}`, "content-type": "application/json" }, body: JSON.stringify({ ambiente: "producao" }) },
			env,
		);
		expect(syncProdBloq.status).toBe(403);

		// Exportação separa -nfe.xml, -cte.xml e -nfse.xml e corrige série/número na planilha Recebidas
		const expRes = await app.request(
			ORIGIN + "/v1/exportacoes",
			{
				method: "POST",
				headers: { authorization: `Bearer ${apiFull}`, "content-type": "application/json" },
				body: JSON.stringify({ ambiente: "homologacao", de: "2026-12-01", ate: "2026-12-31", incluir: ["recebidas"] }),
			},
			env,
		);
		expect(expRes.status).toBe(201);
		const exp = (await expRes.json()) as { situacao: string; partes: Array<{ url: string }>; planilha: { url: string } };
		expect(exp.situacao).toBe("pronta");

		const lerZip = async (buf: Uint8Array) => {
			const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
			const fim = buf.length - 22;
			const saida: Record<string, string> = {};
			let p = v.getUint32(fim + 16, true);
			for (let i = 0; i < v.getUint16(fim + 10, true); i++) {
				const [metodo, comp, tamNome, local] = [v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint16(p + 28, true), v.getUint32(p + 42, true)];
				const nome = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + tamNome));
				const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
				const corpo = buf.slice(inicio, inicio + comp);
				const dados = metodo === 8 ? await new Response(new Blob([corpo]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer() : corpo;
				saida[nome] = new TextDecoder().decode(dados);
				p += 46 + tamNome;
			}
			return saida;
		};

		const zipArq = await lerZip(new Uint8Array(await (await app.request(exp.partes[0]!.url, {}, env)).arrayBuffer()));
		expect(Object.keys(zipArq)).toEqual(
			expect.arrayContaining([`recebidas/${chaveNfeRec}-nfe.xml`, `recebidas/${chaveCteRec}-cte.xml`, `recebidas/${chaveNfseRec}-nfse.xml`]),
		);

		const xlsx = await lerZip(new Uint8Array(await (await app.request(exp.planilha.url, {}, env)).arrayBuffer()));
		expect(xlsx["xl/worksheets/sheet1.xml"]).toContain('<t xml:space="preserve">Documento</t>');
		expect(xlsx["xl/worksheets/sheet1.xml"]).toContain('<t xml:space="preserve">NFS-e</t>');
		expect(xlsx["xl/worksheets/sheet1.xml"]).toContain('<t xml:space="preserve">900</t>');
		expect(xlsx["xl/worksheets/sheet1.xml"]).toContain('<t xml:space="preserve">777</t>');
		expect(xlsx["xl/worksheets/sheet1.xml"]).not.toContain('<t xml:space="preserve">000</t>');

		// /v1/openapi.json e /admin/painel/resumo atualizados
		const spec = (await (await app.request(ORIGIN + "/v1/openapi.json", {}, env)).json()) as { info: { title: string }; paths: Record<string, unknown> };
		expect(spec.info.title).toBe("InterNF");
		expect(Object.keys(spec.paths)).toEqual(
			expect.arrayContaining(["/v1/nfse/{id}/danfse", "/v1/nfe/{id}/carta-correcao/{sequencia}/pdf", "/v1/distribuicao/{tipo}/sincronizar"]),
		);
		const resumoPainel = (await (await admin("/admin/painel/resumo")).json()) as { distribuicoesCte: unknown[]; distribuicoesNfse: unknown[] };
		expect(resumoPainel.distribuicoesCte).toHaveLength(1);
		expect(resumoPainel.distribuicoesNfse).toHaveLength(1);
	});
});
