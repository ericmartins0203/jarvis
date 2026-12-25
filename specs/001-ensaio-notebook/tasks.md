# 001 — Tarefas

**Spec:** [spec.md](spec.md)
**Modo:** inline

| Verificação | Comando | Para ver uma falha inteira |
|---|---|---|
| Tipos | `npm run typecheck` | (já mostra só os erros) |
| Testes | `npx vitest run --reporter=dot` | `npx vitest run scripts/conferir.test.mjs -t "<nome>"` |
| Build | `npm run build > /tmp/build.log 2>&1; echo "exit=$?"` | `cat /tmp/build.log` |

### Tarefa 1 — O comando diz a verdade sobre a instalação

**CAs:** CA-01, CA-02, CA-03, CA-04 · **Depende de:** nenhuma · **Arquivos:** `scripts/conferir.mjs`, `scripts/conferir.test.mjs`, `atividade/comum.mjs`

- [x] Testes com um `docker` de mentira, um app de mentira e uma pasta de usuário temporária
- [x] `scripts/conferir.mjs`, Node puro, sem dependência
- [x] No CI, contra o Docker de verdade: tudo certo, e com o banco parado

### Tarefa 2 — O roteiro de uma sentada

**CAs:** CA-05, CA-06 · **Depende de:** Tarefa 1 · **Arquivos:** `docs/ensaio.md`, `docs/local.md`, `README.md`

- [x] Até 10 passos, com o que deve aparecer e o que mandar
- [x] O destino de cada "não verificado" das passagens
