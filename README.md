# JARVIS

Assistente pessoal que roda no meu notebook, sobre o meu second brain (um repositório privado em Git + Markdown). Este repositório tem só o código: os dados ficam no vault e nunca entram aqui.

![Tarefas no modo demo](docs/tarefas-demo.png)

## O que já faz

**Tarefas** (`/tarefas`): lê o `tarefas.md` do vault e mostra

- a faixa do tempo: as atrasadas e os próximos 14 dias, com um bloco por tarefa e altura pela estimativa. Escolher um dia filtra a lista;
- três vistas: **Lista** (atrasadas, hoje, amanhã, próximos 7 dias, depois, sem prazo), **Semana** (segunda a domingo, com navegação) e **Projetos**;
- filtros por projeto, prioridade e texto, guardados na URL;
- as concluídas dos últimos 30 dias e as linhas com campo fora do formato.

A tela só lê. Quem cria, conclui e adia continua sendo a skill `tarefas` do vault, pelo Claude. A página relê o arquivo quando você volta para a aba.

`GET /api/tarefas` devolve o mesmo em JSON.

## Rodar no notebook (WSL2)

Precisa de Node 22 ou mais novo (`node -v`).

```bash
cd ~/code
git clone https://github.com/ericmartins0203/jarvis
cd jarvis
npm install
cp .env.example .env
```

Abra o `.env` e aponte o `SECOND_BRAIN_PATH` para o clone local do vault:

```bash
SECOND_BRAIN_PATH=~/code/second-brain
```

Depois:

```bash
npm run dev
```

e abra <http://localhost:3000> no navegador do Windows.

Para ver com tarefas fictícias, sem o vault: `npm run demo`.

### Se algo der errado

- **"Diga onde está o second brain"**: o `.env` não existe ou está sem `SECOND_BRAIN_PATH`. Reinicie o `npm run dev` depois de criar.
- **"O tarefas.md não está nesse caminho"**: o caminho aponta para a pasta errada. Ele deve ser a pasta do vault (onde está o `tarefas.md`) ou o próprio arquivo.
- **O navegador do Windows não abre**: tente <http://127.0.0.1:3000>. O servidor escuta só em `127.0.0.1` de propósito; o acesso pelo celular vem depois, pelo Tailscale.
- **Uma tarefa anotada pelo celular não aparece**: ela foi commitada na nuvem. Rode `git pull` no vault e volte para a aba.

### Em Docker

Para deixar o JARVIS ligado no notebook, do mesmo jeito que vai rodar na VPS:

```bash
docker compose up -d --build
```

O mesmo `.env` serve. O vault entra no container só para leitura. O passo a passo está em [docs/local.md](docs/local.md).

## Servidor

A VPS que vai receber o JARVIS se prepara com os scripts de `infra/vps/`. O passo a passo está em [docs/vps.md](docs/vps.md).

## Formato das tarefas

O mesmo da skill `tarefas` do vault, com inline fields do Dataview:

```markdown
- [ ] Revisar o PR do cliente [prazo:: 2026-12-04] [prio:: alta] [projeto:: site-cliente] [est:: 1h30] [adiada:: 1]
- [x] Fechar a edição [prazo:: 2026-11-26] [feito:: 2026-11-26]
```

Só o texto é obrigatório. `prio` é `alta`, `media` (padrão) ou `baixa`; `est` aceita `15m`, `1h`, `2h30`. Linhas dentro de comentários HTML e de blocos de código são ignoradas.

## Configuração

| Variável | Para quê |
|---|---|
| `SECOND_BRAIN_PATH` | Pasta do vault ou caminho do `tarefas.md`. Aceita `~`. |
| `JARVIS_TZ` | Fuso usado para "hoje" e para a semana. Padrão: `America/Sao_Paulo`. |
| `JARVIS_DEMO` | `1` usa as tarefas fictícias de `fixtures/demo/`. |
| `JARVIS_PORTA` | Porta do container no notebook (`docker compose`). Padrão: `3000`. |

## Desenvolvimento

```bash
npm test          # parser e regras das vistas (Vitest)
npm run typecheck
npm run build
```

- `src/lib/tarefas/parser.ts` lê o markdown; `visao.ts` monta os recortes (grupos, semana, projetos, faixa); `fonte.ts` lê o arquivo do disco (só no servidor).
- `src/app/tarefas/` são as telas.
- Next.js 16, React 19, Tailwind 4, TypeScript.

## Próximos passos (Etapa 1)

Chat com o Claude Code atrás de `runAgent()`, histórico no Postgres, Google Calendar, home com o briefing do dia, ações pendentes com aprovação, PWA e Tailscale. O plano completo está no roadmap do projeto.
