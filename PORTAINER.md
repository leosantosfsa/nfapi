# Rodando o Cofre NFapi no Portainer (Docker)

Esta adaptação permite executar o **Cofre NFapi** em um único container Node.js 24 dentro do **Portainer**, sem depender de conta paga da Cloudflare:

- **Banco de dados:** SQLite nativo (`node:sqlite`, modo WAL) persistido em `/data/nfapi.sqlite`
- **Arquivos XML, logotipo e exportações:** gravados em disco em `/data/docs`
- **Conexão mTLS (ICP-Brasil / SEFAZ / NFS-e Nacional):** feita diretamente pelo Node.js usando a cadeia em `container/ca/`
- **Agendador (contingência NFC-e e notas recebidas):** executa em segundo plano a cada 5 minutos (`CRON_INTERVAL_MS=300000`)

---

## 1. Gerar o segredo mestre (`VAULT_SECRET`)

Gere uma chave aleatória com pelo menos 32 caracteres (64 hexadecimais recomendado):

```bash
openssl rand -hex 32
```

> Guarde esse segredo em local seguro. Ele cifra o certificado A1 no SQLite e é a senha de acesso ao painel `/setup`. Se for perdido, será necessário enviar o `.pfx` novamente.

---

## 2. Subir a Stack no Portainer (com Traefik)

Você pode subir a stack usando a imagem pronta publicada no GitHub Container Registry (`ghcr.io/leosantosfsa/nfapi:latest`) ou compilando direto do repositório:

1. No Portainer, acesse **Stacks** → **Add stack**.
2. Dê um nome à stack (ex.: `nfapi`).
3. Escolha uma das opções em **Build method**:
   - **Web editor (recomendado, usa imagem pronta + Traefik):** cole o conteúdo de [`portainer-stack.yml`](portainer-stack.yml) (imagem `ghcr.io/leosantosfsa/nfapi:latest`, multi-arch `amd64`/`arm64`).
   - **Repository:** aponte para este repositório Git e informe `portainer-stack.yml` (imagem pronta com Traefik) ou `docker-compose.yml` (build local expondo porta `8080`).
   - *Observação sobre pacote privado:* se o repositório/pacote no GitHub for privado, torne o pacote público em **GitHub Packages** ou cadastre um Personal Access Token (`read:packages`) em **Portainer → Registries** para `ghcr.io`.
   - *Docker Swarm:* se o seu Portainer estiver em modo **Swarm**, mova o bloco `labels:` de `portainer-stack.yml` para dentro de `deploy:`.
4. Em **Environment variables**, adicione:
   - `VAULT_SECRET` = o valor gerado no passo 1
   - `NFAPI_HOST` = domínio do cofre (ex.: `nfapi.suaempresa.com.br`)
   - `TRAEFIK_NETWORK` (opcional, padrão `traefik`) = nome da rede Docker externa do Traefik
   - `TRAEFIK_ENTRYPOINT` (opcional, padrão `websecure`) = nome do entrypoint HTTPS do seu Traefik
   - `TRAEFIK_CERTRESOLVER` (opcional, padrão `letsencrypt`) = nome do `certificatesResolvers` do seu Traefik
   - `CRON_INTERVAL_MS` (opcional, padrão `300000`)
   - `TZ` (opcional, padrão `America/Sao_Paulo`)
5. Clique em **Deploy the stack**.

---

## 3. Proxy reverso (Traefik) e HTTPS

O painel `/setup` trafega o `VAULT_SECRET` e o arquivo `.pfx` do certificado digital, portanto **sempre publique o serviço atrás de HTTPS**.

O arquivo [`portainer-stack.yml`](portainer-stack.yml) já configura as labels do Traefik apontando para a porta interna `8080`, define `PUBLIC_URL=https://${NFAPI_HOST}` e ativa `TRUST_PROXY=true`, garantindo que os links assinados de exportação (`/v1/exportacoes`) saiam com o domínio público em HTTPS.

---

## 4. Primeiro acesso

1. Acesse `https://seu-dominio/setup` (ou `http://IP:8080/setup` em rede local).
2. Entre com o `VAULT_SECRET`.
3. Em **Configuração**, envie o certificado A1 (`.pfx`) e a senha, rode o teste de conexão e cadastre as séries de NF-e/NFC-e.
4. Em **Chaves de API**, crie as chaves para os sistemas que vão consumir `/v1/...`.

---

## 5. Backup e atualização

- **Backup:** todos os dados persistentes ficam no volume Docker `nfapi_data` (montado em `/data` no container), contendo `nfapi.sqlite` (e arquivos `-wal`/`-shm`) e a pasta `docs/`. Faça backup regular desse volume. Se optar por bind mount em vez de volume nomeado, garanta que a pasta no host tenha permissão de escrita para o usuário `node` do container (`UID:GID 1000:1000`).
- **Atualização:** no modo self-hosted (Portainer/Docker), o painel apenas informa quando há versão nova publicada. Para atualizar, faça pull/redeploy da stack no Portainer (**Update the stack** com **Re-pull image and redeploy** ou rebuild do repositório). As migrations em `migrations/` rodam automaticamente na inicialização do container.
