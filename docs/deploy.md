# Deploy e backup na VPS

Pré-requisito: `01-base.sh` e `02-tailscale.sh` já rodados ([docs/vps.md](vps.md)). Nada aqui age sozinho antes de você preencher os segredos.

| Peça | O que faz |
|---|---|
| `compose.vps.yaml` | Imagens prontas do GHCR, banco sem porta, app só em `127.0.0.1` |
| Actions → **Deploy** | Só à mão e só da `main`: publica as imagens, entra no Tailscale, migra, sobe e confere |
| `jarvis-backup.timer` | Todo dia às 3h30: `pg_dump` → restic (criptografado) → R2 ou B2 |
| `restaurar.sh` | Testa um backup ou restaura de verdade |

## 1. Fixar a action do Tailscale, antes de qualquer segredo

O `deploy.yml` usa `tailscale/github-action@v4`. Uma tag pode ser trocada por outro código, e essa action recebe o segredo da sua rede. Pegue o commit da tag:

```bash
gh api repos/tailscale/github-action/commits/v4 --jq .sha
```

No `deploy.yml`, troque `@v4` por `@` e esse SHA, com `# v4` no fim da linha, apague o aviso de cima e faça o merge na `main`. Só então siga.

## 2. Pasta e .env, na VPS

```bash
sudo install -d -m 750 -o "$USER" -g "$USER" /opt/jarvis
install -m 600 /dev/null /opt/jarvis/.env
nano /opt/jarvis/.env
```

```
POSTGRES_PASSWORD=uma-senha-nova-so-letras-e-numeros
JARVIS_URL=https://jarvis.SUA-TAILNET.ts.net
# Se usar a agenda (docs/google-agenda.md):
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=
```

O deploy acrescenta `COMPOSE_FILE` e `JARVIS_TAG`. Não mexa nessas duas.

## 3. Tailscale para o deploy

No painel do Tailscale:

1. **Access controls:** crie a etiqueta `tag:ci` e deixe-a chegar só ao SSH da VPS. A política padrão libera tudo para todos; troque a regra geral por estas duas:

   ```json
   "tagOwners": { "tag:ci": ["autogroup:admin"] },
   "grants": [
     { "src": ["autogroup:member"], "dst": ["*"], "ip": ["*"] },
     { "src": ["tag:ci"], "dst": ["100.x.y.z"], "ip": ["tcp:22"] }
   ]
   ```

   `100.x.y.z` é o endereço da VPS (`tailscale ip -4`). Se você já tem outras regras, some em vez de trocar.
2. **OAuth client:** crie um com permissão de escrita em *Auth Keys* e a etiqueta `tag:ci`. O segredo aparece uma vez só.

## 4. Chave SSH só do deploy

No notebook, crie a chave (sem senha, porque quem usa é o Actions):

```bash
ssh-keygen -t ed25519 -N "" -C deploy-jarvis -f ~/.ssh/jarvis_deploy
ssh jarvis "cat >> ~/.ssh/authorized_keys" <<< $'\n'"restrict $(cat ~/.ssh/jarvis_deploy.pub)"
ssh jarvis cat /etc/ssh/ssh_host_ed25519_key.pub     # vai em VPS_CHAVE_DO_SERVIDOR
```

Esta chave vale muito: seu usuário está no grupo `docker`, que equivale a root. Ela só funciona de dentro do Tailscale. Depois de cadastrar o segredo no GitHub, apague `~/.ssh/jarvis_deploy`. Para cancelar a chave, apague a linha `deploy-jarvis` do `authorized_keys` da VPS.

## 5. Segredos no GitHub

Em Settings → Environments, crie **`producao`**. Em *Deployment branches and tags*, libere só a `main`: assim nenhuma outra branch lê os segredos. Cadastre como *Environment secrets*:

| Segredo | O que é |
|---|---|
| `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` | O OAuth client do passo 3 |
| `VPS_ENDERECO` | O endereço `100.x.y.z` da VPS |
| `VPS_USUARIO` | O seu usuário na VPS |
| `VPS_CHAVE_SSH` | O arquivo `~/.ssh/jarvis_deploy` inteiro |
| `VPS_CHAVE_DO_SERVIDOR` | A linha `ssh-ed25519 AAAA...` do passo 4 |

O GHCR não precisa de segredo: o token é o do próprio job e não fica na VPS.

## 6. Primeiro deploy

Actions → **Deploy** → *Run workflow*, na `main`. Sem algum segredo, ele para no começo e diz qual falta.

Depois, na VPS:

```bash
cd /opt/jarvis && docker compose ps        # db e app "healthy"
sudo tailscale serve --bg 3000             # uma vez: a tela em https, só na sua rede
```

O `tailscale serve` mostra o endereço, que precisa ser igual ao `JARVIS_URL` do `.env`: por outro, o app responde 403 (mudou o `.env`? `docker compose up -d`). Não use `tailscale funnel`: ele abre para a internet.

## 7. Backup

1. **Bucket:** crie um privado no Cloudflare R2 ou no Backblaze B2 e uma chave de leitura e escrita **só dele**.
2. **Senha do restic:** gere uma longa e guarde no gerenciador de senhas **antes** de usar.
3. **Healthchecks.io** (opcional): crie um check diário, com 2 horas de tolerância, e copie a URL. Ele avisa quando o backup falha e quando nem começa.
4. Na VPS, rode duas vezes: a primeira cria `/etc/jarvis/backup.env` para você preencher; a segunda faz o primeiro backup e liga o timer.

   ```bash
   sudo bash /opt/jarvis/pacote/infra/vps/03-backup.sh
   sudo nano /etc/jarvis/backup.env
   sudo bash /opt/jarvis/pacote/infra/vps/03-backup.sh
   ```

5. Prove que ele volta. Repita uma vez por mês:

   ```bash
   sudo /usr/local/lib/jarvis/restaurar.sh --teste
   ```

Ficam guardados 7 diários, 4 semanais e 6 mensais. O deploy não atualiza estes scripts: quando eles mudarem, rode o `03-backup.sh` de novo.

**O `.env` não entra no backup.** Guarde o `GOOGLE_CLIENT_SECRET` no gerenciador de senhas; sem ele, é só reconectar a agenda.

### Se perder a senha do restic

Não há volta: nem você, nem o R2, nem o restic abrem os backups. Com a VPS viva, o banco está intacto e a senha ainda está em `/etc/jarvis/backup.env`. Se nem ali estiver, crie outro bucket e outra senha, troque os dois no arquivo e rode o `03-backup.sh`. Se a VPS também se foi, os dados se foram.

## Versão nova

Rode o **Deploy** de novo. Se a versão mexe no banco, faça antes um backup: `sudo systemctl start jarvis-backup`.

| Falhou em | O que acontece |
|---|---|
| Baixar as imagens | Nada muda |
| Migração | O app antigo continua no ar; o motivo fica em `/opt/jarvis/migracao.log`, na VPS |
| App novo não fica saudável | Volta o app anterior; o Deploy termina em vermelho |

**A migração não volta.** O app anterior passa a rodar com o banco já migrado. Se ele não aguentar, restaure o backup feito antes. O motivo da falha não aparece no Actions, que é público: veja na VPS, com `docker compose logs app`.

**Migração que falhou trava as próximas.** Desfaça à mão o que ela tiver deixado pela metade e, em `/opt/jarvis`, marque-a como desfeita antes de um novo Deploy: `JARVIS_TAG=COMMIT_COMPLETO docker compose run --rm migrar ./node_modules/.bin/prisma migrate resolve --rolled-back NOME_DA_MIGRACAO` (o commit é o do Deploy que falhou).

### Voltar à mão

```bash
bash /opt/jarvis/pacote/infra/vps/implantar.sh --so-app COMMIT_COMPLETO
```

Funciona com as versões que já passaram pela VPS. O commit está no histórico do Deploy; o atual, no `JARVIS_TAG` do `.env`. As imagens antigas ficam no disco: veja com `docker image ls` e apague as que não quer com `docker image rm`. Não use `docker image prune -a`, que leva junto a imagem de migração da versão atual.

## Restaurar

```bash
sudo /usr/local/lib/jarvis/restaurar.sh --lista
sudo /usr/local/lib/jarvis/restaurar.sh --de-verdade           # o último
sudo /usr/local/lib/jarvis/restaurar.sh --de-verdade 1a2b3c4d  # um da lista
```

Ele restaura num banco à parte, mostra a contagem de cada tabela ao lado da atual e só troca depois que você digitar `RESTAURAR`. O banco atual não é apagado: ganha o nome `jarvis_antes_DATA`. Em seguida, o app sobe e aplica as migrações que faltarem.

Para desfazer, com o nome que o script mostrou:

```bash
cd /opt/jarvis && docker compose stop app
docker compose exec db psql -U jarvis -d postgres \
  -c "ALTER DATABASE jarvis RENAME TO jarvis_descartado" \
  -c "ALTER DATABASE jarvis_antes_DATA RENAME TO jarvis"
docker compose start app
```

### VPS perdida

1. Numa VPS nova, faça [docs/vps.md](vps.md) e os passos 2 a 6 daqui (o endereço e a chave do servidor mudam).
2. Rode o `03-backup.sh` com os **mesmos** dados do R2 ou B2 e a mesma senha do restic.
3. Ele percebe que já existem backups e pergunta se o banco já é o certo. Responda **n**, rode o `restaurar.sh --de-verdade` e depois o `03-backup.sh` de novo, com **s**. Ligar o timer antes gravaria o banco vazio como o último backup.
4. Prepare o MCP de novo, se você o usa: o usuário `jarvis_mcp` volta com as permissões, mas sem senha e sem login.
