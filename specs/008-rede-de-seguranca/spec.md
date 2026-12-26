---
id: 008
title: "Rede de segurança do repositório"
status: revisao
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 008 — Rede de segurança do repositório

**Risco:** B · **Depende de:** nada

## Problema

Os testes de navegador que acharam os piores defeitos (clique duplo, foco, arrastar) vivem fora do repositório e somem no fim de cada sessão. Cada revisão os escreve de novo, e boa parte do custo vai nisso. Além disso, as actions do CI estão por tag, e ninguém avisa quando uma dependência ganha uma falha conhecida.

## Solução

Um conjunto curto de testes de navegador no CI, sobre a demo, e o básico de cuidado: dependências vigiadas, actions fixadas e a `main` protegida.

## Critérios de aceite

- **CA-01** — O CI percorre, na demo: criar tarefa pelo teclado; concluir e reabrir; arrastar na semana; confirmar uma sugestão com clique duplo sem decidir a seguinte; a página inicial sem rolagem em 1280×800; as telas sem rolagem lateral em 390 px.
- **CA-02** — Tudo isso leva até 3 minutos e não usa rede externa. Quando falha, a captura da tela fica guardada no CI.
- **CA-03** — Tirar a trava de clique duplo faz o teste dela falhar.
- **CA-04** — Toda action está fixada por SHA, com a versão em comentário.
- **CA-05** — O Dependabot abre no máximo um PR por semana para cada tipo: npm, actions e imagens.
- **CA-06** — Falha conhecida alta ou crítica que chega à imagem do app reprova o CI. As que só existem na imagem de migração ficam numa lista, com o motivo.
- **CA-07** — Nenhum guia ou comentário cita as "Etapas" do plano antigo.
- **CA-08** (Eric) — A `main` só aceita merge com o CI verde, e o GitHub barra segredo enviado por engano.

## Fora de escopo

Testar todas as telas, medir cobertura, testar contra o Google ou o Claude de verdade.

## Histórico

- 2026-12-25 — rascunho criado. Hoje o `npm audit` acusa falhas altas no `mysql2` e no `effect`, que vêm com o Prisma e só entram na imagem de migração.
- 2026-12-25 — aprovada pelo Eric; implementação começou.
- 2026-12-25 — código pronto, em revisão no PR. O CA-08 espera o Eric.
