---
id: 009
title: "Quadro por status"
status: rascunho
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 009 — Quadro por status

**Risco:** C · **Depende de:** nada (na fila, vem depois do 006)

## Problema

A tarefa já tem status (a fazer, fazendo, feita), mas ele só muda dentro do editor, e nenhuma tela mostra o que está em andamento. É o que falta para o "Trello pessoal" do pedido original.

## Solução

Uma vista nova em `/tarefas`, "Quadro", com três colunas. Arrastar o cartão muda o status. No celular e no teclado, o cartão tem "Mover para".

## Critérios de aceite

- **CA-01** — A vista mostra A fazer, Fazendo e Feita, cada uma com a quantidade e a soma das estimativas. Projeto, prioridade e busca filtram como nas outras vistas, e a vista fica na URL.
- **CA-02** — A fazer e Fazendo seguem a ordem da Lista. Feita mostra as dos últimos 7 dias, até 20.
- **CA-03** — Soltar em outra coluna muda o status e entra no histórico. Em Feita, conclui com o dia de hoje; saindo de Feita, reabre. Dia e horário não mudam, e não conta como adiar.
- **CA-04** — Se a tarefa mudou no meio, pela mão do Claude ou de outra aba, nada é sobrescrito: o cartão volta para onde ela está, e a tela diz por quê.
- **CA-05** — Sem mouse, "Mover para" faz o mesmo, e o foco continua no cartão.
- **CA-06** — Com mais de 3 em Fazendo, a coluna avisa quantas são. Só avisa: não impede.
- **CA-07** — Em 390 px, uma coluna por vez, sem rolagem lateral.
- **CA-08** — Soltar na mesma coluna não faz nada. Com o servidor fora, o cartão volta e o erro aparece.

## Fora de escopo

Criar ou renomear colunas, ordenar à mão dentro da coluna, arrastar com o dedo, limite que bloqueia.

## Histórico

- 2026-12-25 — rascunho criado.
