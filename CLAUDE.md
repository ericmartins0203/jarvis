# JARVIS — notas para o agente

App local (Next.js 16) do assistente pessoal do Eric. Lê o second brain, um repo privado separado, pelo caminho em `SECOND_BRAIN_PATH`.

## Regras

- **Repo público.** Nada de dado pessoal aqui: nenhuma tarefa, nome de cliente, e-mail ou valor reais em código, teste, fixture, screenshot ou commit. Teste e demo usam dados fictícios (`fixtures/demo/`).
- **O vault é só leitura** por enquanto. Quem escreve no `tarefas.md` é a skill `tarefas` do vault. Escrita vinda do app vai passar por "ações pendentes" com aprovação (roadmap, Etapa 1).
- **Formato das tarefas:** o da skill `tarefas` do vault (inline fields do Dataview). Se o formato mudar lá, atualize `src/lib/tarefas/parser.ts` e os testes.
- **Datas** são strings `AAAA-MM-DD`; "hoje" sai de `hojeNoFuso()` (America/Sao_Paulo). Não use `new Date()` para comparar dias.
- Código, UI e commits em português; commits no formato `tipo(escopo): resumo`.
- Next.js 16 mudou APIs (ex.: `searchParams` é Promise, `connection()` no lugar de `unstable_noStore`). Antes de usar uma API do Next, confira a documentação em `node_modules/next/dist/docs/`.

## Antes de abrir PR

`npm test && npm run typecheck && npm run build`.

## Material para posts

O Eric publica sobre o projeto no LinkedIn. Todo PR termina com a seção "Para posts" do modelo (`.github/pull_request_template.md`), preenchida com o que esse PR rende:

- **Problema:** o que doía, em uma frase.
- **Decisão:** o que foi escolhido, o que ficou de fora e por quê.
- **Números:** só o que foi medido (testes, tempo, custo, latência, acerto).
- **Imagem:** captura do modo demo, nunca com dado real.
- **Lição:** o que surpreendeu ou deu errado.

PR só de manutenção: escreva "nada novo". O PR é público, então nada de dado pessoal ali. Depois do merge, a ficha entra na nota de carreira do JARVIS no vault (`20-areas/carreira/jarvis.md`), por PR no vault.
