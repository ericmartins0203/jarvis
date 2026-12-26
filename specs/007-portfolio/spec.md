---
id: 007
title: "Quem abre o repositório entende em um minuto"
status: rascunho
classificacao: pontual
projeto: jarvis
criado: 2026-12-25
---

# 007 — Quem abre o repositório entende em um minuto

**Risco:** C · **Depende de:** nada

## Problema

O repositório é público e é a melhor amostra do projeto. Quem chega encontra um README só em português, que descreve telas e comandos, mas não o que foi difícil nem por que é assim. Não há descrição, temas, licença, nem um jeito de ver funcionando sem instalar.

## Solução

Em inglês primeiro, com o português ao lado: o que é, uma animação curta, o link da demonstração, três destaques técnicos com número e as decisões que valem uma conversa.

## Critérios de aceite

- **CA-01** — Nas primeiras 20 linhas do `README.md`, em inglês: uma frase do que é, uma animação de até 5 MB do modo demo e os links para a demonstração e para o `README.pt-BR.md`.
- **CA-02** — Três destaques técnicos, cada um com um número medido e o link da decisão.
- **CA-03** — Um diagrama das quatro partes (Claude, vault, app e notebook), que o GitHub desenha na página.
- **CA-04** — `docs/decisoes/` tem cinco registros de até 25 linhas, com contexto, decisão e consequência: tarefas no banco e conhecimento no Git; app sem chat próprio; MCP com permissão mínima; horas a partir de fatos; tela só na rede privada.
- **CA-05** — A demonstração abre num link, com dados fictícios e sem ligação com a VPS. Ela não grava: quem tenta lê que é uma demonstração. Nada que um visitante digite aparece para outro.
- **CA-06** — No GitHub: descrição, temas, link da demonstração e licença.
- **CA-07** — Nenhum dado pessoal nos textos, nas imagens, na animação ou na demonstração.

## Decisões

- **A demonstração mora fora da VPS:** nada público divide máquina com dado de verdade, além do MCP.
- **Só leitura:** no modo demo, a memória do servidor é a mesma para todos os visitantes.
- **Licença MIT,** escolhida pelo Eric: a mais comum em portfólio.
- **A demonstração fica na Vercel,** escolhida pelo Eric, no plano grátis da conta dele. Vai como app Next.js, sem Docker: a demo não usa banco, e a Vercel reconhece o Next.js mesmo com o `Dockerfile` na raiz ([documentação](https://vercel.com/kb/guide/does-vercel-support-docker-deployments)). Lá, precisa de `JARVIS_DEMO=1` e da `JARVIS_URL` com o endereço dela, que o app confere.

## Fora de escopo

Traduzir a interface, site próprio, vídeo narrado.

## Histórico

- 2026-12-25 — rascunho criado.
- 2026-12-25 — o Eric escolheu a licença MIT e a Vercel; não há mais dúvida em aberto.
