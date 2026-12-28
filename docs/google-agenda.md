# Google Agenda no JARVIS

O JARVIS mostra os compromissos da sua agenda principal e os feriados do Brasil junto das tarefas. Ele só lê: não tem permissão para criar, mudar ou apagar nada na agenda.

Leva uns 10 minutos, uma vez só. Os nomes dos menus podem variar um pouco: o Google muda o console com frequência.

## 1. Criar o projeto

1. Abra <https://console.cloud.google.com> com **a mesma conta da sua agenda**.
2. No seletor de projetos, no alto, clique em **Novo projeto**. Nome: `JARVIS`.

Use um projeto só para o JARVIS: a escolha do passo 3 é permanente e vale para o projeto inteiro. Não precisa de cartão nem de faturamento.

## 2. Ativar a API

Em **APIs e serviços → Biblioteca**, procure **Google Calendar API** e clique em **Ativar**.

## 3. A tela de permissão

Em **Google Auth Platform**, clique em **Começar**. Preencha o nome do app (`JARVIS`) e o seu e-mail. Em **Público-alvo**:

- **Personal** (o recomendado): só a sua conta consegue autorizar. Não pede verificação, não mostra o aviso de app não verificado e a conexão não vence em 7 dias.
- Se essa opção não aparecer, escolha **Externo** e, depois de criar, clique em **Publicar app**. Ao conectar, o Google mostra o aviso de app não verificado: o app é seu, então dá para seguir em **Avançado**.
- **Não deixe em modo de teste** ("Testing"): nele, a conexão vence a cada 7 dias.

## 4. As credenciais

Em **Clientes → Criar cliente**:

1. Tipo: **Aplicativo da Web**. Nome: `JARVIS`.
2. Em **URIs de redirecionamento autorizados**, adicione exatamente:

   ```
   http://localhost:3000/api/agenda/retorno
   ```

   Se você mudou a porta ou a `JARVIS_URL`, a página <http://localhost:3000/agenda> mostra o endereço certo para copiar. Na VPS, abra essa página pelo endereço dela: é outro endereço, e os dois podem ficar cadastrados.
3. Copie o ID e o segredo para o `.env` do JARVIS:

   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

O segredo fica só no `.env`. Não cole em conversa, commit ou captura de tela.

## 5. Conectar

1. Reinicie o app: `docker compose up -d` (ou o `npm run dev`).
2. Abra <http://localhost:3000/agenda>, por `localhost`, e não por `127.0.0.1`.
3. Clique em **Conectar o Google Agenda** e deixe as **duas** permissões marcadas: ver os eventos das suas agendas e ver os de agendas públicas (os feriados).

## Desconectar

Em `/agenda`, clique em **Desconectar**. O JARVIS apaga a conexão do banco e pede ao Google para cancelar o acesso. Você também pode remover o acesso em <https://myaccount.google.com/permissions>.

## O que fica guardado

- **No banco:** o token da conexão, cifrado com uma chave que vem do `GOOGLE_CLIENT_SECRET`. Um backup do banco, sem o `.env`, não dá acesso à agenda.
- **Na memória:** os compromissos, para não perguntar ao Google a cada clique. Somem quando o app reinicia. Mudança feita na agenda pode levar até 2 minutos para aparecer.
- **O que não é pedido:** descrição, local, link da reunião e e-mail dos convidados.

Compromissos que você recusou não aparecem. Os marcados como "Livre" aparecem.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| `redirect_uri_mismatch` | O endereço cadastrado no passo 4 precisa ser igual ao que a página `/agenda` mostra, inclusive a porta e sem barra no fim. |
| `client_user_mismatch` | No modo Personal, só a conta que criou o projeto entra. Conecte com ela. |
| "Abra o JARVIS por…" | Você abriu por outro endereço (`127.0.0.1`, por exemplo). Use o da mensagem. |
| "A conexão com o Google Agenda expirou" | Clique em Reconectar. Se acontece toda semana, o app está em modo de teste (passo 3). Também acontece ao trocar o segredo no `.env`. |
| "O Google Agenda não respondeu" | As tarefas continuam funcionando. Veja `docker compose logs app`: `Google eventos 403` costuma ser a API sem ativar (passo 2). |
| Os feriados não aparecem | A segunda permissão ficou desmarcada. Desconecte e conecte de novo. |
