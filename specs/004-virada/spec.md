---
id: 004
title: "A virada: uma lista de tarefas só"
status: rascunho
classificacao: estrutural
projeto: jarvis
criado: 2026-12-25
---

# 004 — A virada: uma lista de tarefas só

**Risco:** A · **Depende de:** 002 e 003 em uso

## Problema

Há duas listas: o `tarefas.md`, que o Claude e o resumo da manhã leem, e o banco, que a tela mostra. Nenhuma das duas é confiável, e o que se muda numa não aparece na outra.

## Solução

Numa data marcada, o banco vira a única lista. Antes, uma triagem rápida das tarefas abertas. Depois, as skills do vault passam a usar o conector do JARVIS. O caminho de volta fica pronto e ensaiado antes: `npm run exportar` escreve o `tarefas.md` de novo a partir do banco.

## Histórias de usuário

1. Quero anotar e concluir em um lugar só, pela tela ou pelo Claude.
2. Quero começar com uma lista limpa, sem tarefa vencida que já não vale.
3. Quero poder voltar atrás em minutos, se a rotina piorar.

## Critérios de aceite

**Portões**

- **CA-01** — A virada só começa com: backup restaurado em teste (002, CA-07), leitura e gravação pelo celular (003, CA-13) e a volta ensaiada (CA-08).

**Dados**

- **CA-02** — Depois de importar, as abertas no JARVIS são as do arquivo menos as descartadas na triagem, com o mesmo prazo, horário, prioridade, projeto, estimativa e número de adiamentos. O importador mostra a conta: lidas, descartadas, gravadas.
- **CA-03** — O arquivo do `npm run exportar`, importado num banco vazio, recria as mesmas tarefas. A única perda é o status "fazendo", que volta como "a fazer"; essas saem listadas no fim.
- **CA-11** — Depois da triagem, toda tarefa com prazo tem estimativa. Sem ela, a carga do dia e o planejado × realizado não dizem nada.

**Skills, no vault**

- **CA-04** — `tarefas`, `briefing` e `revisao-semanal` leem e gravam pelo conector. As regras do vault mudam junto: nenhuma skill toca no `tarefas.md`, e não é mais preciso dizer "no JARVIS".
- **CA-05** — O resumo da manhã seguinte traz as mesmas atrasadas e as mesmas de hoje que a tela.
- **CA-06** — Com o JARVIS fora do ar, o resumo sai mesmo assim: diz em uma linha que as tarefas não responderam, e não usa o arquivo antigo.
- **CA-07** — Cada tarefa agendada tem só os conectores de que precisa, e o do JARVIS é o que só lê.

**Volta**

- **CA-08** — Em até 5 minutos: exportar, repor o arquivo e desfazer a mudança das skills. Vale por 14 dias.

**Um lugar só**

- **CA-09** — O `tarefas.md` vai para o arquivo morto, com uma linha dizendo onde as tarefas estão, sem deixar link quebrado no vault.
- **CA-10** — O JARVIS do notebook é desligado, e o MCP local sai do Claude Code, trocado pelo conector.

## Seams de teste

- `importar` e `exportar`, contra um Postgres de teste e um vault fictício — pega: CA-02 e CA-03; não pega: as skills.
- As skills, rodadas contra um JARVIS com dados fictícios, no ar e fora do ar — pega: CA-04 a CA-06.
- A rotina de verdade, nos dois primeiros dias úteis — pega: CA-05 e CA-07.

## Decisões

- **De uma vez, sem manter as duas listas em dia:** sincronizar pediria resolver conflito entre elas, por causa de poucos dias.
- **No notebook fica só o desenvolvimento,** com dados fictícios.
- **Catorze dias de volta garantida:** a rotina inteira passa duas vezes, com o resumo diário e a revisão semanal.

## Fora de escopo

Recorrentes (006), plano do dia na página inicial, o registro de atividade na VPS (005).

## Dúvidas em aberto

- Na revisão semanal agendada, ao responder "pode aplicar", dá para ligar o conector que grava naquela mesma conversa? Se não, a revisão termina pedindo uma conversa nova. O teste curto do 003 responde.

## Histórico

- 2026-12-25 — rascunho criado.
