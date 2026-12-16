# Cofre NFapi · InterNF

**Versão atual:** `v0.11.5` · [Histórico de alterações (CHANGELOG)](CHANGELOG.md)

O **Cofre NFapi (InterNF)** é um emissor próprio de notas fiscais eletrônicas (**NF-e**, **NFC-e** e **NFS-e Padrão Nacional**): guarda o certificado digital A1 cifrado, expõe a API REST (`/v1/...`) para os seus sistemas, monta e assina os XML, transmite por mTLS diretamente ao governo (SEFAZ, Ambiente Nacional e SEFIN Nacional) e arquiva os documentos — sem serviços intermediários.

> **Créditos ao autor original:** este projeto foi originalmente criado pela [**Quevenapp**](https://github.com/Quevenapp/nfapi) ([site oficial de instalação](https://nfapi.queven.app/instalar), licença MIT). Este repositório ([`leosantosfsa/nfapi`](https://github.com/leosantosfsa/nfapi)) mantém a base original (`v0.11.2`) compatível com Cloudflare Workers e adiciona a adaptação completa para **Docker / Portainer + Traefik**, visual **Material Design 3** com identidade **InterNF**, **Backup & Restore criptografado**, suporte fiscal à **Bahia (NF-e e NFC-e)**, **relatórios contábeis analíticos e perfil Contador**, **adequações à Reforma Tributária 2027**, **NFS-e NT 009 `v1.02`**, **DANFSe v2.0 em PDF**, **CC-e + DACCE em PDF** e **Documentação interativa da API (`/docs`)**.

---

## Novidades da versão `v0.11.5`

- **Visão Geral mobile e Regime Tributário da empresa:** ajustes de layout responsivo em `/setup#visao-geral` e configuração tributária (**MEI**, **Simples Nacional**, **Lucro Presumido** e **Lucro Real**) em `/setup#configuracao`, preservada no Backup & Restore.
- **Visualizador analítico completo (Emitidas e Recebidas):** detalhamento estilo Portal NF-e de itens, CFOP, CST/CSOSN, tributos clássicos, IBS/CBS/IS e retenções para **NF-e**, **NFC-e**, **CT-e** e **NFS-e Nacional**.
- **Importação manual/em lote de XMLs (`tools/importar-xml.mjs` e `/setup#recebidas`):** histórico completo de NF-e, CT-e e NFS-e Nacional com validação por CNPJ e roteamento automático de NFS-es emitidas pelo próprio titular para **Notas emitidas**.
- **Busca automática DF-e de CT-e e NFS-e Nacional (ADN):** sincronização agendada e manual para `CTeDistribuicaoDFe` e `ADN /contribuintes/DFe/{NSU}`, DANFSe em PDF em recebidas e cartões próprios na aba **DF-e**.
- **APIs `/v1/*`, exportação contábil e OpenAPI atualizados:** filtro `?modelo=` em `GET /v1/nfe-recebidas`, `POST /v1/distribuicao/:tipo/sincronizar`, correção de séries/números de CT-e e NFS-e na exportação ZIP/XLSX e contrato OpenAPI atualizado.

<details>
<summary>Resumo das edições anteriores (v0.11.4, v0.11.3 e v0.11.2-1)</summary>

#### `v0.11.4` (2026-12-15)

- **Visual Material Design 3 responsivo e alternador de tema:** superfícies tonais quentes derivadas do laranja **InterNF** nos modos claro e escuro, botões em pílula, campos *outlined*, *Side Sheet* deslizante, alternador manual de tema compartilhado entre login, `/setup` e `/docs` e barra de navegação inferior no mobile.
- **Backup & Restore completo criptografado e rotação automática:** exportação portátil em arquivo `.internf` (`AES-256-GCM` + `PBKDF2` + `GZip` + integridade SHA-256) que re-cifra o certificado A1 e o gatilho de build para qualquer `VAULT_SECRET`, restauração em 2 etapas (prévia + confirmação `RESTAURAR`) e rotina diária automática em disco no Docker/Portainer (`BACKUP_PASSWORD` e `BACKUP_RETENTION_DAYS`).
- **Tela de Configuração organizada em abas:** refatoração de `/setup#configuracao` em 5 abas (*Certificado e Ambiente*, *Emissão e Logotipo*, *Notas Recebidas (DF-e)*, *Acessos* e *Backup e Restauração*) com rolagem fluida no mobile e navegação por teclado.

#### `v0.11.3` (2026-12-10)

- **Identidade visual InterNF e nova tela de login:** marca **InterNF — Soluções e Tecnologia** com paleta laranja (modos claro e escuro), tela de entrada em duas colunas com status do serviço em tempo real (`/health`), botão para exibir/ocultar o segredo e aviso de Caps Lock ativado.
- **Manifestação e Distribuição DF-e (cadeias CA):** inclusão das cadeias `ISRG Root YR/YE` e `AC SERPRO AR46` no bundle `container/ca/`, eliminando o erro `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` ao comunicar com o Ambiente Nacional da NF-e.
- **Relatórios contábeis e planilha analítica:** separação entre **Entradas** (`tpNF=0`) e **Saídas** (`tpNF=1`) nos relatórios (`/v1/relatorios/notas` e painel), leitura de retenções federais na NFS-e, consolidação de **IBS, CBS e Imposto Seletivo (IS)** e novas abas analíticas de itens e tributação na planilha `.xlsx` de exportação.
- **Auditoria de numeração e perfil Contador:** verificação automática de quebras e lacunas de numeração por modelo/série e criação do perfil **Contador (somente leitura)** via `ACCOUNTANT_SECRET` ou senha cifrada no painel, liberando consulta de notas, relatórios e exportações sem acesso às chaves de API ou emissão.
- **Reforma Tributária 2027 na NF-e/NFC-e e pagamentos (NT 2025.002-RTC e NT 2024.002):** suporte a **Nota de Crédito** (`finNFe=5`, `tipoNotaCredito`) e **Nota de Débito** (`finNFe=6`, `tipoNotaDebito`), município do fato gerador de IBS (`municipioFatoGeradorIbs` / `<cMunFGIBS>`), `<vNFTot>` e dados transacionais de pagamento (`dataPagamento`, `transacional`, `cartao.cnpjRecebedor`, `cartao.idTerminal`).
- **NFS-e Nacional (NT 009 `v1.02`, IBSCBS e substituição `e105102`):** atualização dos XSDs de Produção Restrita (`20261208`) com envio dinâmico de `versao="1.02"` em homologação (resolvendo a rejeição `E1235` em `TVerNFSe`), suporte a `finalidade`, `chaveRejeitada`, `substituicao`, grupo `<IBSCBS>` e **Cancelamento por Substituição (`POST /v1/nfse/:id/cancelar-substituicao`)**.
- **Documentação interativa da API (`/docs` e `#documentacao`):** central 100% local (sem CDN, compatível com a CSP `script-src 'self'`), alimentada por `GET /v1/openapi.json`, com guia rápido de integração, busca/filtro por tag, explorador de schemas, snippets prontos (**cURL**, **JavaScript**, **Python**, **PHP** e **C#**), playground **Testar na hora**, tabela de códigos de erro e download da **Collection Postman v2.1**.

#### `v0.11.2-1` (2026-12-01)

- **Docker / Portainer + Traefik (self-hosted):** execução em container único **Node.js 24** com SQLite local (WAL), armazenamento de arquivos em disco, transporte **mTLS nativo** com a cadeia ICP-Brasil, suporte a proxy reverso (`PUBLIC_URL` / `TRUST_PROXY`), agendador periódico interno (a cada 5 minutos) e imagem multi-arch (`amd64` e `arm64`) em `ghcr.io/leosantosfsa/nfapi:latest`.
- **NF-e na Bahia (SEFAZ-BA):** endpoints de homologação e produção da SEFAZ-BA (modelo 55), suporte ao campo `autorizados` (`<autXML>`) na emissão e inclusão automática do CNPJ da SEFAZ-BA (`13937073000156`) quando omitido (evita a rejeição `cStat 486`).
- **NFC-e na Bahia (SVRS + QR Code v3):** emissão de NFC-e (modelo 65) para a BA via SVRS com as URLs oficiais ENCAT de QR Code v3 e consulta, além do `<autXML>` automático.
- **DANFSe v2.0 em PDF:** geração sob demanda do PDF oficial da NFS-e (`GET /v1/nfse/:id/danfse`) e visualização direta pelo botão **DANFSe (PDF)** no painel.
- **Carta de Correção (CC-e) e DACCE em PDF:** formulário de registro de CC-e direto no detalhe da NF-e no painel (`/setup`), geração de **DACCE (PDF)** (`GET /v1/nfe/:id/carta-correcao/:sequencia/pdf`) e botão de download no histórico de eventos.
- **Tela de Atualização com busca de versão e Changelog:** comparação com sufixo de revisão (`x.y.z-r`), consulta direta ao canal `leosantosfsa/nfapi@main` em modo Docker e histórico integrado em `/setup#atualizacao`.

</details>

---

## Modos de execução e instalação

### Modo 1 — Docker / Portainer + Traefik (self-hosted)

Não exige conta paga na Cloudflare: tudo roda em um único container Node.js 24 com volume persistente. Veja o guia completo em [PORTAINER.md](PORTAINER.md).

| Recurso | Para quê |
|---|---|
| Servidor HTTP Node.js 24 (`dist/server.mjs`) | API de emissão (`/v1/...`), painel (`/setup`) e agendador periódico |
| Transporte mTLS nativo | Conexão direta com SEFAZ e SEFIN Nacional usando a cadeia ICP-Brasil em `container/ca/` |
| SQLite local (`/data/nfapi.sqlite`, modo WAL) | Certificado cifrado, chaves de API, emissões, numeração, auditoria e índice dos documentos |
| Disco local (`/data/docs`) | XML autorizados, eventos, logotipo, exportações e diário de transmissões |

Resumo para subir no **Portainer**:

1. Gere o segredo mestre (`VAULT_SECRET`, mínimo 32 caracteres):
   ```bash
   openssl rand -hex 32
   ```
   Ele cifra o certificado A1 e é a senha de acesso ao painel `/setup`. Se for perdido, será necessário reinstalar o certificado.
2. Crie uma stack usando [`portainer-stack.yml`](portainer-stack.yml) (imagem `ghcr.io/leosantosfsa/nfapi:latest` + labels Traefik) ou [`docker-compose.yml`](docker-compose.yml) (build local expondo a porta `8080`).
3. Configure as variáveis principais:
   - `VAULT_SECRET`: segredo gerado acima;
   - `NFAPI_HOST`: domínio HTTPS configurado no Traefik (ex.: `nfapi.suaempresa.com.br`);
   - `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT`, `TRAEFIK_CERTRESOLVER` (opcionais, padrões `traefik`, `websecure`, `letsencrypt`);
   - `NFAPI_UPDATE_REPO` e `NFAPI_UPDATE_REF` (opcionais, padrões `leosantosfsa/nfapi` e `main`).
4. Acesse `https://<seu-dominio>/setup`, entre com o `VAULT_SECRET`, envie o certificado A1 (`.pfx`), rode o **teste de conexão**, cadastre as **séries** de NF-e/NFC-e e crie uma **Chave de API**.

### Modo 2 — Cloudflare Workers (original)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Quevenapp/nfapi/tree/main/vault)

O passo a passo completo do modo Cloudflare original, com gerador do segredo, está em **<https://nfapi.queven.app/instalar>**.

| Recurso | Para quê |
|---|---|
| Worker `nfapi-cofre` | A API de emissão (`/v1/...`) e o painel do emitente (`/setup`) |
| Container | Conexão mTLS com o governo (os servidores das SEFAZ usam certificados ICP-Brasil, que o Workers sozinho não aceita) |
| Banco D1 `nfapi-cofre` | Certificado cifrado, chaves de API, emissões, numeração, auditoria e índice dos documentos |
| Bucket R2 `nfapi-cofre-docs` | XML autorizados, eventos e o diário de transmissões |

> O Container na Cloudflare exige o plano **Workers Paid** (US$ 5/mês). Ao fazer o deploy pelo botão, preencha `VAULT_SECRET`, deixe **Proteger com Cloudflare Access** desligado e, no painel `/setup`, configure certificado, séries, chaves de API e o gatilho de atualização.

Em qualquer modo, a produção começa **bloqueada**: o cofre só emite em homologação até você liberar no painel.

---

## Painel (`/setup`)

O painel é a tela de trabalho e configuração do emitente:

- **Visão geral:** notas do período por modelo e situação, valor autorizado por dia, notas recebidas e alertas (certificado perto de vencer, notas sem resposta, NFC-e em contingência, consulta bloqueada, versão nova).
- **Notas emitidas:** filtros por período, modelo, situação e ambiente, além de busca por número, chave de acesso, referência, nome ou documento do destinatário. Cada nota exibe os dados completos, retornos do governo, download de arquivos (**XML**, eventos, **DANFE**, **DANFCE**, **DANFSe v2.0** e **DACCE em PDF**), **registro de Carta de Correção (CC-e)** direto no detalhe da NF-e e cancelamento.
- **Relatórios e exportação:** totais do período separados em Saídas/Entradas e por modelo, impostos (incluindo retenções NFS-e e IBS/CBS/IS), agrupamentos por CFOP, natureza, destinatário e fornecedor, auditoria de lacunas de numeração e exportação em ZIP dos XML com planilha `.xlsx` multi-abas para o contador.
- **Notas recebidas:** status da distribuição DF-e no Ambiente Nacional, listagem filtrável, histórico de eventos/manifestações, XML/DANFE completo e manifestação do destinatário.
- **Configuração (em abas), Chaves de API, Documentação, Atualização e Atividade:** instalação do `.pfx`, autoteste mTLS, liberação de produção, cadastro de séries, logotipo, distribuição DF-e, acesso **Contador (somente leitura)**, **Backup & Restore criptografado** (com rotina diária no Docker), gestão de chaves de API, **Documentação interativa da API (`/docs` e `#documentacao`)**, **busca de versão publicada + Changelog** e trilha de auditoria.

As notas emitidas antes da versão `0.10.0` não tinham o destinatário indexado para busca; o cofre lê os XML arquivados aos poucos quando o painel é aberto.

---

## API (`/v1/...`)

Todas as chamadas levam a chave de API em `Authorization: Bearer nfapi_...`.

O contrato completo (OpenAPI 3.1), com todos os campos e exemplos, está em [`docs/openapi.json`](docs/openapi.json), é servido pelo próprio cofre em `GET /v1/openapi.json` e pode ser explorado visualmente com exemplos de código (`cURL`, `JavaScript`, `Python`, `PHP`, `C#`), testes ao vivo e download de **Collection Postman** em **`/docs`** (ou dentro do painel em **Integração → Documentação da API**).

Os três documentos seguem o mesmo desenho (`{doc}` é `nfse`, `nfe` modelo 55 ou `nfce` modelo 65):

| Rota | O que faz |
|---|---|
| `POST /v1/{doc}` | Emite |
| `GET /v1/{doc}` | Lista as emissões (`?referencia=` pesquisa pela referência do seu sistema) |
| `GET /v1/{doc}/:id` | Consulta uma emissão |
| `GET /v1/{doc}/:id/xml` | Baixa o XML autorizado |
| `POST /v1/{doc}/:id/cancelar` | Cancela |
| `POST /v1/nfse/:id/cancelar-substituicao` | NFS-e: cancela por substituição (`e105102`) informando `chaveSubstituta` |
| `POST /v1/{doc}/:id/consultar` | NF-e e NFC-e: consulta a SEFAZ e fecha uma emissão que ficou sem resposta |
| `POST /v1/nfe/:id/carta-correcao` | NF-e: registra uma carta de correção (CC-e) |
| `GET /v1/nfe/:id/carta-correcao/:sequencia/pdf` | NF-e: DACCE em PDF da carta de correção |
| `GET /v1/nfe/:id/danfe` | NF-e: DANFE em PDF (A4) |
| `GET /v1/nfse/:id/danfse` | NFS-e: DANFSe v2.0 em PDF (A4) |
| `GET /v1/nfce/:id/cupom` | NFC-e: conteúdo do DANFE NFC-e em JSON, para imprimir na bobina |
| `GET /v1/nfce/:id/danfce` | NFC-e: DANFE NFC-e em PDF, na largura da bobina (`?largura=80` ou `58`) |
| `GET /v1/cofre/logotipo` | Logotipo cadastrado no cofre, para o sistema do caixa imprimir no cupom |
| `GET /v1/nfe-recebidas` | Notas emitidas contra o CNPJ do titular (`?depois=` lê só o que mudou) |
| `POST /v1/nfe-recebidas/:id/manifestar` | Manifestação do destinatário: ciência, confirmação, desconhecimento ou operação não realizada |
| `GET /v1/nfe-recebidas/:id/xml` e `/danfe` | XML completo e DANFE da nota recebida, depois da manifestação |
| `GET /v1/distribuicao` | Onde a consulta das notas recebidas parou e quando sai a próxima |
| `GET /v1/notas` | Notas emitidas dos três documentos, com filtro por período, documento, situação e busca |
| `GET /v1/relatorios/notas` | Totais de um período: por situação, dia, CFOP, natureza e destinatário, com impostos |
| `POST /v1/exportacoes` | Exporta os XML de um período num ZIP, com planilha de resumo, por link que expira |
| `POST /v1/inutilizacoes` | NF-e e NFC-e: inutiliza uma faixa de numeração (extinta em SP, AC e BA) |
| `GET /v1/series` | Séries cadastradas e o próximo número de cada uma |
| `GET /v1/cofre` | Versão, atualização pendente, validade do certificado e ambientes liberados |
| `GET /v1/sefaz/status` | Status do serviço de autorização da UF |

### NF-e e NFC-e

- **O cofre não calcula imposto.** O seu sistema informa bases, alíquotas e valores de cada item; o cofre numera, monta o XML, soma os totais, assina, transmite e arquiva a nota com o protocolo.
- **Séries cadastradas.** A NF-e e a NFC-e só são emitidas em séries cadastradas no painel do cofre, onde se informa o número da próxima nota. O pedido escolhe a série; na NFC-e, o usual é uma série por caixa.
- **Sem lacunas por rejeição.** Nota rejeitada não existe para a SEFAZ: o número volta para a série.
- **UFs atendidas.** NF-e: **BA (SEFAZ-BA)**, SP e as UFs autorizadas pela SVRS (AC, AL, AP, CE, DF, ES, PA, PB, PI, RJ, RN, RO, RR, SC, SE, TO). NFC-e: **BA (SVRS)** e SP. `GET /v1/cofre` devolve a lista ativa na versão instalada.
- **Autorizados ao XML (`<autXML>`).** O pedido aceita `autorizados` com CPF/CNPJ autorizados a baixar o XML; na Bahia (`uf = "BA"`), quando não informado, o cofre inclui automaticamente o CNPJ da SEFAZ-BA (`13937073000156`) exigido pelo webservice (`cStat 486`).
- **Reforma tributária 2027 (NF-e e NFC-e):** além de `impostos.ibsCbs` e `impostos.impostoSeletivo` (com soma automática em `<IBSCBSTot>` e `<vNFTot>`), suporta `finalidade: "credito" | "debito"` (`finNFe` `5`/`6`), `tipoNotaCredito`, `tipoNotaDebito`, `municipioFatoGeradorIbs` (`<cMunFGIBS>`) e os campos de pagamento da NT 2024.002 (`dataPagamento`, `transacional`, `cartao.cnpjRecebedor`, `cartao.idTerminal`). Ainda fora: regime monofásico (combustíveis), transferência de crédito, ajuste de competência e crédito presumido da Zona Franca de Manaus.
- **Exportação e importação.** Na exportação, o destinatário vai com `idEstrangeiro` e endereço no exterior (`uf: "EX"`, `codigoMunicipio: "9999999"`, `codigoPais`), a nota leva `exportacao` (UF e local de embarque) e o item pode levar `exportacao` (drawback e exportação indireta). Na importação, o item leva `importacao` (DI com adições) e `impostos.ii`.
- **Cupom e PDFs.** O cofre gera sob demanda a partir dos XML arquivados:
  - **DANFE NF-e (A4):** canhoto, código de barras, duplicatas, transportador, folhas de continuação, marca d'água `CANCELADA` / `SEM VALOR FISCAL` e totais de IBS/CBS/IS nas informações complementares;
  - **DACCE CC-e (A4):** documento auxiliar da Carta de Correção Eletrônica com chave, protocolo, evento, correção e condições de uso;
  - **DANFE NFC-e (58 mm ou 80 mm):** PDF na largura térmica da bobina ou cupom estruturado em JSON (`GET /v1/nfce/:id/cupom`);
  - **DANFSe v2.0 (A4):** documento auxiliar da NFS-e Nacional com QR Code e todos os quadros oficiais.
- **Logotipo.** O emitente envia PNG ou JPEG (até 300 KB) no painel; a imagem entra nos PDFs e fica disponível em `GET /v1/cofre/logotipo`.
- **Ainda não há:** contingência da NF-e (SVC) e, do emitente, eventos além de cancelamento e carta de correção.

### Contingência da NFC-e

Cobre o caso em que a SEFAZ não responde e a loja continua com internet. O certificado segue protegido no cofre: se a loja ficar sem internet, o caixa não alcança o cofre e não há emissão.

No pedido de NFC-e, `"contingencia": "automatica"` faz o cofre esperar até 20 segundos pela SEFAZ e, sem resposta conclusiva, emitir em contingência offline (tipo de emissão 9). A resposta vem com `situacao: "contingencia"`, a chave, o QR Code offline e sem protocolo: é o que o caixa imprime.

- A nota em contingência usa um número novo. A nota normal que ficou sem resposta é conferida depois; se tiver sido autorizada, o cofre a cancela por substituição (evento `110112`).
- Enquanto a SEFAZ segue fora, as vendas seguintes saem direto em contingência, sem esperar.
- A cada 5 minutos o cofre confere o status da SEFAZ e, quando ela volta, transmite as notas pendentes. `POST /v1/nfce/:id/consultar` tenta na hora, e `GET /v1/cofre` informa quantas aguardam.
- Se a SEFAZ rejeitar a nota na transmissão, ela fica `rejeitada` com o motivo e mantém o número; basta corrigir e reenviar com a mesma referência.
- `"contingencia": "forcada"` emite direto em contingência; o padrão, `"nunca"`, devolve 502.

Exemplo de emissão de NFC-e:

```bash
curl -X POST https://SEU-COFRE/v1/nfce \
  -H "Authorization: Bearer nfapi_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{
    "ambiente": "homologacao",
    "referencia": "caixa1-venda-5001",
    "serie": 1,
    "naturezaOperacao": "Venda ao consumidor",
    "emitente": { "nome": "Loja Exemplo Ltda", "inscricaoEstadual": "111111111111", "regime": "simples_nacional",
      "endereco": { "logradouro": "Rua das Flores", "numero": "100", "bairro": "Centro",
        "codigoMunicipio": "3550308", "municipio": "São Paulo", "uf": "SP", "cep": "01001000" } },
    "itens": [ { "codigo": "789", "descricao": "Camiseta de algodão", "ncm": "61091000", "cfop": "5102",
      "unidade": "UN", "quantidade": 1, "valorUnitario": 59.9,
      "impostos": { "icms": { "origem": 0, "csosn": "102" } } } ],
    "pagamentos": [ { "forma": "01", "valor": 100 } ],
    "troco": 40.1
  }'
```

A resposta traz `chaveAcesso`, `protocolo`, `numero`, `valor` e, na NFC-e, `qrCode` e `urlConsulta`.

### NF-e recebidas

O cofre baixa do Ambiente Nacional da NF-e (distribuição de DF-e) as notas emitidas contra o CNPJ do certificado e registra a manifestação do destinatário.

- **Como liga:** em "Notas recebidas" no painel, informe a UF e ative a consulta automática (desligada por padrão).
- **Sequência (NSU):** o Ambiente Nacional bloqueia por 1 hora consultas fora da sequência ou antes do prazo; o cofre controla o último NSU e recupera documentos perdidos caso outro sistema consulte o mesmo CNPJ.
- **Resumo e XML:** inicialmente chega o resumo; o XML completo é liberado após manifestação (`POST /v1/nfe-recebidas/:id/manifestar`: `ciencia`, `confirmacao`, `desconhecimento`, `nao_realizada`) ou pela opção **ciência automática**.
- **Consulta por chave e leitura incremental:** `POST /v1/distribuicao/consultar-chave` busca uma nota dos últimos 90 dias (limite próprio de 18/hora) e `GET /v1/nfe-recebidas?depois=N` lê só as novidades por `sequencia`.
- **Ainda não há:** webhook quando chega nota, e CT-e ou NFS-e recebidos.

### Relatórios e exportação por período

- **Relatório:** `GET /v1/relatorios/notas?ambiente=producao&de=2026-11-01&ate=2026-11-30` soma as notas emitidas e recebidas em janelas de até 366 dias, com totais por situação, dia, CFOP, natureza, destinatário e impostos.
- **Exportação:** `POST /v1/exportacoes` gera ZIP em partes de até 400 arquivos e planilha `.xlsx` com links temporários (validade de 30 minutos; exportação expira em 24 horas).

### NFS-e (Padrão Nacional)

```bash
curl -X POST https://SEU-COFRE/v1/nfse \
  -H "Authorization: Bearer nfapi_SUA_CHAVE" \
  -H "Content-Type: application/json" \
  -d '{
    "ambiente": "homologacao",
    "referencia": "pedido-1001",
    "prestador": { "codigoMunicipio": "3550308", "regimeTributario": { "simplesNacional": "me_epp", "apuracaoSimples": 1 } },
    "tomador": { "cnpj": "99888777000166", "nome": "Cliente Ltda" },
    "servico": { "codigoMunicipioPrestacao": "3550308", "codigoTributacaoNacional": "010701", "descricao": "Suporte técnico" },
    "valores": { "servico": 1500 },
    "tributacao": { "issqn": { "aliquota": 2 }, "totalTributos": { "tipo": "percentual_simples", "percentual": 6 } }
  }'
```

- **Idempotência por `referencia`:** reenviar a mesma referência nunca duplica nota nos três documentos; se mudou o conteúdo, devolve `referencia_com_conteudo_diferente` (apenas notas rejeitadas podem ser corrigidas com a mesma referência).
- **Homologação NT 009 (`v1.02`) e Reforma Tributária:** em homologação (Produção Restrita), a DPS e os eventos usam `versao="1.02"` (com `<finNFSe>`, `<chNFSeRej>`, `<indDest>`, `<subst>` e grupo `<IBSCBS>`); em produção, seguem em `versao="1.01"`.
- **DANFSe PDF:** após autorização, `GET /v1/nfse/:id/danfse` gera o PDF oficial v2.0.
- **Cancelamento:** `POST /v1/nfse/:id/cancelar` (`e101101`) com `{ "motivo": "erro_emissao", "justificativa": "..." }`, ou `POST /v1/nfse/:id/cancelar-substituicao` (`e105102`) informando `chaveSubstituta`.

Os schemas completos de validação ficam em [`src/nfse/schema.ts`](src/nfse/schema.ts) e [`src/nfe/schema.ts`](src/nfe/schema.ts).

---

## Atualização

A aba **Atualização** (`/setup#atualizacao`) exibe a versão instalada, a versão publicada, o canal ativo, o botão **Buscar nova versão** e o **Changelog** resumido das mudanças:

- **Em Docker / Portainer (self-hosted):** o cofre consulta por padrão `leosantosfsa/nfapi@main` (customizável com `NFAPI_UPDATE_REPO` e `NFAPI_UPDATE_REF`). Quando houver versão mais nova publicada, atualize a stack no Portainer com **Update the stack → Re-pull image and redeploy**. As migrations do SQLite rodam automaticamente ao iniciar o container.
- **Em Cloudflare Workers:** consulta `Quevenapp/nfapi@cofre-estavel`. Com o Deploy Hook configurado em **Atualização**, o botão **Atualizar agora** dispara o build na Cloudflare e [`tools/atualizar.mjs`](tools/atualizar.mjs) aplica a versão nova preservando recursos, banco e variáveis (pode ser ajustado com `NFAPI_ATUALIZAR=0`, `NFAPI_REPO` e `NFAPI_CANAL`).

---

## Segurança

- O certificado A1 é gravado cifrado (AES-GCM) com chave derivada do `VAULT_SECRET`; a senha do `.pfx` nunca é armazenada.
- O cofre só assina documentos cujo emitente é o titular do certificado e só transmite para endereços `*.gov.br`.
- As chaves de API são armazenadas apenas como hash; o segredo completo é exibido uma única vez na criação e pode ser revogado a qualquer momento.
- Toda troca com o governo é registrada em arquivo no R2 (Cloudflare) ou em `/data/docs` (Docker), e toda ação administrativa entra na trilha de auditoria.
- Em Cloudflare Workers, a URL do gatilho de atualização também fica guardada cifrada.

---

## Desenvolvimento

```bash
pnpm install
```

```bash
pnpm typecheck
pnpm test
```

Para rodar ou compilar localmente no runtime Node.js / Docker:

```bash
pnpm build:node
pnpm start:node
```

Para testar o Worker Cloudflare localmente:

```bash
pnpm dev
```

Para validar um certificado A1 contra os serviços de homologação na máquina local:

```bash
pnpm testar-certificado caminho/certificado.pfx
```

---

## Apoie o projeto (Doações)

Este projeto e suas evoluções (runtime Docker/Portainer, adaptações fiscais, documentação interativa e suporte à Reforma Tributária) são mantidos de forma aberta sob licença MIT. Se o sistema ajuda sua empresa ou seus clientes, considere contribuir com qualquer valor via **PIX** para ajudar a manter o projeto evoluindo:

- **Chave PIX (aleatória):**

```text
c818703a-bdf2-4b87-9125-7b8fad020cf0
```

---

## Créditos e Licença

- **Autor original:** [**Quevenapp**](https://github.com/Quevenapp/nfapi) — arquitetura base do Cofre NFapi, motor fiscal NF-e/NFC-e/NFS-e, assinatura XML, distribuição DF-e, relatórios, exportações e painel administrativo.
- **Adaptação e extensões (`v0.11.2-1` → `v0.11.4`):** [`leosantosfsa/nfapi`](https://github.com/leosantosfsa/nfapi) — identidade **InterNF** em Material Design 3 responsivo (claro/escuro), **Backup & Restore** criptografado com rotação automática, tela de Configuração em abas, runtime Docker/Portainer + Traefik, suporte SEFAZ-BA e NFC-e BA, cadeias CA Ambiente Nacional, relatórios contábeis analíticos e perfil Contador, adequações à Reforma Tributária 2027, documentação interativa (`/docs`), ajuste NT 009 `v1.02` da NFS-e, DANFSe v2.0 PDF, formulário de CC-e + DACCE PDF e busca de versão/Changelog na tela de Atualização.
- **Licença:** MIT.
