# 002 — Tarefas

**Spec:** [spec.md](spec.md)
**Modo:** inline, com um revisor que não viu a construção

| Verificação | Comando | Para ver uma falha inteira |
|---|---|---|
| Tipos | `npm run typecheck` | (já mostra só os erros) |
| Testes | `npx vitest run --reporter=dot` | `npx vitest run src/proxy.test.ts -t "<nome>"` |
| Build | `npm run build > /tmp/build.log 2>&1; echo "exit=$?"` | `cat /tmp/build.log` |
| Scripts | `shellcheck infra/vps/*.sh` | (já mostra só os erros) |

### Tarefa 1 — O app confere quem pede

**CAs:** CA-02, CA-03, CA-04, CA-05, CA-10 · **Depende de:** nenhuma · **Arquivos:** `src/lib/acesso.ts`, `src/proxy.ts`, `src/app/api/saude/route.ts`, `Dockerfile`, `compose.yaml`, `scripts/conferir.mjs`

- [x] Testes do porteiro: sem cabeçalho, outro login, `Host: localhost`, gravação, vizinhos de `/api/saude`, sem a variável
- [x] O porteiro passa a valer para tudo, sem exceção por caminho além de `/api/saude`
- [x] No CI, com a imagem de verdade: só o dono abre, e o container continua saudável

### Tarefa 2 — Da VPS vazia à tela no celular

**CAs:** CA-01, CA-06, CA-07, CA-08 · **Depende de:** Tarefa 1 · **Arquivos:** `docs/vps.md`, `docs/backup.md`, `docs/deploy.md`, `infra/vps/*.sh`

- [x] O guia, em até 6 comandos, e como atualizar, voltar e restaurar
- [x] `git` no `01-base.sh` e a expiração da máquina no `02-tailscale.sh`
- [x] No CI: tudo volta depois de reiniciar o Docker, e a versão antiga sobe com o banco já migrado

### Tarefa 3 — Provar na VPS (Eric)

**CAs:** CA-01, CA-05, CA-06, CA-07, CA-09 · **Depende de:** Tarefa 2

- [ ] Tela no celular, porta trancada, reinício, backup restaurado em teste e agenda
