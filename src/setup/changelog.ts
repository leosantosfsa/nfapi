export interface ChangelogEntry {
	versao: string;
	data: string;
	titulo: string;
	itens: readonly string[];
}

export const CHANGELOG: readonly ChangelogEntry[] = [
	{
		versao: "0.11.3",
		data: "2026-12-10",
		titulo: "InterNF, Cadeias CA, Fase 1 Contábil, Fase 2 RTC 2027, Documentação /docs e NFS-e v1.02",
		itens: [
			"Identidade visual InterNF e nova tela de login em duas colunas com status online em tempo real, alternar visibilidade do segredo e aviso de Caps Lock.",
			"Cadeias CA ISRG Root YR/YE e AC SERPRO AR46 incluídas no bundle de confiança, corrigindo UNABLE_TO_GET_ISSUER_CERT_LOCALLY na manifestação e distribuição DF-e.",
			"Fase 1 Contábil: separação de NF-e Entrada/Saída nos relatórios, retenções federais na NFS-e, totais IBS/CBS/IS, novas abas analíticas na planilha .xlsx, auditoria de lacunas de numeração e perfil Contador (somente leitura).",
			"Fase 2 Reforma Tributária 2027: Nota de Crédito/Débito (finNFe 5/6), cMunFGIBS, vNFTot e campos de pagamento NT 2024.002 na NF-e/NFC-e; IBSCBS, substituição e evento e105102 (POST /v1/nfse/:id/cancelar-substituicao) na NFS-e.",
			"Documentação interativa da API no painel (#documentacao) e em /docs: busca por rotas, explorador de schemas, snippets (cURL, JS, Python, PHP, C#), Testar na hora e download da Collection Postman v2.1.",
			"NFS-e Nacional (Produção Restrita / homologação): atualização para os XSDs NT 009 v1.02 (20261208) e envio dinâmico de versao=\"1.02\" em homologação, resolvendo a rejeição E1235.",
		],
	},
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
