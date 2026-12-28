# Ensaio no notebook

O roteiro para provar o JARVIS no seu computador, de uma vez, antes de ele ir para a VPS. É ensaio: nada do que você criar aqui é definitivo, e o `tarefas.md` continua valendo.

Precisa do Docker Desktop aberto, do Node 22 ou mais novo (`node -v`) e do terminal do WSL na pasta do JARVIS.

**`npm run conferir`** diz o que está certo, o que falta e como arrumar. Pode colar a saída numa conversa: ela não leva senha, tarefa, projeto, compromisso nem endereço. Já os logs do Docker podem levar: leia antes.

## Roteiro

1. **Trazer a versão nova.** `git switch main && git pull`

   **Deve aparecer:** a lista do que mudou, ou `Already up to date`.
   **Se não:** mande a mensagem do git.

2. **Preparar o `.env`.** Se ele não existe, `cp .env.example .env`. Troque `troque-esta-senha` por uma senha só de letras e números, igual nas duas linhas. Rode `npm run conferir`.

   **Deve aparecer:** `ok` em Docker e em `.env`. O resto ainda falta.
   **Se não:** mande a saída do `conferir`.

3. **Subir.** `docker compose up -d --build` e, no fim, `npm run conferir`.

   **Deve aparecer:** `ok` também em banco e app, migrações e tela.
   **Se não:** mande a saída do `conferir`.

4. **Usar a tela.** Abra <http://localhost:3000>. Com a tecla `n`, crie uma tarefa para hoje, com horário. Em Tarefas → Semana, arraste-a para outro dia. Recarregue a página.

   **Deve aparecer:** a tarefa no dia novo, e o robô se movendo sem engasgar.
   **Se não:** conte o passo em que parou e mande uma captura só daquele pedaço da tela.

5. **Ligar o registro de atividade.** Se o nome de alguma pasta revela um cliente, defina antes o apelido dela ([atividade.md](atividade.md#projetos-próprios-apelidos-e-ignorados)): o que já foi gravado não muda. Depois, `npm run atividade:instalar`. Abra o Claude Code num projeto, faça um pedido e uma edição, e rode `npm run atividade:resumo`.

   **Deve aparecer:** o projeto, com o nome certo, e o Claude Code na velocidade de sempre.
   **Se não:** mande a saída do `conferir`. O resumo tem nome de projeto: leia antes de mandar.

6. **Mostrar o registro ao app.** No `.env`, acrescente `JARVIS_ATIVIDADE=~/.local/share/jarvis/atividade`. Rode `docker compose up -d` e `npm run conferir`.

   **Deve aparecer:** `ok` em "O app lê o registro de atividade".
   **Se não:** siga o que o `conferir` disser; se continuar, mande a saída.

7. **Conectar a agenda.** Siga [google-agenda.md](google-agenda.md).

   **Deve aparecer:** os seus compromissos e os feriados em Tarefas → Semana.
   **Se não:** mande a saída do `conferir` e a mensagem da página `/agenda`. Se uma data comum aparecer como feriado, anote qual.

8. **Conferir tudo.** `npm run conferir`

   **Deve aparecer:** `Tudo certo.`
   **Se não:** mande a saída.

9. **No dia seguinte.** Deixe a página inicial aberta de um dia para o outro. De manhã, olhe a data e abra Horas.

   **Deve aparecer:** a data de hoje, sem recarregar, e as sugestões de ontem. Confirme uma.
   **Se não:** conte o que apareceu no lugar.

## O que não entra no ensaio

**Só dá para provar na VPS:** os scripts de preparação do servidor; o celular de verdade; o Tailscale e o endereço dele; o backup fora da máquina, o aviso de falha e o horário automático; o deploy pelo GitHub Actions, se um dia for usado; e voltar a uma versão anterior com o banco já migrado.

**Não vale provar agora:**

- **O MCP no Claude Code e no Claude Desktop, e o fim do container no Windows.** O spec 003 troca esse caminho por um conector.
- **Leitor de tela.** É um app de uso próprio, e o uso pelo teclado foi testado.
- **As imagens, o compose, as migrações e a restauração do backup com Docker.** O CI prova a cada PR.
- **Trocar a figura do robô por outra.** O teste volta no dia em que a troca existir.
- **As actions por SHA.** Não é prova, é trabalho: está no spec 008.
