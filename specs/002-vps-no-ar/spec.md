---
id: 002
title: "VPS no ar, com a tela no celular"
status: revisao
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 002 — VPS no ar, com a tela no celular

**Risco:** A · **Depende de:** `01-base.sh` e `02-tailscale.sh` rodados

## Problema

O servidor está contratado e parado. O guia atual começa pelo deploy automático: pede uns vinte passos e seis segredos no GitHub antes de a primeira tela abrir.

E o app confere o endereço do pedido, não a pessoa. Se a porta da tela for publicada na internet por engano, quem chegar vê tudo.

## Solução

Na VPS, o mesmo comando do notebook: um clone do repositório e `docker compose up -d --build`. A tela abre em https no celular e no notebook, só dentro da rede Tailscale. O app passa a conferir quem pede, pelo cabeçalho que o Tailscale Serve preenche. O deploy pelo GitHub Actions, já pronto, vira opcional.

## Critérios de aceite

- **CA-01** — Com os dois scripts rodados, o guia leva à tela aberta no celular em até 6 comandos, sem segredo no GitHub, sem chave SSH nova e sem porta aberta para a internet.
- **CA-02** — Com `JARVIS_DONO` definido, página, API ou gravação sem o cabeçalho `Tailscale-User-Login`, ou com outro login, recebe 403 sem dado nenhum. Vale também para `Host: localhost`.
- **CA-03** — Nada responde sem identidade, nem se o app está de pé. O healthcheck do container se identifica com o `JARVIS_DONO`, que ele já conhece.
- **CA-04** — Sem `JARVIS_DONO`, no notebook e na demo, nada muda.
- **CA-05** — Com o Funnel ligado de propósito na porta da tela, um acesso de fora recebe o 403 do CA-02.
- **CA-06** — Depois de reiniciar a VPS, banco, app e endereço voltam sozinhos.
- **CA-07** — O primeiro backup sai da VPS e `restaurar.sh --teste` passa, antes de existir ali dado que não possa se perder.
- **CA-08** — O guia diz como atualizar, como voltar à versão anterior e o que fazer se a migração já rodou.
- **CA-10** — Sem `JARVIS_DONO`, fora da demo, o app recusa tudo o que vem por https, seja pela `JARVIS_URL`, seja por um proxy à frente, e diz qual variável falta.
- **CA-11** — Outro site, aberto no aparelho do dono, não grava nada no JARVIS nem consegue mostrá-lo dentro de uma moldura.
- **CA-09** (Eric) — A agenda conecta pelo endereço novo. Se o Google recusar o endereço, o resto segue sem ela, e o caso vira correção à parte.

## Decisões

- **A tela fica na porta 8443; a 443 fica livre para o MCP (003).** O Claude chama conectores pela 443.
- **O cabeçalho de identidade é confiável** porque o Serve apaga o que vier forjado, o Funnel não o preenche e o app só ouve em `127.0.0.1`.
- **`Host: localhost` não prova nada na VPS:** quem chega pelo Serve escolhe o `Host`. Por isso, ali, a identidade vale para tudo.
- **A máquina não pode expirar na rede.** Por padrão, o Tailscale desconecta cada máquina depois de 180 dias. Com o SSH fechado para a internet, seria ficar trancado do lado de fora.
- **Deploy à mão.** O do Actions guarda no GitHub uma chave que equivale a root. Só compensa quando atualizar à mão incomodar.

## Fora de escopo

- Deploy pelo Actions e imagens no GHCR.
- O registro de atividade do notebook (005). Até lá, na VPS, as horas entram pelo cronômetro e à mão.
- O MCP (003).

## Histórico

- 2026-12-25 — rascunho criado.
- 2026-12-25 — aprovada pelo Eric; implementação começou.
- 2026-12-25 — acrescentados: o CA-10, porque esquecer a variável deixaria a tela aberta sem nenhum aviso; o CA-11, porque a identidade vem da rede, e qualquer site aberto no celular a usaria; e a decisão sobre a máquina que expira na rede.
- 2026-12-25 — na revisão, caiu a exceção da `/api/saude` (CA-03): o Next limpa alguns endereços (`.rsc`, `/_next/data`) antes de chamar o porteiro, e a exceção deixava passar mais do que ela. O CA-10 passou a cobrir também um proxy em https à frente do app, para quem esquecer as duas variáveis.
- 2026-12-25 — código pronto, em revisão no PR. O que depende da VPS (CA-01, CA-05, CA-06, CA-07 e CA-09) espera o Eric.
