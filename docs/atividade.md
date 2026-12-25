# Registro de atividade do Claude Code

Um hook que anota, só neste computador, quando você trabalhou em qual projeto pelo Claude Code. É a base das sugestões da [tela de horas](horas.md). Nada sai do notebook: não há envio, conta nem custo.

## O que grava

Uma linha por evento em `~/.local/share/jarvis/atividade/AAAA-MM.jsonl` (ou em `$XDG_DATA_HOME`), numa pasta que só o seu usuário lê:

```json
{"v":1,"em":"2026-12-25T13:00:00.000Z","evento":"PostToolUse","sessao":"3f0c…","projeto":"jarvis"}
```

- **Eventos:** começo e fim da sessão, pedido enviado (só que houve um; os que o Claude Code dispara sozinho, em loop ou agendados, ficam de fora), arquivo editado, `git commit` e fim de cada resposta.
- **`projeto`:** o nome da pasta do repositório onde a sessão está. Uma worktree conta como o repo principal. Sem git, vale o nome da pasta.
- **`commit`:** só o hash curto, quando o git o mostra (com `git commit -q`, não mostra). Um `git commit` depois dos 2 mil primeiros caracteres do comando não é percebido.
- O horário e o mês do arquivo são em UTC; o resumo converte para São Paulo.

## O que não grava

Nunca, em projeto nenhum: o texto do pedido, conteúdo de arquivo, comando, saída de ferramenta, mensagem de commit ou a conversa.

O **ramo** e o **caminho do arquivo** só entram nos projetos que você marcar como próprios.

O **nome da pasta** entra sempre. Se ele revela o cliente, troque-o por um apelido antes de instalar: as linhas já gravadas não mudam.

## Instalar

No terminal do WSL, na pasta do JARVIS onde ele vai ficar:

```bash
npm run atividade:instalar -- --simular   # só mostra
npm run atividade:instalar
```

Ele junta os hooks ao `~/.claude/settings.json` (ou ao de `$CLAUDE_CONFIG_DIR`), sem mexer nos que já existem, e deixa uma cópia `.bak` ao lado. Vale para as próximas sessões. Rode de novo se mudar a pasta do JARVIS ou a versão do Node: o comando guarda os dois caminhos e, se um deles sumir, o registro para em silêncio.

## Conferir

```bash
npm run atividade:resumo                  # os últimos 7 dias
npm run atividade:resumo -- --dias 30
```

O tempo é uma **estimativa**: a soma dos intervalos entre eventos do mesmo projeto, com até 15 minutos em cada um. Depois que a sessão termina, o tempo para, a não ser que outra esteja aberta no mesmo projeto. Uma sessão sem fim registrado vale como aberta só até 15 minutos depois do último evento. A conta está em `atividade/calculo.mjs`, a mesma do app. Duas sessões no mesmo projeto não somam em dobro; em projetos diferentes, cada um conta o seu.

## Projetos próprios, apelidos e ignorados

Crie `~/.config/jarvis/atividade.json` (ou em `$XDG_CONFIG_HOME`):

```json
{ "proprios": ["jarvis"], "apelidos": { "pasta-do-cliente": "projeto-a" }, "ignorar": [] }
```

- `proprios`: projetos em que o ramo e o caminho do arquivo podem ser gravados.
- `apelidos`: grava outro nome no lugar do nome da pasta. Use quando a pasta revela o cliente.
- `ignorar`: projetos que não geram linha nenhuma.

`proprios` e `ignorar` aceitam a pasta ou o apelido. Uma worktree cujo `.git` aponta para um caminho que não existe aqui (criada pelo git do Windows, por exemplo) entra com o nome da própria pasta e nunca conta como própria. Com erro nesse arquivo, **nada é gravado** até corrigir, para não registrar algo que você mandou ignorar. O resumo avisa.

## Remover e apagar os dados

```bash
npm run atividade:remover                 # tira só os hooks do JARVIS
rm -r ~/.local/share/jarvis/atividade     # apaga os registros
```
