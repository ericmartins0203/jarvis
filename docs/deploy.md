# Deploy pelo GitHub Actions (opcional)

O JARVIS já roda e se atualiza na VPS sem nada disto: [vps.md](vps.md). Este caminho troca os comandos à mão por um botão no GitHub. Em troca, guarda lá uma chave que equivale a root na VPS. Só compensa quando atualizar à mão incomodar.

Pré-requisito: a tela no ar pelo `vps.md`. O Deploy usa a mesma pasta, o mesmo `.env` e o mesmo banco. A partir do primeiro, ele troca o `compose.yaml` de `/opt/jarvis` pelo da versão publicada: não use mais `git pull` nem `--build` ali. Nada age sozinho antes de você preencher os segredos.

| Peça | O que faz |
|---|---|
| `compose.vps.yaml` | Imagens prontas do GHCR, banco sem porta, app só em `127.0.0.1` |
| Actions → **Deploy** | Só à mão e só da `main`: publica as imagens, entra no Tailscale, migra, sobe e confere |
| `implantar.sh` | O que roda na VPS: baixa, migra, sobe, confere e, se preciso, volta o app |

## 1. Fixar a action do Tailscale, antes de qualquer segredo

O `deploy.yml` usa `tailscale/github-action@v4`. Uma tag pode ser trocada por outro código, e essa action recebe o segredo da sua rede. Pegue o commit da tag:

```bash
gh api repos/tailscale/github-action/commits/v4 --jq .sha
```

No `deploy.yml`, troque `@v4` por `@` e esse SHA, com `# v4` no fim da linha, apague o aviso de cima e faça o merge na `main`. Só então siga.

## 2. Tailscale para o deploy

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

## 3. Chave SSH só do deploy

No notebook, crie a chave (sem senha, porque quem usa é o Actions):

```bash
ssh-keygen -t ed25519 -N "" -C deploy-jarvis -f ~/.ssh/jarvis_deploy
ssh jarvis "cat >> ~/.ssh/authorized_keys" <<< $'\n'"restrict $(cat ~/.ssh/jarvis_deploy.pub)"
ssh jarvis cat /etc/ssh/ssh_host_ed25519_key.pub     # vai em VPS_CHAVE_DO_SERVIDOR
```

Esta chave vale muito: seu usuário está no grupo `docker`, que equivale a root. Ela só funciona de dentro do Tailscale. Depois de cadastrar o segredo no GitHub, apague `~/.ssh/jarvis_deploy`. Para cancelar a chave, apague a linha `deploy-jarvis` do `authorized_keys` da VPS.

## 4. Segredos no GitHub

Em Settings → Environments, crie **`producao`**. Em *Deployment branches and tags*, libere só a `main`: assim nenhuma outra branch lê os segredos. Cadastre como *Environment secrets*:

| Segredo | O que é |
|---|---|
| `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` | O OAuth client do passo 2 |
| `VPS_ENDERECO` | O endereço `100.x.y.z` da VPS |
| `VPS_USUARIO` | O seu usuário na VPS |
| `VPS_CHAVE_SSH` | O arquivo `~/.ssh/jarvis_deploy` inteiro |
| `VPS_CHAVE_DO_SERVIDOR` | A linha `ssh-ed25519 AAAA...` do passo 3 |

O GHCR não precisa de segredo: o token é o do próprio job e não fica na VPS.

## 5. Primeiro deploy

Actions → **Deploy** → *Run workflow*, na `main`. Sem algum segredo, ele para no começo e diz qual falta.

O deploy acrescenta `COMPOSE_FILE` e `JARVIS_TAG` ao `.env` da VPS. Não mexa nessas duas. Para conferir, na VPS: `cd /opt/jarvis && docker compose ps`, com `db` e `app` em `healthy`. O endereço da tela não muda.

Duas diferenças a partir daqui:

- **No primeiro Deploy não há versão anterior para voltar.** Se o app novo não subir, `docker compose up -d --wait app` traz de volta o do clone.
- **Os scripts novos chegam em `/opt/jarvis/pacote/infra/vps/`.** Quando o do backup mudar, é o de lá que se roda.

## Versão nova

Rode o **Deploy** de novo. Se a versão mexe no banco, faça antes um backup: `sudo systemctl start jarvis-backup`.

| Falhou em | O que acontece |
|---|---|
| Baixar as imagens | Nada muda |
| Migração | O app antigo continua no ar; o motivo fica em `/opt/jarvis/migracao.log`, na VPS |
| App novo não fica saudável | Volta o app anterior; o Deploy termina em vermelho |

**A migração não volta.** O app anterior passa a rodar com o banco já migrado. Se ele não aguentar, restaure o backup feito antes ([backup.md](backup.md#restaurar)). O motivo da falha não aparece no Actions, que é público: veja na VPS, com `docker compose logs app`.

**Migração que falhou trava as próximas.** Desfaça à mão o que ela tiver deixado pela metade e, em `/opt/jarvis`, marque-a como desfeita antes de um novo Deploy: `JARVIS_TAG=COMMIT_COMPLETO docker compose run --rm migrar ./node_modules/.bin/prisma migrate resolve --rolled-back NOME_DA_MIGRACAO` (o commit é o do Deploy que falhou).

### Voltar à mão

```bash
bash /opt/jarvis/pacote/infra/vps/implantar.sh --so-app COMMIT_COMPLETO
```

Funciona com as versões que já passaram pela VPS. O commit está no histórico do Deploy; o atual, no `JARVIS_TAG` do `.env`. As imagens antigas ficam no disco: veja com `docker image ls` e apague as que não quer com `docker image rm`. Não use `docker image prune -a`, que leva junto a imagem de migração da versão atual.
