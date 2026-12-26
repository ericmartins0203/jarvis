# 008 — Tarefas

**Spec:** [spec.md](spec.md)
**Modo:** inline

| Verificação | Comando | Para ver uma falha inteira |
|---|---|---|
| Navegador | `npm run build && npm run e2e` | a captura fica em `test-results/` |
| Testes | `npx vitest run --reporter=dot` | `npx vitest run scripts -t "<nome>"` |
| Dependências | `npm run auditar` | (já diz o que é e onde) |

### Tarefa 1 — Os fluxos que já quebraram, no CI

**CAs:** CA-01, CA-02, CA-03 · **Depende de:** nenhuma · **Arquivos:** `e2e/`, `playwright.config.ts`, `.github/workflows/ci.yml`

- [x] Cada teste liga a própria demo, com o relógio numa data fixa
- [x] Os seis fluxos, sem rede externa e com captura do que falhar
- [x] Prova: sem cada trava de clique duplo, o teste dela cai

### Tarefa 2 — Dependências e actions

**CAs:** CA-04, CA-05, CA-06, CA-07 · **Depende de:** nenhuma · **Arquivos:** `scripts/auditar.mjs`, `scripts/repositorio.test.mjs`, `.github/`

- [x] Actions por SHA, com um teste que não deixa voltar a ser por tag
- [x] Dependabot: um PR por semana, por tipo
- [x] Auditoria que só reprova o que chega ao app, e a lista do resto com o motivo
- [x] As "Etapas" do plano antigo saem dos guias

### Tarefa 3 — Travar a main (Eric)

**CAs:** CA-08 · **Depende de:** Tarefa 1

- [ ] Em Settings → Rules, a `main` exige PR e os três jobs do CI
- [ ] Em Settings → Advanced Security, alertas do Dependabot e bloqueio de segredo no push
