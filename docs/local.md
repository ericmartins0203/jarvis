# JARVIS no notebook, em Docker

Três containers, do mesmo jeito que rodam na VPS ([vps.md](vps.md)):

- **db**: o Postgres 18 (com pgvector), onde as tarefas moram. Os dados ficam num volume do Docker e sobrevivem a `docker compose down`.
- **migrar**: aplica as migrações pendentes e sai.
- **app**: o JARVIS, que só sobe depois de a migração terminar bem.

Para mexer no código, o `npm run dev` continua sendo o caminho mais rápido (veja "Desenvolver" abaixo).

## Antes

- Docker no Windows com o WSL2: o Docker Desktop com a integração do WSL ligada ou o Docker Engine instalado dentro do WSL. Os dois servem.
- Rode os comandos no terminal do WSL, na pasta do projeto.

## 1. O arquivo .env

```bash
cp .env.example .env
```

Troque `troque-esta-senha` por uma senha sua **nas duas linhas** (`POSTGRES_PASSWORD` e `DATABASE_URL`). Use só letras e números: a senha entra dentro da URL do banco.

Se você já tinha um `.env` ou um `.env.local` da versão anterior, junte tudo num `.env` só. O Docker Compose só lê o `.env`.

## 2. Subir

```bash
docker compose up -d --build
```

A primeira vez leva alguns minutos (baixa as imagens do Node e do Postgres e faz o build). Depois, abra <http://localhost:3000> no navegador do Windows.

Para conferir:

```bash
npm run conferir
```

Ele diz, linha a linha, o que está certo, o que falta e como arrumar. A saída não leva dado seu. Para provar tudo de uma vez, na ordem, siga o [ensaio](ensaio.md).

## Usar

- **Nova tarefa:** o botão no alto ou a tecla `n`. Só o texto é obrigatório. O dia tem atalhos (hoje, amanhã, sem dia); o horário é opcional e só vale com dia.
- **Editar:** clique no texto da tarefa. Dá para mudar tudo, inclusive o status (a fazer, fazendo, feita).
- **Concluir e reabrir:** o círculo à esquerda.
- **Apagar:** dentro do editor, com confirmação. O histórico da tarefa continua no banco.
- **Adiar:** mudar o dia para depois conta como adiar, como na skill `tarefas`. Com 3 adiamentos ou mais, o contador fica vermelho.

Cada mudança fica registrada na tabela `mudancas`, com o antes e o depois.

## Importar o tarefas.md

O importador lê o `tarefas.md` do vault e grava no banco. Ele não altera o arquivo.

```bash
npm install              # uma vez, para ter o importador no notebook
npm run importar         # só mostra o que faria
npm run importar -- --gravar
```

Ele lê o `SECOND_BRAIN_PATH` e a `DATABASE_URL` do `.env`. Pode rodar mais de uma vez: as linhas que já foram importadas são puladas. Uma linha que mudou no arquivo (outro texto, dia, projeto ou status) conta como nova.

**Antes de importar de verdade:** o briefing das 6h39 e a skill `tarefas` do Claude continuam lendo o `tarefas.md` e não veem o banco (o Claude só o usa quando você diz "no JARVIS"; veja [mcp.md](mcp.md)). Importar é a "virada" das tarefas para a tela. Depois dela, anote e conclua pela tela, e o briefing fica desatualizado até a VPS.

## Desenvolver

Suba só o banco e a migração e rode o Next fora do Docker:

```bash
docker compose up -d db migrar
npm run dev
```

Se o container do app estiver ligado, os dois disputam a porta 3000. Pare o container (`docker compose stop app`) ou mude a porta dele no `.env` (`JARVIS_PORTA=3100`).

Para mudar o schema: edite `prisma/schema.prisma` e crie a migração com `npx prisma migrate dev --name o-que-mudou`. O CI confere se as migrações batem com o schema.

Para olhar o banco: `docker compose exec db psql -U jarvis -d jarvis`.

## No dia a dia

| Quero | Comando |
|---|---|
| Rodar a versão nova do código | `git pull` aqui e `docker compose up -d --build` |
| Ver os logs | `docker compose logs -f app` |
| Desligar | `docker compose down` (os dados ficam) |
| Ver a demo, sem banco | `JARVIS_DEMO=1 docker compose up -d` ou `npm run demo` |

**Cuidado:** `docker compose down -v` apaga o volume do banco, com todas as tarefas. O backup automático é só da VPS ([backup.md](backup.md)). No notebook, para guardar uma cópia:

```bash
docker compose exec -T db pg_dump -U jarvis -d jarvis > backup-jarvis.sql
```

Os containers voltam sozinhos quando o Docker liga (`restart: unless-stopped`). Para o JARVIS estar no ar sempre que o notebook liga:

- **Docker Desktop:** em Settings → General, marque "Start Docker Desktop when you sign in to your computer".
- **Docker Engine no WSL:** ele sobe junto com o WSL, se o systemd estiver ligado (`systemd=true` na seção `[boot]` do `/etc/wsl.conf`). O WSL só liga quando você abre um terminal dele.

## O que fica protegido

- As portas do app e do banco ficam presas em `127.0.0.1`: só o próprio notebook acessa. Pelo celular, só na VPS, com o Tailscale ([vps.md](vps.md)).
- O app roda com um usuário sem privilégios, e o sistema de arquivos do container é só leitura.
- Páginas, APIs e gravações só respondem por `localhost`, `127.0.0.1` ou o endereço do `JARVIS_URL`. Outro endereço leva um 403 que diz qual abrir. Isso impede que um site aberto no navegador leia o JARVIS apontando o domínio dele para o seu computador.
- As Server Actions do Next conferem se o pedido veio da própria página, e nenhum site consegue mostrar o JARVIS dentro de uma moldura.
- O `.env` não entra na imagem (`.dockerignore`).

## Se algo der errado

- **`required variable POSTGRES_PASSWORD is missing a value`:** falta o `.env` ou a linha da senha nele.
- **O app não sobe e o `migrar` aparece com erro:** veja `docker compose logs migrar`. O mais comum é a senha do `.env` ter mudado depois de o banco ser criado: o Postgres guarda a senha da primeira vez. Volte a senha antiga, ou troque-a dentro do banco com `ALTER USER jarvis PASSWORD '...'`.
- **"Não deu para falar com o banco" na tela:** o `db` não está no ar (`docker compose ps`) ou, no `npm run dev`, a `DATABASE_URL` aponta para a porta errada.
- **`port is already allocated` na 5432:** já existe outro Postgres no notebook. Use `JARVIS_DB_PORTA=5433` no `.env` e troque a porta na `DATABASE_URL`.
- **`port is already allocated` na 3000:** o `npm run dev` (ou outro programa) está na porta. Pare o outro ou use o `JARVIS_PORTA`.
- **O navegador do Windows não abre:** tente <http://127.0.0.1:3000>.
- **"Endereço não permitido":** abra pelo endereço que a mensagem diz. Se é outro que você quer usar, ele vai no `JARVIS_URL` do `.env`.
- **O caminho funciona no WSL, mas o Docker não acha:** rode o `docker compose` pelo terminal do WSL, não pelo PowerShell. No Docker Desktop, confira se a integração com a sua distribuição está ligada em Settings → Resources → WSL integration.
