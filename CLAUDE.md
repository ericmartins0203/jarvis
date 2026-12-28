# JARVIS — notas para o agente

App (Next.js 16) do assistente pessoal do Eric. As tarefas moram num Postgres (Prisma 7); o second brain é um repo privado separado, que o importador lê pelo caminho em `SECOND_BRAIN_PATH`.

## Regras

- **Repo público.** Nada de dado pessoal aqui: nenhuma tarefa, nome de cliente, e-mail ou valor reais em código, teste, fixture, screenshot ou commit. Teste e demo usam dados fictícios (`fixtures/demo/`).
- **Tarefas são estado, não conhecimento:** ficam no banco, não no vault. O vault continua só leitura para o app; o `npm run importar` só lê o `tarefas.md`.
- **Toda gravação passa pelo `Repositorio`** (`src/lib/tarefas/repositorio.ts`), que grava a tarefa e a linha de `mudancas` na mesma transação. As regras (validar, adiar, concluir) são funções puras em `regras.ts`; banco e demo usam as mesmas.
- **Server Actions validam de novo no servidor** (`src/app/tarefas/acoes.ts`). Nada do navegador é confiável.
- **MCP** (`src/mcp/`, guia em `docs/mcp.md`): `criarServidor` não conhece o transporte. O stdout do processo é só do protocolo; log em stderr, sem texto de tarefa, argumento nem mensagem do banco. Coluna ou tabela nova que o MCP use precisa de permissão em `infra/banco/usuario-mcp.sql`; ele não apaga nem lê `mudancas`.
- **Versão:** quem altera a partir de algo que leu passa a `versao` lida; o repositório confere dentro da trava e devolve `TarefaMudou`.
- **Datas** são strings `AAAA-MM-DD` e horas `HH:MM`; "hoje" sai de `hoje()`/`hojeNoFuso()` (America/Sao_Paulo). Não use `new Date()` para comparar dias. No banco, `date` e `time` sem fuso; as conversões estão em `repositorio-banco.ts` (`paraDate`, `paraTime`) e usam só a parte UTC.
- **Migrações:** edite `prisma/schema.prisma` e gere com `npx prisma migrate dev`. Regras que o Prisma não descreve (CHECK) vão escritas à mão no SQL da migração. O CI confere se as migrações batem com o schema.
- **Google Agenda é só leitura** (`src/lib/agenda/`): nenhum escopo de escrita, nenhum evento no banco. O refresh token vai cifrado (`cifra.ts`). `carregarAgenda` nunca lança: falha do Google vira um `estado`, e as tarefas seguem normais. No log, só `registrar()`: nada de token, URL ou título.
- **A home só mostra dado real.** Nada de painel de enfeite ou número inventado; as contas ficam em `src/lib/inicio/resumo.ts` (as das horas, em `src/lib/horas/visao.ts`).
- **O robô** (`src/lib/robo/`): `cena.ts` (luz, material, movimento) é o único arquivo que importa three e só entra por `import()`; `busto.ts` é a forma, feita com as ferramentas de `malha.ts`, sem three. Outra forma por código é outra `FonteDeFigura`; um modelo pronto (GLB) é outro arquivo de cena com a mesma interface `Cena`. Teto: 60 mil triângulos (15 mil no celular), conferido em `busto.test.ts`.
- **Acesso** (`src/proxy.ts`, regra em `src/lib/acesso.ts`): tudo passa pelo porteiro. Com `JARVIS_DONO` (VPS), só entra quem o Tailscale Serve diz ser o dono, seja qual for o `Host`. Sem ele, só este aparelho ou o `JARVIS_URL`, e nada por https. Não use `matcher` nem exceção por caminho: o Next limpa o endereço antes de chamar o porteiro, e liberar um libera os parecidos. O healthcheck se identifica como o dono. As rotas da agenda conferem de novo com `motivoDaRecusa`. Outro container na mesma rede do app consegue forjar o cabeçalho: não ponha ali nada exposto.
- **Formato do tarefas.md:** o da skill `tarefas` do vault (inline fields do Dataview). Se mudar lá, atualize `src/lib/tarefas/parser.ts` e os testes.
- **VPS:** um clone em `/opt/jarvis` e o `compose.yaml` do notebook (`docs/vps.md`). O deploy pelo Actions (`deploy.yml`, `implantar.sh`, `compose.vps.yaml`) é opcional e só manual. O log do Actions é público: nunca imprima ali log do app, endereço ou dado do banco. A migração não volta sozinha: prefira as que o app anterior ainda aguenta. Mudou script de `infra/vps/`? Rode o `shellcheck`; o CI prova backup e restauração com `testar-backup.sh`.
- **Hook de atividade** (`atividade/`): Node puro, sem dependência, sempre em silêncio e com saída 0; nunca o texto do pedido; ramo e nome de arquivo só nos projetos próprios (`docs/atividade.md`).
- **Horas** (`src/lib/horas/`, guia em `docs/horas.md`): fatos antes de anotação. O registro é lido do arquivo e nunca vai para o banco; na tabela `horas` só entra decisão do Eric. A conta do tempo é uma só, `atividade/calculo.mjs` (`.mjs` sem dependência, tipos no `.d.mts`): o terminal e o app usam a mesma, e `temposDaSemana` é a única que gera sugestão. Uma sugestão por dia e projeto e um cronômetro por vez são garantias do banco (EXCLUDE e CHECK na migração). Quem grava passa o número que a tela mostrou; se mudou, recusa. Tudo que possa somar em dobro avisa antes, e a ciência vale só para aquele dia, projeto e tempo. Compare projetos com `lugar`/`chave` (sem maiúsculas) e grave o nome como veio.
- **O segundo clique não decide** (`src/app/horas/duplo-clique.tsx`): nada que grava ou apaga pode aparecer debaixo do cursor nem receber o foco depois de um clique ou Enter. A linha decidida fica no lugar, quem abre uma confirmação vira "Voltar" ali mesmo (`Alternar`) e o foco vai para um lugar sem botão (`useFocoNoLugar`). Nada de trava por tempo.
- **Testes de navegador** (`e2e/`): poucos, sobre a demo, com o relógio fixo de `e2e/relogio.mjs`. Defeito de clique, foco, arrasto ou tamanho de tela ganha um teste aqui, e a prova é vê-lo cair sem a correção. Clique duplo é `mouse.down`/`up` com `clickCount: 2`: o `mouse.click` com 2 dá mais dois cliques.
- **Action nova entra por SHA,** com a versão no comentário (`scripts/repositorio.test.mjs` confere). Falha conhecida fora do app: motivo em `scripts/auditar.mjs`.
- **Índice parcial, não:** o motor do Prisma o lê e o CI pode acusar diferença com o schema. Use `EXCLUDE ... WHERE`, que ele ignora.
- Código, UI e commits em português; commits no formato `tipo(escopo): resumo`.
- Next.js 16 mudou APIs (ex.: `searchParams` é Promise, `connection()` no lugar de `unstable_noStore`, `refresh()` de `next/cache` nas Server Actions). Antes de usar uma API do Next, confira a documentação em `node_modules/next/dist/docs/`.

## Specs

Entrega que não é um ajuste pequeno começa por um spec em `specs/NNN-nome/`. O fluxo, a ordem, o quanto testar e o teto de tokens estão em `specs/README.md`. Sem `status: aprovada`, não há código. O teste que prova um critério leva o `CA-XX` no nome. Se o código precisar de algo diferente, o spec muda antes.

## Antes de abrir PR

`npm test && npm run typecheck && npm run build && npm run e2e`. Para os testes do banco, `DATABASE_URL_TESTE` apontando para um banco descartável.

## Material para posts

O Eric publica sobre o projeto no LinkedIn. Todo PR termina com a seção "Para posts" do modelo (`.github/pull_request_template.md`), preenchida com o que esse PR rende:

- **Problema:** o que doía, em uma frase.
- **Decisão:** o que foi escolhido, o que ficou de fora e por quê.
- **Números:** só o que foi medido (testes, tempo, custo, latência, acerto).
- **Imagem:** captura do modo demo, nunca com dado real.
- **Lição:** o que surpreendeu ou deu errado.

PR só de manutenção: escreva "nada novo". O PR é público, então nada de dado pessoal ali. Depois do merge, a ficha entra na nota de carreira do JARVIS no vault (`20-areas/carreira/jarvis.md`), por PR no vault.
