# Passagem — 25/12/2026, registro de atividade

## O que foi feito

Branch `atividade-local`: um hook do Claude Code que grava, só no notebook, quando houve trabalho em qual projeto.

- `atividade/registrar.mjs` (o hook), `instalar.mjs`, `resumo.mjs` e `comum.mjs` (pastas e configuração). Node puro, sem dependência.
- `npm run atividade:instalar`, `:remover` e `:resumo`. Uso em [docs/atividade.md](../atividade.md).

## Decidido e por quê

- **O git é lido pelos arquivos (`.git`, `HEAD`, `commondir`), sem chamar o comando:** evita outro processo a cada evento.
- **O texto do pedido nunca é gravado,** nem em projeto próprio. A primeira versão gravava com um filtro de segredos; a revisão cortou, porque nenhum filtro pega tudo e o tempo não precisa do texto.
- **Ramo e arquivo só em projeto próprio:** o nome do ramo também pode revelar o cliente.
- **`.git` que não resolve:** vale o nome da pasta, nunca como próprio.
- **Configuração com erro: não grava nada, e o resumo avisa.** Gravar o padrão ignoraria o `ignorar`.
- **O comando instalado termina em `|| true`, com a saída descartada:** fica em silêncio até se o Node ou a pasta sumirem.
- **`async` em pedido, ferramenta e fim de resposta.** Começo e fim de sessão esperam o hook; no fim, em segundo plano, ele poderia morrer antes de gravar.
- **O projeto é o da pasta da sessão,** não o do arquivo editado. Editar outro repo a partir dela conta para a sessão, e o nome do arquivo não é gravado.
- **O tempo para no fim da sessão,** se não houver outra aberta no projeto. Só um novo começo reabre a sessão: os hooks em segundo plano podem gravar depois do fim.
- **O `git commit` é procurado só nos 2 mil primeiros caracteres do comando,** para a busca não ficar lenta.

## Formato suposto dos eventos

Escrito de memória, sem consultar a documentação nem gravar uma sessão real: `session_id`, `cwd` e `hook_event_name` em todos; `source` no pedido, com `loop_wakeup` ou `schedule_wakeup` nos automáticos (valores da revisão); `tool_name`, `tool_input.file_path` (ou `notebook_path`, ou `command`) e `tool_response.stdout` no PostToolUse. A opção `async` foi conferida no binário do Claude Code 2.1.358. `prompt`, `transcript_path` e `reason` são ignorados.

## Verificado

- 42 testes do hook, com processos de verdade e HOME temporário: privacidade, 60 gravações simultâneas, disco cheio (limite de tamanho zero), configuração errada, worktree, `.git` que não resolve, linha pela metade, instalar e remover, sessões simultâneas, fim e reabertura de sessão e virada do dia.
- Latência em 100 execuções, numa máquina de 2 núcleos: mediana de 32 ms e máximo de 44 ms (só abrir o Node leva 22 ms). Com 5 MB de entrada, mediana de 70 ms e máximo de 88 ms.
- **Não verificado:** uma sessão real do Claude Code e a latência no WSL2 do Eric.

## O que falta, em ordem

1. Eric instala, abre uma sessão, faz um pedido e uma edição, e confere com `npm run atividade:resumo`.
2. Depois de uma semana de dados, a tela de horas.
