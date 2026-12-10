# Changelog

Todas as mudanças relevantes deste projeto estão documentadas abaixo.

## [0.11.3] - 2026-12-10

### InterNF, Ambiente Nacional (CA), Contabilidade (Fase 1), Reforma Tributária 2027 (Fase 2), Documentação da API e NFS-e NT 009 v1.02

- **Identidade visual InterNF e nova tela de login:** adoção da marca **InterNF — Soluções e Tecnologia** com paleta laranja (claro/escuro), novo layout em duas colunas no `/setup` com status do serviço (`/health`) em tempo real, botão mostrar/ocultar segredo e indicador de Caps Lock.
- **Cadeias CA do Ambiente Nacional (NF-e):** inclusão dos certificados intermediários/raízes `ISRG Root YR/YE` e `AC SERPRO AR46` no bundle ICP-Brasil (`container/ca/`), corrigindo o erro `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` na manifestação do destinatário e na distribuição de DF-e.
- **Fase 1 Contábil (Relatórios, Planilha, Auditoria e Perfil Contador):**
  - Separação de **Saídas** e **Entradas** nos relatórios (`/v1/relatorios/notas` e `#relatorios`), além da leitura de retenções federais na NFS-e e totais de IBS, CBS e Imposto Seletivo (IS) na NF-e e NFS-e.
  - Novas abas analíticas de itens e tributação na planilha `.xlsx` de exportação.
  - Auditoria automática de quebras/lacunas de numeração por modelo e série.
  - Perfil **Contador (somente leitura)** via `ACCOUNTANT_SECRET` ou senha cifrada cadastrada pelo administrador no painel.
- **Fase 2 Reforma Tributária 2027 (NF-e/NFC-e RTC, Pagamento NT 2024.002 e NFS-e NT 009):**
  - NF-e e NFC-e: suporte a **Nota de Crédito** (`finNFe=5`, `tipoNotaCredito`) e **Nota de Débito** (`finNFe=6`, `tipoNotaDebito`), `municipioFatoGeradorIbs` (`<cMunFGIBS>`), `<vNFTot>` e campos de pagamento NT 2024.002 (`dataPagamento`, `transacional`, `cartao.cnpjRecebedor`, `cartao.idTerminal`).
  - NFS-e Padrão Nacional: suporte a `finalidade` (`finNFSe`), `chaveRejeitada` (`chNFSeRej`), `substituicao` (`<subst>`), grupo `<IBSCBS>` na DPS e **Cancelamento por Substituição (`e105102`)** via `POST /v1/nfse/:id/cancelar-substituicao`.
- **Documentação interativa da API (`/docs` e `#documentacao`):** central 100% local (compatível com CSP `script-src 'self'`, sem CDN), alimentada em tempo real por `GET /v1/openapi.json`, com guia rápido, busca e filtro por tag, explorador de schemas, snippets copiáveis (`cURL`, `JavaScript`, `Python`, `PHP`, `C#`), playground **Testar na hora**, tabela de códigos de erro e exportação de **Collection Postman v2.1** e `openapi.json`.
- **NFS-e Padrão Nacional NT 009 `v1.02` em Produção Restrita (`homologacao`):** atualização dos XSDs oficiais (`20261208`) e emissão dinâmica de `versao="1.02"` em homologação (mantendo `1.01` em produção) na DPS e nos eventos `e101101` e `e105102`, resolvendo a rejeição `E1235` em `TVerNFSe`.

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
