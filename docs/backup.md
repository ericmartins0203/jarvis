# Backup do JARVIS

Todo dia, às 3h30, o banco da VPS vai criptografado para um armazenamento fora dela (Cloudflare R2 ou Backblaze B2). Pré-requisito: a tela no ar ([vps.md](vps.md)).

## Ligar

1. **Bucket:** crie um privado no Cloudflare R2 ou no Backblaze B2 e uma chave de leitura e escrita **só dele**.
2. **Senha do restic:** gere uma longa e guarde no gerenciador de senhas **antes** de usar.
3. **Healthchecks.io** (opcional): crie um check diário, com 2 horas de tolerância, e copie a URL. Ele avisa quando o backup falha e quando nem começa.
4. Na VPS, rode duas vezes: a primeira cria `/etc/jarvis/backup.env` para você preencher; a segunda faz o primeiro backup e liga o timer.

   ```bash
   sudo bash /opt/jarvis/infra/vps/03-backup.sh
   sudo nano /etc/jarvis/backup.env
   sudo bash /opt/jarvis/infra/vps/03-backup.sh
   ```

5. Prove que ele volta. Repita uma vez por mês:

   ```bash
   sudo /usr/local/lib/jarvis/restaurar.sh --teste
   ```

Ficam guardados 7 diários, 4 semanais e 6 mensais. Os scripts instalados são cópias: quando eles mudarem no repositório, rode o `03-backup.sh` de novo.

**O `.env` não entra no backup.** Guarde o `GOOGLE_CLIENT_SECRET` no gerenciador de senhas; sem ele, é só reconectar a agenda.

### Se perder a senha do restic

Não há volta: nem você, nem o R2, nem o restic abrem os backups. Com a VPS viva, o banco está intacto e a senha ainda está em `/etc/jarvis/backup.env`. Se nem ali estiver, crie outro bucket e outra senha, troque os dois no arquivo e rode o `03-backup.sh`. Se a VPS também se foi, os dados se foram.

## Restaurar

```bash
sudo /usr/local/lib/jarvis/restaurar.sh --lista
sudo /usr/local/lib/jarvis/restaurar.sh --de-verdade           # o último
sudo /usr/local/lib/jarvis/restaurar.sh --de-verdade 1a2b3c4d  # um da lista
```

Ele restaura num banco à parte, mostra a contagem de cada tabela ao lado da atual e só troca depois que você digitar `RESTAURAR`. O banco atual não é apagado: ganha o nome `jarvis_antes_DATA`. Em seguida, o app sobe e aplica as migrações que faltarem.

Para desfazer, com o nome que o script mostrou:

```bash
cd /opt/jarvis && docker compose stop app
docker compose exec db psql -U jarvis -d postgres \
  -c "ALTER DATABASE jarvis RENAME TO jarvis_descartado" \
  -c "ALTER DATABASE jarvis_antes_DATA RENAME TO jarvis"
docker compose start app
```

### VPS perdida

1. Numa VPS nova, faça [vps.md](vps.md) até a tela abrir. Se o nome da máquina mudar, a `JARVIS_URL` muda junto.
2. Rode o `03-backup.sh` com os **mesmos** dados do R2 ou B2 e a mesma senha do restic.
3. Ele percebe que já existem backups e pergunta se o banco já é o certo. Responda **n**, rode o `restaurar.sh --de-verdade` e depois o `03-backup.sh` de novo, com **s**. Ligar o timer antes gravaria o banco vazio como o último backup.
4. Prepare o MCP de novo, se você o usa: o usuário `jarvis_mcp` volta com as permissões, mas sem senha e sem login.
