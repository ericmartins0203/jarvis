---
id: 005
title: "As sugestões de horas, na VPS"
status: rascunho
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 005 — As sugestões de horas, na VPS

**Risco:** A · **Depende de:** 004

## Problema

As sugestões de horas saem do registro que o Claude Code grava no notebook. Com o JARVIS só na VPS, o app não vê esse arquivo, e a tela de horas fica com o cronômetro e o lançamento à mão.

## Solução

Enquanto estiver ligado, o notebook manda o registro para a VPS pela rede Tailscale, sozinho. O app lê a pasta como hoje. Nada se perde na espera: o registro continua no notebook, e a tela lembra as sugestões das últimas cinco semanas.

## Critérios de aceite

- **CA-01** — Um evento novo no notebook aparece no app em até 30 minutos. Sem rede, ou com a VPS fora, nada trava, e o atraso é coberto sozinho quando ela volta.
- **CA-02** — O envio nunca apaga nem encurta o que já está na VPS, mesmo que o arquivo do notebook suma.
- **CA-03** — A chave do envio só grava na pasta do registro. Não abre terminal nem lê outra coisa.
- **CA-04** — O Claude Code não espera o envio: o hook continua igual.
- **CA-05** — A tela de horas diz quando chegou o último evento. Com 3 dias úteis sem nenhum, avisa que o registro pode ter parado.
- **CA-06** — Um comando desliga o envio e diz como apagar o que está na VPS.
- **CA-07** — `docs/atividade.md` deixa de dizer que nada sai do notebook e lista o que vai, para onde e por qual caminho.

## Decisões

- **Mandar o arquivo como ele é,** em vez dos totais do dia: a conta do tempo continua uma só, e o app não muda.
- **O que vai:** horário, tipo de evento, nome ou apelido do projeto e hash do commit. Ramo e arquivo, só dos projetos marcados como próprios. Nunca texto, comando ou conteúdo.

## Fora de escopo

Registrar trabalho fora do Claude Code; mandar para qualquer lugar que não seja a própria VPS.

## Dúvidas em aberto

- O registro pode sair do notebook para a VPS? Os apelidos dos projetos de cliente precisam estar definidos antes.

## Histórico

- 2026-12-25 — rascunho criado.
