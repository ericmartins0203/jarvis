# 002 — Revisão

**Spec:** [spec.md](spec.md) · **Quem:** um revisor que não viu a construção, em 25/12/2026

| # | Achado | Gravidade | O que foi feito |
|---|---|---|---|
| 1 | Migração que falha derrubava a tela: o Compose tira o app antigo antes de migrar (CA-08) | Bloqueante | O CI já tinha acusado. O guia migra à parte, antes de trocar o app |
| 2 | A exceção da `/api/saude` deixava passar também `/api/saude.rsc` e `/_next/data/x/api/saude.json`, que o Next limpa antes de chamar o porteiro (CA-02, CA-03). Nada vazava nem gravava | Bloqueante | A exceção e a rota saíram. O healthcheck se identifica como o dono |
| 3 | O teste do CA-03 provava a função, não o app | Não bloqueante | O CI pede esses endereços à imagem de verdade |
| 4 | Sem `JARVIS_URL` e sem `JARVIS_DONO`, um pedido vindo do Funnel com `Host: localhost` lia as tarefas | Não bloqueante | Sem dono, o que vem por https é recusado (CA-10) |
| 5 | Colar de novo o bloco do `.env` criaria outra senha, e o banco só aceita a primeira | Não bloqueante | O bloco não escreve por cima, e o guia diz como corrigir |
| 6 | No deploy pelo Actions: o primeiro não tem versão anterior para voltar, e os scripts de backup mudam de pasta | Não bloqueante | Dito no `docs/deploy.md` |

**Para o 003:** todos os containers dividem uma rede, e de dentro dela dá para forjar a identidade. Virou o CA-15 de lá.

**Tentado e não quebrado:** 58 endereços escritos à mão, 30 conjuntos de cabeçalhos, 9 métodos e 5 valores de `Host`; gravação disparada por outro site, com a identidade do dono presente; moldura.

**Só a VPS confirma:** o que o Tailscale faz com o cabeçalho, com o Serve e com o Funnel.
