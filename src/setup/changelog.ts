export interface ChangelogEntry {
	versao: string;
	data: string;
	titulo: string;
	itens: readonly string[];
}

export const CHANGELOG: readonly ChangelogEntry[] = [
	{
		versao: "0.11.5",
		data: "2026-12-16",
		titulo: "DF-e automático de CT-e e NFS-e ADN, Importação XML, Visualizador Analítico, Regime Tributário e APIs /v1",
		itens: [
			"Visão Geral responsiva para mobile e Regime Tributário da empresa: ajustes no layout móvel em #visao-geral e configuração de MEI, Simples Nacional (anexo e alíquota efetiva), Lucro Presumido e Lucro Real em #configuracao, integrada ao Backup & Restore.",
			"Visualizador analítico estilo Portal NF-e em Emitidas e Recebidas: leitura completa de itens, CFOP, CST/CSOSN, impostos clássicos, Reforma Tributária (IBS/CBS/IS), retenções e enquadramento por regime para NF-e, NFC-e, CT-e e NFS-e Nacional.",
			"Importação manual e em lote de XMLs (/admin/recebidas/importar e tools/importar-xml.mjs): histórico completo de NF-e (nfeProc, resNFe, procEventoNFe, resEvento), CT-e (cteProc, procEventoCTe) e NFS-e Nacional, com validação pelo CNPJ do certificado e roteamento/reclassificação automática de NFS-es emitidas pelo próprio titular para Notas emitidas.",
			"Busca automática DF-e de CT-e e NFS-e Nacional (ADN): sincronização via cron e manual para CTeDistribuicaoDFe (mTLS SOAP 1.2) e ADN /contribuintes/DFe/{NSU} (GZip/Base64 e eventos de cancelamento), cursores independentes, DANFSe em PDF para recebidas e cartões dedicados na aba DF-e.",
			"Atualização das APIs /v1, exportação contábil e OpenAPI: parâmetro ?modelo= em GET /v1/nfe-recebidas (padrão nfe preservado), DANFSe em /v1/nfe-recebidas/:id/danfe, cursores extras em /v1/distribuicao e /admin/painel/resumo, POST /v1/distribuicao/:tipo/sincronizar, correção da exportação XLSX/ZIP para CT-e e NFS-e e contrato OpenAPI atualizado (DANFSe e DACCE PDF).",
		],
	},
	{
		versao: "0.11.4",
		data: "2026-12-15",
		titulo: "Material Design 3 responsivo, Backup & Restore criptografado e Configuração em abas",
		itens: [
			"Visual Material Design 3 responsivo e alternador de tema: superfícies tonais quentes nos modos claro e escuro, botões em pílula, alternador manual sincronizado entre login, /setup e /docs e barra de navegação inferior no mobile.",
			"Backup & Restore completo criptografado: exportação portátil .internf (AES-256-GCM + SHA-256) com re-cifragem automática do certificado para qualquer VAULT_SECRET, restauração em 2 etapas (prévia + confirmação RESTAURAR) e rotina diária automática com retenção em Docker/Portainer.",
			"Tela de Configuração organizada em abas: 5 categorias dedicadas (Certificado e Ambiente, Emissão e Logotipo, Notas Recebidas DF-e, Acessos e Backup/Restauração) com navegação por teclado e rolagem móvel.",
		],
	},
	{
		versao: "0.11.3",
		data: "2026-12-10",
		titulo: "InterNF, Cadeias CA, Relatórios Contábeis, Reforma Tributária 2027, Documentação /docs e NFS-e v1.02",
		itens: [
			"Identidade visual InterNF e nova tela de login em duas colunas com status online em tempo real, alternar visibilidade do segredo e aviso de Caps Lock.",
			"Cadeias CA ISRG Root YR/YE e AC SERPRO AR46 incluídas no bundle de confiança, corrigindo UNABLE_TO_GET_ISSUER_CERT_LOCALLY na manifestação e distribuição DF-e.",
			"Relatórios contábeis e planilha analítica: separação de NF-e Entrada/Saída nos relatórios, retenções federais na NFS-e, consolidação de IBS/CBS/IS e novas abas analíticas na planilha .xlsx.",
			"Auditoria de numeração e perfil Contador: verificação automática de quebras de sequência por série e acesso somente leitura para a contabilidade (ACCOUNTANT_SECRET ou senha cifrada no painel).",
			"Reforma Tributária 2027 na NF-e/NFC-e e pagamentos NT 2024.002: Nota de Crédito/Débito (finNFe 5/6), cMunFGIBS, vNFTot e dados transacionais de pagamento (dPag, CNPJPag, UFPag, CNPJReceb, idTermPag).",
			"NFS-e Nacional NT 009 v1.02, IBSCBS e substituição: atualização dos XSDs de homologação (20261208) com versao=\"1.02\" dinâmica (resolvendo E1235), grupo IBSCBS e cancelamento por substituição (evento e105102).",
			"Documentação interativa da API no painel (#documentacao) e em /docs: busca por rotas, explorador de schemas, snippets (cURL, JS, Python, PHP, C#), Testar na hora e download da Collection Postman v2.1.",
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
