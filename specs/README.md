# Specs do JARVIS

Entrega que não é um ajuste pequeno começa aqui: o que muda, por quê e como saber que ficou pronta. Sem spec aprovado, não há código.

## Fluxo

- Uma pasta por entrega: `NNN-nome/spec.md` (o quê), `plan.md` (como, só nas estruturais), `tasks.md` (passos) e `review.md` (achados da revisão).
- O `status`, no topo do `spec.md`, é o portão: `rascunho → aprovada → planejada → implementando → revisao → concluida`. Quem aprova é o Eric.
- Critério de aceite tem número fixo (`CA-01`), e o teste que o prova leva o número no nome.
- Se o código precisar de algo diferente, o spec muda antes, com data no histórico.

## Ordem

| Onda | Specs | Para quê |
|---|---|---|
| 1. Uma lista só | 001 → 002 → 003 → 004 | O JARVIS ligado na VPS, no celular, com o Claude lendo e gravando no mesmo lugar |
| 2. Firmar o uso | 005 → 006 | Horas de volta na VPS e o que se repete na rotina |
| Paralelo | 007, 008 | Não dependem de nada; preenchem a espera pela onda 1 |
| Depois | 009 | Conforto |

Uma entrega por vez. O 004 só começa com o 002 e o 003 provados em uso.

## Quanto esforço cada uma merece

O **risco** diz quanto testar:

| Risco | O que pode dar errado | Prova exigida |
|---|---|---|
| A | Perder ou vazar dado, ou decidir pelo dono | Casos de erro um a um, e um revisor que não viu a construção |
| B | Mostrar número ou estado errado | A conta conferida por outro caminho |
| C | Ficar feio ou incômodo | Captura de tela, e segue |

O **tamanho e o risco** dizem quem trabalha e o teto de tokens:

| | Risco B ou C | Risco A |
|---|---|---|
| Pontual | 1 agente · 150 mil | 1 agente e 1 revisor · 300 mil |
| Estrutural | executor e 1 revisor · 500 mil | o mesmo, com uma segunda revisão só das correções · 700 mil |

- Com 80% do teto gasto, o trabalho para e mostra o que falta. Cortar ou continuar é decisão do Eric.
- O que a revisão achar e não for bloqueante vira issue, não mais uma rodada.
- PR de até 600 linhas de código, fora testes, imagens e lockfile. Maior que isso, divide.

## Pronto e em uso

- **Pronto:** mergeado, com evidência para cada CA.
- **Em uso:** provado na máquina de verdade, pelo Eric. Só isso libera a entrega seguinte da onda.

A nota em `docs/passagens/` fica para trabalho que termina pela metade. No resto, o spec e o PR bastam.
