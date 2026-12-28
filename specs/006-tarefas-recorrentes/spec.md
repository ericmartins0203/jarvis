---
id: 006
title: "Tarefas que se repetem"
status: rascunho
classificacao: estrutural
projeto: jarvis
criado: 2026-12-25
---

# 006 — Tarefas que se repetem

**Risco:** B · **Depende de:** 004

## Problema

Boa parte da rotina se repete: toda segunda, todo dia 5. O JARVIS não sabe repetir. Cada vez precisa ser criada à mão, e o que depende de lembrar de criar se perde.

## Solução

Uma tarefa pode ter uma repetição, e concluir uma cria a próxima. Só existe uma aberta por vez: atrasar não empilha cópias.

## Histórias de usuário

1. Quero dizer "toda segunda e quinta" uma vez só.
2. Quero adiar ou pular uma, sem mexer nas outras.
3. Quero desfazer uma conclusão sem querer e não ficar com duas.

## Critérios de aceite

- **CA-01** — Repetições: todo dia útil; nos dias da semana escolhidos; a cada N semanas; todo mês, no dia D. Toda repetição exige prazo.
- **CA-02** — Com "segunda e quinta", concluir a de 04/01 cria a de 07/01, com o mesmo texto, horário, estimativa, prioridade e projeto, e zero adiamentos.
- **CA-03** — Concluir com atraso cria a próxima na primeira data da regra depois de hoje. Ela nunca nasce atrasada.
- **CA-04** — "Todo dia 31" cai no último dia dos meses curtos e volta ao 31 no mês seguinte.
- **CA-05** — Nunca há duas abertas da mesma repetição, nem com dois cliques, duas abas ou o Claude e a tela ao mesmo tempo. Quem garante é o banco.
- **CA-06** — Mudar o dia ou o horário vale só para aquela. Mudar texto, estimativa, prioridade, projeto ou a regra vale dali em diante.
- **CA-07** — Apagar pergunta: "só esta", que pula para a próxima, ou "a repetição toda".
- **CA-08** — Reabrir a que acabou de ser concluída apaga a próxima, se ninguém mexeu nela. Se mexeu, a reaberta volta como tarefa comum, e a tela avisa.
- **CA-09** — Tirar a repetição deixa a atual como tarefa comum.
- **CA-10** — Pelo Claude, criar aceita a repetição, listar mostra, e concluir devolve também a próxima.
- **CA-11** — Exportar e importar (004) guardam a regra.

## Seams de teste

- As regras puras de data — pega: CA-01 a CA-04; não pega: concorrência.
- O repositório, no banco e na memória — pega: CA-05 a CA-09 e CA-11.
- O cliente do MCP — pega: CA-10.

## Decisões

- **A próxima nasce ao concluir, não por um relógio:** sem serviço agendado, e a lista não enche sozinha.
- **Quatro regras fechadas,** em vez do formato completo dos calendários: cobrem a rotina e cabem no editor.

## Fora de escopo

Mostrar as próximas no calendário, hábitos com contagem de sequência, repetir mais de uma vez por dia.

## Dúvidas em aberto

- Quais são as cinco primeiras repetições de verdade? Se alguma não couber nas quatro regras, o CA-01 muda.

## Histórico

- 2026-12-25 — rascunho criado.
