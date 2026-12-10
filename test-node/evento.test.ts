import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { type Ambiente, nfseAmbiente } from "../src/fiscal/dados";
import { XmlDocument, XsdValidator } from "libxml2-wasm";
import { xmlRegisterFsInputProviders } from "libxml2-wasm/lib/nodejs.mjs";
import { afterAll, describe, expect, it } from "vitest";
import { signXml } from "../src/signer";
import { CNPJ_TESTE, certificadoTeste } from "../test/helpers";
import {
	CancelamentoInput,
	CancelamentoSubstituicaoInput,
	gzipBase64,
	lerRespostaEvento,
	montarPedidoCancelamento,
	montarPedidoCancelamentoSubstituicao,
} from "../src/nfse";

xmlRegisterFsInputProviders();
const SCHEMAS = path.join(import.meta.dirname, "../schemas/nfse");
const pastasTmp = new Map<string, string>();
function copiarDir(origem: string, destino: string): void {
	fs.mkdirSync(destino, { recursive: true });
	for (const item of fs.readdirSync(origem, { withFileTypes: true })) {
		const orig = path.join(origem, item.name);
		const dest = path.join(destino, item.name);
		if (item.isDirectory()) copiarDir(orig, dest);
		else fs.copyFileSync(orig, dest);
	}
}
function pastaEventos(nome: string): string {
	let pasta = pastasTmp.get(nome);
	if (!pasta) {
		pasta = fs.mkdtempSync(path.join(os.tmpdir(), `nfapi-ev-xsd-${nome}-`));
		copiarDir(path.join(SCHEMAS, nome), pasta);
		pastasTmp.set(nome, pasta);
	}
	return pasta;
}
afterAll(() => {
	for (const p of pastasTmp.values()) fs.rmSync(p, { recursive: true, force: true });
});
// Chave fictícia, montada com o CNPJ de teste.
const CHAVE = "35503082112223330001810000000000042261112345678907";
const CHAVE_SUBSTITUTA = "35503082112223330001810000000000043261112345678901";

function validar(xml: string, ambiente: Ambiente): string[] {
	const cfg = nfseAmbiente(ambiente);
	const arquivo = path.join(pastaEventos(cfg.schemas), `pedRegEvento_v${cfg.versao}.xsd`);
	const xsd = XmlDocument.fromBuffer(fs.readFileSync(arquivo), { url: pathToFileURL(arquivo).href });
	const validador = XsdValidator.fromDoc(xsd);
	const doc = XmlDocument.fromString(xml);
	try {
		validador.validate(doc);
		return [];
	} catch (err) {
		const detalhes = (err as { details?: { message: string }[] }).details;
		return detalhes?.map((d) => d.message.trim()) ?? [String(err)];
	} finally {
		doc.dispose();
		validador.dispose();
		xsd.dispose();
	}
}

const pedido = (ambiente: Ambiente) =>
	montarPedidoCancelamento(
		{ motivo: "erro_emissao", justificativa: "Nota de teste emitida por engano & cancelada" },
		{
			ambiente,
			autor: { tipo: "cnpj", numero: CNPJ_TESTE },
			chaveAcesso: CHAVE,
			versaoAplicativo: "NFapi-0.1.0",
			agora: new Date("2026-11-16T15:00:00Z"),
		},
	);

describe("pedido de cancelamento da NFS-e", () => {
	for (const ambiente of ["producao", "homologacao"] as const) {
		it(`é válido no XSD oficial de ${ambiente}, antes e depois de assinado pelo cofre`, () => {
			const { xml } = pedido(ambiente);
			expect(validar(xml, ambiente)).toEqual([]);

			const cert = certificadoTeste();
			const assinado = signXml({
				xml,
				tag: "infPedReg",
				profile: "rsa-sha256",
				privateKeyPem: cert.privateKeyPem,
				certificatePem: cert.certificatePem,
				holder: cert.holder,
				allowProduction: true,
			});
			expect(assinado.environment).toBe(ambiente);
			expect(validar(assinado.xml, ambiente)).toEqual([]);
		});
	}

	it("monta o Id com a chave e o código do evento, e escapa a justificativa", () => {
		const { xml, id } = pedido("producao");
		expect(id).toBe(`PRE${CHAVE}101101`);
		expect(id).toHaveLength(59);
		expect(xml).toContain(`<infPedReg Id="${id}"><tpAmb>1</tpAmb>`);
		expect(xml).toContain("<dhEvento>2026-11-16T12:00:00-03:00</dhEvento>");
		expect(xml).toContain(`<CNPJAutor>${CNPJ_TESTE}</CNPJAutor><chNFSe>${CHAVE}</chNFSe>`);
		expect(xml).toContain("<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo>");
		expect(xml).toContain("por engano &amp; cancelada</xMotivo>");
	});

	it("exige motivo conhecido e justificativa de 15 a 255 caracteres", () => {
		expect(CancelamentoInput.safeParse({ motivo: "outros", justificativa: "curta" }).success).toBe(false);
		expect(CancelamentoInput.safeParse({ motivo: "arrependimento", justificativa: "x".repeat(20) }).success).toBe(false);
		expect(CancelamentoInput.safeParse({ motivo: "servico_nao_prestado", justificativa: "x".repeat(256) }).success).toBe(false);
		expect(CancelamentoInput.safeParse({ motivo: "outros", justificativa: "Cancelamento a pedido do cliente" }).success).toBe(true);
	});

	it("lê a resposta do registro: evento registrado, rejeição e resposta inconclusiva", async () => {
		const evento = "<evento><infEvento Id=\"EVT1\"/></evento>";
		const ok = await lerRespostaEvento(201, JSON.stringify({ eventoXmlGZipB64: await gzipBase64(evento) }));
		expect(ok).toEqual({ tipo: "registrado", xml: evento });

		const recusa = await lerRespostaEvento(400, JSON.stringify({ erro: [{ codigo: "E0840", descricao: "Evento já registrado" }] }));
		expect(recusa).toMatchObject({ tipo: "rejeitada", rejeicoes: [{ codigo: "E0840" }] });

		expect((await lerRespostaEvento(503, "indisponível")).tipo).toBe("indefinida");
		expect((await lerRespostaEvento(201, "{}")).tipo).toBe("indefinida");
	});

	it("cancelamento por substituição (e105102) é válido no XSD oficial antes e depois de assinado", () => {
		for (const ambiente of ["producao", "homologacao"] as const) {
			const { xml, id } = montarPedidoCancelamentoSubstituicao(
				{
					motivo: "05",
					justificativa: "Nota substituída após rejeição cadastral pelo tomador",
					chaveSubstituta: CHAVE_SUBSTITUTA,
				},
				{
					ambiente,
					autor: { tipo: "cnpj", numero: CNPJ_TESTE },
					chaveAcesso: CHAVE,
					versaoAplicativo: "NFapi-0.11.2-1",
					agora: new Date("2026-11-16T15:00:00Z"),
				},
			);
			expect(id).toBe(`PRE${CHAVE}105102`);
			expect(validar(xml, ambiente)).toEqual([]);

			const cert = certificadoTeste();
			const assinado = signXml({
				xml,
				tag: "infPedReg",
				profile: "rsa-sha256",
				privateKeyPem: cert.privateKeyPem,
				certificatePem: cert.certificatePem,
				holder: cert.holder,
				allowProduction: true,
			});
			expect(validar(assinado.xml, ambiente)).toEqual([]);
		}

		expect(CancelamentoSubstituicaoInput.safeParse({ motivo: "05", chaveSubstituta: "curta" }).success).toBe(false);
		expect(CancelamentoSubstituicaoInput.safeParse({ motivo: "05", chaveSubstituta: CHAVE_SUBSTITUTA }).success).toBe(true);
	});
});
