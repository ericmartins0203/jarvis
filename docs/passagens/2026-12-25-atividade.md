# Passagem — 25/12/2026, registro de atividade

## O que foi feito

Branch `atividade-local`: um hook do Claude Code que grava, só no notebook, quando houve trabalho em qual projeto.

- `atividade/registrar.mjs` (o hook), `instalar.mjs`, `resumo.mjs` e `comum.mjs` (pastas e configuração). Node puro, sem dependência.
- `npm run atividade:instalar`, `:remover` e `:resumo`. Uso em [docs/atividade.md](../atividade.md).

## Decidido e por quê

- **O git é lido pelos arquivos (`.git`, `HEAD`, `commondir`), sem chamar o comando:** evita outro processo a cada evento.
- **Pedido com cara de segredo vira `[oculto]` inteiro,** em vez de mascarar um trecho: mais simples e mais seguro.
- **Configuração com erro: não grava nada, e o resumo avisa.** Gravar o padrão ignoraria o `ignorar`.
- **O comando instalado termina em `|| true`, com a saída descartada:** fica em silêncio até se o Node ou a pasta sumirem.
- **`async` em pedido, ferramenta e fim de resposta.** Começo e fim de sessão esperam o hook; no fim, em segundo plano, ele poderia morrer antes de gravar.
- **O projeto é o da pasta da sessão,** não o do arquivo editado. Editar outro repo a partir dela conta para a sessão, e o nome do arquivo não é gravado.
- **Pausa longa conta 15 min,** como no contrato, até depois de fechar a sessão. Se inflar as horas, é o primeiro ajuste.

## Formato suposto dos eventos

Escrito de memória, sem consultar a documentação nem gravar uma sessão real: `session_id`, `cwd` e `hook_event_name` em todos; `prompt` no pedido; `tool_name`, `tool_input.file_path` (ou `notebook_path`, ou `command`) e `tool_response.stdout` no PostToolUse. A opção `async` foi conferida no binário do Claude Code 2.1.358. `transcript_path`, `source` e `reason` são ignorados.

## Verificado

- 51 testes do hook, com processos de verdade e HOME temporário: privacidade, segredos, 60 gravações simultâneas, disco cheio (limite de tamanho zero), configuração errada, worktree, instalar e remover, sessões simultâneas e virada do dia.
- Latência em 100 execuções, numa máquina de 2 núcleos: mediana de 32 ms e máximo de 38 ms (só abrir o Node leva 22 ms). Com 5 MB de entrada, mediana de 57 ms.
- **Não verificado:** uma sessão real do Claude Code e a latência no WSL2 do Eric.

## O que falta, em ordem

1. Eric instala, abre uma sessão, faz um pedido e uma edição, e confere com `npm run atividade:resumo`.
2. Depois de uma semana de dados, a tela de horas.
