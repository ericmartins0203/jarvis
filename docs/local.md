# JARVIS no notebook, em Docker

O app roda num container, do mesmo jeito que vai rodar na VPS na Etapa 2. O vault não entra na imagem: a pasta é montada só para leitura, então o app não consegue escrever nela nem por engano.

Para mexer no código, o `npm run dev` continua sendo o caminho mais rápido (veja o README). O container serve para deixar o JARVIS ligado e para ensaiar o deploy.

## Antes

- Docker no Windows com o WSL2: o Docker Desktop com a integração do WSL ligada ou o Docker Engine instalado dentro do WSL. Os dois servem.
- Rode os comandos no terminal do WSL, na pasta do projeto.
- O clone do vault dentro do Linux (ex.: `~/code/second-brain`). Ler de `/mnt/c/...` funciona, mas é mais lento.

## 1. O arquivo .env

```bash
cp .env.example .env
```

Abra o `.env` e aponte o `SECOND_BRAIN_PATH` para a **pasta** do vault:

```bash
SECOND_BRAIN_PATH=~/code/second-brain
```

É a pasta, não o `tarefas.md`: o `git pull` troca o arquivo, e uma montagem do arquivo sozinho continuaria mostrando a versão antiga.

O mesmo `.env` vale para o `npm run dev`. Se você já tinha um `.env.local`, passe o conteúdo dele para o `.env` e apague o `.env.local`: o Docker Compose só lê o `.env`, e o Next dá preferência ao `.env.local` quando os dois existem.

## 2. Subir

```bash
docker compose up -d --build
```

A primeira vez leva alguns minutos (baixa a imagem do Node e faz o build). Depois, abra <http://localhost:3000> no navegador do Windows.

Para conferir:

```bash
docker compose ps        # STATUS deve chegar em "healthy" em uns 30 segundos
```

"Healthy" quer dizer que o servidor respondeu e achou o `tarefas.md`.

## No dia a dia

| Quero | Comando |
|---|---|
| Ver tarefas novas do vault | `git pull` no vault e volte para a aba. Não precisa reiniciar nada. |
| Rodar a versão nova do código | `git pull` aqui e `docker compose up -d --build` |
| Ver os logs | `docker compose logs -f app` |
| Desligar | `docker compose down` |
| Ver a demo, sem o vault | `SECOND_BRAIN_PATH=./fixtures/demo JARVIS_DEMO=1 docker compose up -d` |

O container volta sozinho quando o Docker liga (`restart: unless-stopped`). Para o JARVIS estar no ar sempre que o notebook liga:

- **Docker Desktop:** em Settings → General, marque "Start Docker Desktop when you sign in to your computer".
- **Docker Engine no WSL:** ele sobe junto com o WSL, se o systemd estiver ligado (`systemd=true` na seção `[boot]` do `/etc/wsl.conf`). O WSL só liga quando você abre um terminal dele.

### Container e `npm run dev` ao mesmo tempo

Os dois usam a porta 3000. Para rodar os dois, mude a do container no `.env`:

```bash
JARVIS_PORTA=3100
```

e suba de novo com `docker compose up -d`. O container passa a responder em <http://localhost:3100>.

## O que fica protegido

- O vault é montado só para leitura.
- O sistema de arquivos do container também é só leitura, e o app roda com um usuário sem privilégios.
- A porta fica presa em `127.0.0.1`: só o próprio notebook acessa. O acesso pelo celular vem com o Tailscale.
- O `.env` não entra na imagem (`.dockerignore`).

## Se algo der errado

- **`required variable SECOND_BRAIN_PATH is missing a value`:** falta o `.env` ou a linha do `SECOND_BRAIN_PATH` nele.
- **`bind source path does not exist`:** o caminho do `.env` não existe. Confira com `ls ~/code/second-brain`.
- **O STATUS fica em "unhealthy":** o servidor subiu, mas não achou o `tarefas.md` na pasta. Veja o motivo em `docker compose logs app` ou abra a página, que diz onde procurou.
- **`port is already allocated`:** o `npm run dev` (ou outro programa) está na porta 3000. Pare o outro ou use o `JARVIS_PORTA`.
- **O navegador do Windows não abre:** tente <http://127.0.0.1:3000>.
- **O caminho funciona no WSL, mas o Docker não acha:** rode o `docker compose` pelo terminal do WSL, não pelo PowerShell. No Docker Desktop, confira se a integração com a sua distribuição está ligada em Settings → Resources → WSL integration.
