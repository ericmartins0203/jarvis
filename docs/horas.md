# Horas por projeto

A tela `/horas` junta três fontes, por dia e projeto:

- **sugestões**, tiradas do [registro de atividade](atividade.md) do Claude Code. Só contam depois que você confirma;
- o **cronômetro**, um por vez, que continua contando com a página fechada;
- o que você **lança à mão**.

Sem o registro, o cronômetro e o lançamento à mão funcionam do mesmo jeito.

## Ligar o registro ao app

1. Instale o hook ([atividade.md](atividade.md#instalar)) e use o Claude Code uma vez, para a pasta existir.
2. No terminal do WSL, veja o seu usuário: `id -u`.
3. No `.env` do JARVIS:

   ```
   JARVIS_ATIVIDADE=~/.local/share/jarvis/atividade
   ```

   Se o passo 2 **não** respondeu `1000`, acrescente o seu usuário e grupo (`id -u` e `id -g`):

   ```
   JARVIS_USUARIO=1001:1001
   ```

4. `docker compose up -d` e abra <http://localhost:3000/horas>.

**Por que o usuário importa:** a pasta é `0700`, só o dono entra. O container do app roda com o uid 1000, o mesmo do primeiro usuário do WSL. Não abra a pasta com `chmod` nem ACL: o hook a fecha de novo a cada evento.

O app monta a pasta **só para leitura**. Nada do registro vai para o banco nem para o log: só o que você confirma, corrige ou descarta. No `npm run dev`, a mesma variável vale, sem Docker.

## Como funciona

- **Hoje** aparece como "até agora". Um dia só pode ser confirmado depois que acaba.
- **Confirmar** grava o número que a tela mostra, conferido de novo no servidor. Se o registro mudou, nada é gravado, a tela mostra o número novo e pede para rever.
- **Corrigir** grava outro tempo; **Descartar** tira a sugestão. A linha decidida fica no lugar, com o resultado, até você trocar de semana ou recarregar. Para desfazer, abra o lançamento: a sugestão volta a esperar.
- **Tempo em dobro:** se já há cronômetro ou lançamento à mão no mesmo dia e projeto, a sugestão avisa e fica fora do "Confirmar todas". Lançar à mão sobre uma sugestão confirmada e reabrir uma descartada também avisam, e o aceite vale só para aquele dia, projeto e tempo.
- **Duração:** `45m`, `1h`, `1h30` ou `1,5h`. Número sem unidade é recusado: `2` pode ser 2h ou 2m.
- **Um dia tem 24 h,** somando os projetos. O que passaria disso é recusado.
- **Nomes** que só mudam em maiúsculas são o mesmo projeto. O nome gravado fica como veio.
- **Cronômetro:** menos de 1 minuto não grava; a virada da meia-noite divide nos dois dias; com mais de 12 h, ele pergunta quanto foi de trabalho antes de gravar.
- **Semanas anteriores:** a tela e a home lembram das sugestões sem decisão da semana atual e das 4 anteriores. As mais antigas continuam na semana delas.
- **O número é uma estimativa,** com a mesma conta do `npm run atividade:resumo`. A tela pode mostrar até 15 min a mais numa sessão que ficou aberta: ela já conta o fim do intervalo, e o resumo só o conta quando chega o próximo evento do projeto.

## Se algo der errado

- **"O registro de atividade não está ligado ao app":** falta a `JARVIS_ATIVIDADE` no `.env`, ou o `docker compose up -d` depois de mudá-la.
- **"O app não tem permissão":** o dono da pasta não é o usuário do container. Veja o passo 3.
- **O `up` para com `bind source path does not exist`:** a pasta ainda não existe. Use o Claude Code uma vez com o hook instalado ou tire a variável. É de propósito: criada pelo Docker, ela seria do root e o hook não conseguiria gravar.
- **Apagou a pasta do registro:** quando o hook a criar de novo, rode `docker compose up -d --force-recreate app`. As horas confirmadas continuam no banco.
