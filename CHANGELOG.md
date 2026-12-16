# Changelog

Todas as mudanças relevantes deste projeto estão documentadas abaixo.

## [0.11.5] - 2026-12-16

### DF-e automático de CT-e e NFS-e Nacional (ADN), Importação XML em lote, Visualizador Analítico, Regime Tributário e APIs /v1

- **Visão Geral responsiva para mobile e Regime Tributário da empresa:** ajustes de layout mobile em `/setup#visao-geral` e configuração do regime tributário (**MEI**, **Simples Nacional** com anexo e alíquota efetiva, **Lucro Presumido** e **Lucro Real**) em `/setup#configuracao`, preservada no Backup & Restore.
- **Visualizador analítico estilo Portal NF-e (Emitidas e Recebidas):** detalhamento completo de itens, CFOP, CST/CSOSN, impostos clássicos, Reforma Tributária (IBS/CBS/IS), retenções e análise por regime tributário para **NF-e**, **NFC-e**, **CT-e** e **NFS-e Nacional** em `/setup#recebidas` e `/setup#emitidas`.
- **Importação manual e em lote de XMLs (`POST /admin/recebidas/importar` e `tools/importar-xml.mjs`):** suporte ao histórico completo de **NF-e** (`nfeProc`, `resNFe`, `procEventoNFe`, `resEvento`), **CT-e / CT-e OS** (`cteProc`, `procEventoCTe`) e **NFS-e Nacional** (`NFSe` / `CompNFSe`), com validação estrita pelo CNPJ do certificado instalado e roteamento/reclassificação automática de NFS-es emitidas pelo próprio titular para **Notas emitidas**.
- **Busca automática DF-e de CT-e e NFS-e Nacional (ADN):** sincronização automática via cron e sob demanda para **CT-e** (`CTeDistribuicaoDFe` SOAP 1.2 mTLS) e **NFS-e Nacional** (`ADN /contribuintes/DFe/{NSU}` com decodificação GZip/Base64 e eventos de cancelamento), com cursores independentes salvos em `settings`, DANFSe em PDF para NFS-e recebidas e configuração dedicada na aba **DF-e**.
- **Atualização das APIs `/v1/*`, exportação contábil e OpenAPI:** suporte a `?modelo=nfe|cte|nfse|todos` em `GET /v1/nfe-recebidas` (padrão `nfe` mantido), DANFSe em `GET /v1/nfe-recebidas/:id/danfe`, `distribuicoesCte` e `distribuicoesNfse` em `GET /v1/distribuicao` e `/admin/painel/resumo`, nova rota `POST /v1/distribuicao/:tipo/sincronizar`, correção de série/número/sufixos de CT-e e NFS-e na exportação ZIP/XLSX e sincronização completa de `/v1/openapi.json` e `docs/openapi.json` (incluindo DANFSe e DACCE PDF).

## [0.11.4] - 2026-12-15

### Material Design 3 responsivo, Tema Claro/Escuro, Backup & Restore criptografado e Configuração em abas

- **Visual Material Design 3 responsivo e alternador de tema:** superfícies tonais quentes derivadas do laranja InterNF nos modos claro e escuro, botões em pílula, campos *outlined*, Navigation Drawer lateral, *Side Sheet* deslizante, alternador manual de tema sincronizado entre login, `/setup` e `/docs` e barra de navegação inferior no mobile.
- **Backup & Restore completo criptografado e rotação automática:** exportação portátil em `.internf` (`AES-256-GCM` + `PBKDF2` + `GZip` + integridade SHA-256) com re-cifragem automática do certificado A1 e do gatilho de build para qualquer `VAULT_SECRET`, restauração segura em 2 etapas (prévia + confirmação `RESTAURAR`) e backups automáticos diários em disco no Docker/Portainer (`BACKUP_PASSWORD` e `BACKUP_RETENTION_DAYS`).
- **Tela de Configuração organizada em abas:** refatoração de `/setup#configuracao` em 5 abas (*Certificado e Ambiente*, *Emissão e Logotipo*, *Notas Recebidas (DF-e)*, *Acessos* e *Backup e Restauração*) com rolagem fluida no mobile e navegação por teclado.

## [0.11.3] - 2026-12-10

### InterNF, Cadeias CA, Relatórios Contábeis, Reforma Tributária 2027, Documentação /docs e NFS-e v1.02

- **Identidade visual InterNF e nova tela de login:** adoção da marca **InterNF — Soluções e Tecnologia** com paleta laranja (claro/escuro), novo layout em duas colunas no `/setup` com status do serviço (`/health`) em tempo real, botão mostrar/ocultar segredo e indicador de Caps Lock.
- **Cadeias CA do Ambiente Nacional (NF-e):** inclusão dos certificados intermediários/raízes `ISRG Root YR/YE` e `AC SERPRO AR46` no bundle ICP-Brasil (`container/ca/`), corrigindo o erro `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` na manifestação do destinatário e na distribuição de DF-e.
- **Relatórios contábeis e planilha analítica:** separação de **Saídas** e **Entradas** nos relatórios (`/v1/relatorios/notas` e `#relatorios`), leitura de retenções federais na NFS-e, totais de IBS, CBS e Imposto Seletivo (IS) na NF-e e NFS-e e novas abas analíticas de itens e tributação na planilha `.xlsx` de exportação.
- **Auditoria de numeração e perfil Contador:** auditoria automática de quebras/lacunas de numeração por modelo e série e criação do perfil **Contador (somente leitura)** via `ACCOUNTANT_SECRET` ou senha cifrada cadastrada pelo administrador no painel.
- **Reforma Tributária 2027 na NF-e/NFC-e e pagamentos (NT 2025.002-RTC e NT 2024.002):** suporte a **Nota de Crédito** (`finNFe=5`, `tipoNotaCredito`) e **Nota de Débito** (`finNFe=6`, `tipoNotaDebito`), `municipioFatoGeradorIbs` (`<cMunFGIBS>`), `<vNFTot>` e campos de pagamento NT 2024.002 (`dataPagamento`, `transacional`, `cartao.cnpjRecebedor`, `cartao.idTerminal`).
- **NFS-e Padrão Nacional (NT 009 `v1.02`, IBSCBS e substituição `e105102`):** atualização dos XSDs de Produção Restrita (`20261208`) e emissão dinâmica de `versao="1.02"` em homologação (resolvendo a rejeição `E1235` em `TVerNFSe`), além de suporte a `finalidade`, `chaveRejeitada`, `substituicao`, grupo `<IBSCBS>` e **Cancelamento por Substituição** (`POST /v1/nfse/:id/cancelar-substituicao`).
- **Documentação interativa da API (`/docs` e `#documentacao`):** central 100% local (compatível com CSP `script-src 'self'`, sem CDN), alimentada em tempo real por `GET /v1/openapi.json`, com guia rápido, busca e filtro por tag, explorador de schemas, snippets copiáveis (`cURL`, `JavaScript`, `Python`, `PHP`, `C#`), playground **Testar na hora**, tabela de códigos de erro e exportação de **Collection Postman v2.1** e `openapi.json`.

## [0.11.2-1] - 2026-12-01

### Docker/Portainer, SEFAZ-BA, NFC-e BA, NFS-e Nacional, DANFSe v2.0, CC-e/DACCE e Atualização

- **Runtime Docker / Portainer + Traefik:** execução em Node.js 24 com SQLite local (WAL), armazenamento de documentos em disco (substituindo D1/R2), transporte mTLS nativo com cadeia ICP-Brasil, suporte a proxy reverso (`PUBLIC_URL` / `TRUST_PROXY`), agendador periódico interno e build multi-arch publicado no GHCR (`ghcr.io/leosantosfsa/nfapi:latest`).
- **NF-e na Bahia (SEFAZ-BA):** endpoints de homologação e produção da SEFAZ-BA (modelo 55), suporte ao campo `autorizados` (`<autXML>`) na emissão e inclusão automática do CNPJ da SEFAZ-BA (`13937073000156`) quando omitido (resolve rejeição `cStat 486`).
- **NFC-e na Bahia (SVRS + QR Code v3):** emissão de NFC-e (modelo 65) na Bahia via SVRS com URLs oficiais de QR Code v3 e consulta do ENCAT, além do `<autXML>` automático para a BA.
- **NFS-e Padrão Nacional (NT 009):** envio de `<indDest>0</indDest>` no XML da DPS em homologação (`1.01-nt009`), resolvendo a rejeição `E1235` da SEFIN Nacional.
- **DANFSe v2.0 em PDF:** geração de PDF da NFS-e no layout oficial DANFSe v2.0 (cabeçalho com brasão e QR Code, quadros de Emitente, Tomador, Serviço, Tributação Municipal/Federal e Totais), rota `GET /v1/nfse/:id/danfse` e botão **DANFSe (PDF)** no painel.
- **Carta de Correção Eletrônica (CC-e) e DACCE PDF:** formulário para registrar CC-e direto no detalhe da NF-e no painel (`POST /admin/notas/carta-correcao`), geração de **DACCE (PDF)** (`GET /v1/nfe/:id/carta-correcao/:sequencia/pdf`) e botão de download no histórico de eventos da nota.
- **Busca de versão e Changelog na tela de Atualização:** suporte a versões com revisão (`x.y.z-r`), consulta direta ao canal do projeto (`leosantosfsa/nfapi@main` em modo Docker) com feedback imediato e exibição do histórico de alterações no painel.

## [0.11.2] - Base

### Versão base do Cofre NFapi

- Base original do Cofre NFapi com emissão e gerenciamento de NF-e, NFC-e e NFS-e Padrão Nacional, distribuição DF-e, relatórios, exportações e painel administrativo `/setup`.
