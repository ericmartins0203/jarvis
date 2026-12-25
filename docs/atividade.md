# Registro de atividade do Claude Code

Um hook que anota, só neste computador, quando você trabalhou em qual projeto pelo Claude Code. É a base da futura tela de horas. Nada sai do notebook: não há envio, conta nem custo.

## O que grava

Uma linha por evento em `~/.local/share/jarvis/atividade/AAAA-MM.jsonl` (ou em `$XDG_DATA_HOME`), numa pasta que só o seu usuário lê:

```json
{"v":1,"em":"2026-12-25T13:00:00.000Z","evento":"PostToolUse","sessao":"3f0c…","projeto":"jarvis","ramo":"main"}
```

- **Eventos:** começo e fim da sessão, pedido enviado, arquivo editado, `git commit` e fim de cada resposta.
- **`projeto`:** o nome da pasta do repositório onde a sessão está. Uma worktree conta como o repo principal. Sem git, vale o nome da pasta.
- **`commit`:** só o hash curto, quando o git o mostra (com `git commit -q`, não mostra).
- O horário e o mês do arquivo são em UTC; o resumo converte para São Paulo.

## O que não grava

Nunca: conteúdo de arquivo, comando, saída de ferramenta, mensagem de commit ou a conversa.

O **pedido** e o **nome do arquivo** também ficam de fora, a não ser nos projetos que você marcar como próprios. Neles entram o caminho do arquivo e a 1ª linha do pedido, até 140 caracteres. Se a linha falar de senha, token, chave ou `.env`, ou tiver algo com cara de segredo, fica só `[oculto]`. O filtro erra para o lado de esconder, mas não reconhece uma senha solta, sem nada em volta que a denuncie.

## Instalar

No terminal do WSL, na pasta do JARVIS onde ele vai ficar:

```bash
npm run atividade:instalar -- --simular   # só mostra
npm run atividade:instalar
```

Ele junta os hooks ao `~/.claude/settings.json`, sem mexer nos que já existem, e deixa uma cópia `.bak` ao lado. Vale para as próximas sessões. Rode de novo se mudar a pasta do JARVIS ou a versão do Node: o comando guarda os dois caminhos e, se um deles sumir, o registro para em silêncio.

## Conferir

```bash
npm run atividade:resumo                  # os últimos 7 dias
npm run atividade:resumo -- --dias 30
```

O tempo é uma **estimativa**: a soma dos intervalos entre eventos do mesmo projeto, com até 15 minutos em cada um. Uma pausa longa conta 15 minutos, mesmo que você tenha fechado a sessão. Duas sessões no mesmo projeto não somam em dobro; em projetos diferentes, cada um conta o seu.

## Marcar projeto próprio

Crie `~/.config/jarvis/atividade.json` (ou em `$XDG_CONFIG_HOME`):

```json
{ "proprios": ["jarvis"], "apelidos": { "pasta": "nome" }, "ignorar": [] }
```

- `proprios`: projetos em que o pedido e o arquivo podem ser gravados.
- `apelidos`: troca o nome da pasta por outro.
- `ignorar`: projetos que não geram linha nenhuma.

`proprios` e `ignorar` aceitam a pasta ou o apelido. Com erro nesse arquivo, **nada é gravado** até corrigir, para não registrar algo que você mandou ignorar. O resumo avisa.

## Remover e apagar os dados

```bash
npm run atividade:remover                 # tira só os hooks do JARVIS
rm -r ~/.local/share/jarvis/atividade     # apaga os registros
```
