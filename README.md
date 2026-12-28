# JARVIS

Assistente pessoal que roda no meu notebook (e, depois, numa VPS), ao lado do meu second brain (um repositório privado em Git + Markdown). Este repositório tem só o código: nenhum dado pessoal entra aqui.

![Página inicial no modo demo](docs/inicio-demo.png)

## O que já faz

**Página inicial** (`/`): o dia de relance, só com o que o app sabe de verdade.

- atrasadas, tarefas de hoje, próximos eventos, carga do dia e os próximos 7 dias; dá para criar, editar e concluir ali mesmo;
- o anel do dia: um mostrador de 24 h com a hora de agora, os compromissos e as tarefas com horário; passar o mouse ou focar mostra o título;
- um androide em three.js que vira a cabeça para o mouse e entra em alerta quando há atrasadas. Ele é modelado por código (`src/lib/robo/busto.ts`), sem arquivo 3D. Para usar um modelo pronto, escreve-se outro arquivo de cena com a mesma interface `Cena`;
- em telas a partir de 1280×800, tudo cabe sem rolar; no celular, as tarefas vêm primeiro;
- com movimento reduzido no sistema, o robô fica parado; sem WebGL, a hora ocupa o lugar dele e a página segue normal.

**Tarefas** (`/tarefas`), gravadas num Postgres:

- criar (botão ou tecla `n`), editar, concluir, reabrir e apagar com confirmação;
- dia e horário opcional, estimativa, prioridade, projeto e status (a fazer, fazendo, feita);
- mudar o dia para depois conta como adiar, como na skill `tarefas` do vault;
- histórico de cada mudança, com o antes e o depois;
- a faixa do tempo: as atrasadas e os próximos 14 dias, com um bloco por tarefa e altura pela estimativa;
- quatro vistas, com filtros guardados na URL: **Lista** (atrasadas, hoje, amanhã, próximos 7 dias, depois, sem prazo), **Semana** (grade de horários), **Mês** e **Projetos**;
- na Semana e no Mês, arrastar muda o dia e o horário; clicar num horário vazio cria a tarefa ali.

**Horas** (`/horas`): para onde o tempo vai, por projeto e dia. O app sugere a partir do registro de atividade, e você confirma, corrige ou descarta; há também um cronômetro e o lançamento à mão. O total da semana aparece na página inicial. Como ligar: [docs/horas.md](docs/horas.md).

![Horas da semana no modo demo](docs/horas-demo.png)

**Google Agenda** (opcional, só leitura): os compromissos da agenda principal e os feriados do Brasil aparecem na Semana e no Mês, separados das tarefas. O JARVIS nunca escreve na agenda, e nenhum compromisso vai para o banco. Passo a passo em [docs/google-agenda.md](docs/google-agenda.md).

`GET /api/tarefas` devolve o mesmo em JSON.

**Registro de atividade** (opcional): um hook do Claude Code anota, só no notebook, quando houve trabalho em cada projeto. É de onde vêm as sugestões de horas. Veja [docs/atividade.md](docs/atividade.md).

**Claude** (opcional): um servidor MCP local deixa o Claude ler e escrever as tarefas, sem poder apagar. Passo a passo em [docs/mcp.md](docs/mcp.md).

O `npm run importar` traz as tarefas do `tarefas.md` do vault para o banco (veja [docs/local.md](docs/local.md#importar-o-tarefasmd)).

## Rodar no notebook

O jeito mais simples é o Docker, que sobe o banco, as migrações e o app:

```bash
git clone https://github.com/ericmartins0203/jarvis
cd jarvis
cp .env.example .env     # troque a senha nas duas linhas
docker compose up -d --build
```

e abra <http://localhost:3000>. O `npm run conferir` diz se está tudo certo e o que falta. O passo a passo, o importador e o que fazer se algo der errado estão em [docs/local.md](docs/local.md).

Para ver com tarefas fictícias, sem banco: `npm install && npm run demo`.

## Desenvolvimento

Precisa de Node 22 ou mais novo.

```bash
npm install
docker compose up -d db migrar   # só o banco
npm run dev
```

```bash
npm test          # regras, parser, vistas e, com DATABASE_URL_TESTE, o banco (Vitest)
npm run typecheck
npm run build
npm run e2e       # os fluxos no navegador, sobre a demo (precisa do build)
npm run auditar   # falhas conhecidas que chegam ao app
```

Os testes de navegador usam o Chrome instalado. No WSL, sem ele: `npx playwright install --with-deps chrome`.

- `prisma/schema.prisma` e `prisma/migrations/`: o banco. `src/lib/banco.ts` cria o cliente.
- `src/lib/tarefas/`: `regras.ts` (validação, adiar, concluir), `repositorio-banco.ts` e `repositorio-memoria.ts` (a demo), `visao.ts` (os recortes das telas), `parser.ts` e `importacao.ts` (o `tarefas.md`).
- `src/lib/horas/`: `registro.ts` (lê o arquivo do hook), `regras.ts`, `visao.ts` e os repositórios. A conta do tempo é `atividade/calculo.mjs`, a mesma do resumo no terminal.
- `e2e/`: os fluxos que já quebraram, no navegador. Cada teste liga a própria demo, com o relógio numa quarta-feira fixa.
- `src/app/tarefas/`: as telas; `acoes.ts` são as Server Actions que gravam.
- Next.js 16, React 19, Prisma 7, Postgres 18, Tailwind 4, TypeScript.

Os testes do banco rodam contra um Postgres de verdade:

```bash
DATABASE_URL_TESTE=postgresql://jarvis:SENHA@127.0.0.1:5432/jarvis_teste npm test
```

Eles apagam as tabelas antes de cada teste. Use um banco só para isso, nunca o `jarvis`.

## Configuração

| Variável | Para quê |
|---|---|
| `POSTGRES_PASSWORD` | Senha do Postgres (só letras e números). |
| `DATABASE_URL` | Onde o app fora do Docker e o importador acham o banco. |
| `MCP_DB_PASSWORD` | Senha do usuário restrito do servidor MCP, opcional. Veja [docs/mcp.md](docs/mcp.md). |
| `SECOND_BRAIN_PATH` | Pasta do vault. Só o importador usa. Aceita `~`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Credenciais do Google Agenda, opcionais. Veja [docs/google-agenda.md](docs/google-agenda.md). |
| `JARVIS_URL` | O endereço em que você abre o JARVIS, também usado na volta do Google. Fora ele, só `localhost` e `127.0.0.1` são aceitos. Padrão: `http://localhost:3000`. |
| `JARVIS_DONO` | Na VPS, o seu login no Tailscale: só ele abre a tela. Obrigatória quando a `JARVIS_URL` é https. Veja [docs/vps.md](docs/vps.md). |
| `JARVIS_ATIVIDADE` | Pasta do registro de atividade, para as sugestões de horas, opcional. Veja [docs/horas.md](docs/horas.md). |
| `JARVIS_USUARIO` | `UID:GID` do container do app, se o seu usuário no WSL não for o 1000. |
| `JARVIS_TZ` | Fuso usado para "hoje" e para a semana. Padrão: `America/Sao_Paulo`. |
| `JARVIS_DEMO` | `1` usa tarefas fictícias na memória, sem banco. |
| `JARVIS_PORTA`, `JARVIS_DB_PORTA` | Portas no notebook (`docker compose`). Padrão: `3000` e `5432`. |

## Servidor

Na VPS, o JARVIS roda como no notebook, com `docker compose up -d --build`. A tela abre em https no celular, só pela rede Tailscale e só para o dono: o app confere quem pede. Da VPS vazia à tela, com a atualização e a volta: [docs/vps.md](docs/vps.md).

O banco vai todo dia, criptografado, para um armazenamento S3 compatível: [docs/backup.md](docs/backup.md). O deploy por um botão no GitHub Actions é opcional: [docs/deploy.md](docs/deploy.md).

## Formato do tarefas.md

O importador entende o formato da skill `tarefas` do vault, com inline fields do Dataview:

```markdown
- [ ] Revisar o PR do cliente [prazo:: 2026-12-04] [prio:: alta] [projeto:: site-cliente] [est:: 1h30] [adiada:: 1]
- [x] Fechar a edição [prazo:: 2026-11-26] [feito:: 2026-11-26]
```

Só o texto é obrigatório. `prio` é `alta`, `media` (padrão) ou `baixa`; `est` aceita `15m`, `1h`, `2h30`; `hora` aceita `09:30`. Linhas dentro de comentários HTML e de blocos de código são ignoradas.
