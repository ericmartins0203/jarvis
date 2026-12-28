---
id: 001
title: "Ensaio no notebook"
status: revisao
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 001 — Ensaio no notebook

**Risco:** B · **Depende de:** nada

## Problema

São treze PRs prontos e nada provado fora do CI. O que falta provar está espalhado em dez notas de passagem, e cada surpresa só apareceria no uso. Quando algo falha, o jeito hoje é copiar log de container, que pode levar dado pessoal junto.

## Solução

Um comando, `npm run conferir`, que olha a instalação e diz, linha a linha, o que está certo, o que falta e como arrumar. A saída pode ser colada numa conversa: não leva dado nenhum. Junto, um roteiro de uma sentada, com o resultado esperado de cada passo.

O notebook é ensaio. Nada criado ali é definitivo, e o `tarefas.md` continua valendo até a virada (004).

## Critérios de aceite

- **CA-01** — Com tudo certo, `npm run conferir` mostra uma linha por item com `ok` e sai com código 0. Itens: Docker no ar; `.env` com a senha trocada; banco e app saudáveis; migrações aplicadas; a tela respondendo; registro de atividade instalado, com a data do último evento; o app lendo a pasta do registro; agenda conectada.
- **CA-02** — O que é opcional e não foi ligado aparece como `não ligado` e não muda o código de saída. O que está quebrado aparece como `falta`, com o comando que resolve, e o código é 1.
- **CA-03** — A saída nunca mostra senha, token, texto de tarefa, nome de projeto, compromisso, e-mail ou endereço. Um teste roda o comando com tudo isso presente e procura cada um.
- **CA-04** — Sem Docker, sem `.env` ou com o banco parado, termina em até 15 s, com uma frase por problema e sem rastro de erro do Node.
- **CA-05** — `docs/ensaio.md` tem até 10 passos, na ordem, cada um com o que deve aparecer e o que mandar se não aparecer.
- **CA-06** — Todo item marcado "não verificado" nas passagens está no roteiro, na lista "só na VPS" ou na lista "não vale provar", com o motivo.

## Fora de escopo

- Consertar o que o ensaio achar: cada falha vira uma correção à parte.
- O MCP local, por stdio: o 003 o substitui, e provar o Claude Desktop agora seria trabalho perdido.
- O celular, que entra com a VPS (002).

## Histórico

- 2026-12-25 — rascunho criado.
- 2026-12-25 — aprovada pelo Eric; implementação começou.
- 2026-12-25 — código pronto, em revisão no PR.
