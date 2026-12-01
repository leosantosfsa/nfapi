export interface ChangelogEntry {
	versao: string;
	data: string;
	titulo: string;
	itens: readonly string[];
}

export const CHANGELOG: readonly ChangelogEntry[] = [
	{
		versao: "0.11.2-1",
		data: "2026-12-01",
		titulo: "Docker/Portainer, SEFAZ-BA, NFC-e BA, NFS-e Nacional, DANFSe v2.0, CC-e/DACCE e Atualização",
		itens: [
			"Runtime Docker / Portainer + Traefik: execução em Node.js 24 com SQLite local (WAL), armazenamento de documentos em disco (substituindo D1/R2), transporte mTLS nativo com cadeia ICP-Brasil, suporte a proxy reverso (PUBLIC_URL / TRUST_PROXY), agendador periódico interno e build multi-arch publicado no GHCR (ghcr.io/leosantosfsa/nfapi:latest).",
			"NF-e na Bahia (SEFAZ-BA): endpoints de homologação e produção da SEFAZ-BA (modelo 55), suporte ao campo autorizados (<autXML>) na emissão e inclusão automática do CNPJ da SEFAZ-BA (13937073000156) quando omitido (resolve rejeição cStat 486).",
			"NFC-e na Bahia (SVRS + QR Code v3): emissão de NFC-e (modelo 65) na Bahia via SVRS com URLs oficiais de QR Code v3 e consulta do ENCAT, além do <autXML> automático para a BA.",
			"NFS-e Padrão Nacional (NT 009): envio de <indDest>0</indDest> no XML da DPS em homologação (1.01-nt009), resolvendo a rejeição E1235 da SEFIN Nacional.",
			"DANFSe v2.0 em PDF: geração de PDF da NFS-e no layout oficial DANFSe v2.0 (cabeçalho com brasão e QR Code, quadros de Emitente, Tomador, Serviço, Tributação Municipal/Federal e Totais), rota GET /v1/nfse/:id/danfse e botão DANFSe (PDF) no painel.",
			"Carta de Correção Eletrônica (CC-e) e DACCE PDF: formulário para registrar CC-e direto no detalhe da NF-e no painel (POST /admin/notas/carta-correcao), geração de DACCE (PDF) (GET /v1/nfe/:id/carta-correcao/:sequencia/pdf) e botão de download no histórico de eventos da nota.",
			"Busca de versão e Changelog na tela de Atualização: suporte a versões com revisão (x.y.z-r), consulta direta ao canal do projeto (leosantosfsa/nfapi@main em modo Docker) com feedback imediato e exibição do histórico de alterações no painel.",
		],
	},
	{
		versao: "0.11.2",
		data: "Base",
		titulo: "Versão base do Cofre NFapi",
		itens: [
			"Base original do Cofre NFapi com emissão e gerenciamento de NF-e, NFC-e e NFS-e Padrão Nacional, distribuição DF-e, relatórios, exportações e painel administrativo /setup.",
		],
	},
];
