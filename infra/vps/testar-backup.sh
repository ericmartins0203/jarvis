#!/usr/bin/env bash
# Prova o backup e a restauração de ponta a ponta, com um repositório restic
# local e dados fictícios. É do CI: APAGA o banco `jarvis` que encontrar.
# Precisa do banco já migrado; sem Docker, use JARVIS_PG e JARVIS_PG_TESTE.

set -euo pipefail

[[ "${JARVIS_TESTE_DESTRUTIVO:-}" == 1 ]] || { echo "Só para o CI: isto apaga o banco." >&2; exit 1; }

AQUI="$(cd "$(dirname "$0")" && pwd)"
TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT
cat > "$TEMP/backup.env" <<FIM
RESTIC_REPOSITORY='$TEMP/repositorio'
RESTIC_PASSWORD='senha-ficticia'
FIM
export JARVIS_BACKUP_ENV="$TEMP/backup.env" JARVIS_PASTA="${JARVIS_PASTA:-$PWD}"
export RESTIC_REPOSITORY="$TEMP/repositorio" RESTIC_PASSWORD=senha-ficticia
read -ra PG <<< "${JARVIS_PG:-docker compose exec -T db}"

certo() { printf 'ok: %s\n' "$*"; }
errado() { printf 'FALHOU: %s\n' "$*" >&2; exit 1; }
sql() { "${PG[@]}" psql -U jarvis -d "${2:-jarvis}" -XAtq -v ON_ERROR_STOP=1 -c "$1" < /dev/null; }
backups() { restic snapshots --json | jq length; }

restic init --quiet
sql "TRUNCATE tarefas"
sql "INSERT INTO tarefas (id, texto, atualizada_em) VALUES (gen_random_uuid(), 'Tarefa fictícia do backup', now())"
sql "TRUNCATE horas; INSERT INTO horas (id, data, projeto, minutos, origem, atualizada_em) VALUES (gen_random_uuid(), '2026-12-24', 'projeto-ficticio', 45, 'sugestao', now())"
# Como o usuário do MCP: o dump leva as permissões dele, mas não o usuário.
sql "DO \$\$ BEGIN CREATE ROLE jarvis_mcp NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$"
sql "GRANT USAGE ON SCHEMA public TO jarvis_mcp; GRANT SELECT, INSERT ON tarefas TO jarvis_mcp"

"$AQUI/backup.sh"
[[ "$(backups)" == 1 ]] || errado "o backup não gerou um snapshot"
certo "backup gravado"

# Um pg_dump que escreve metade e morre: o caso que não pode virar backup.
cat > "$TEMP/pg-quebrado" <<'FIM'
#!/usr/bin/env bash
[[ "$1" != pg_dump ]] || { echo "metade de um dump"; exit 1; }
FIM
chmod +x "$TEMP/pg-quebrado"
if JARVIS_PG="$TEMP/pg-quebrado" "$AQUI/backup.sh"; then errado "o dump quebrado passou"; fi
[[ "$(backups)" == 1 ]] || errado "o dump quebrado virou snapshot"
certo "dump que falha não vira backup"

# Um dump cortado que termina "bem": o índice abre, os dados não.
cat > "$TEMP/pg-cortado" <<'FIM'
#!/usr/bin/env bash
read -ra PG <<< "$PG_REAL"
[[ "$1" == pg_dump ]] || exec "${PG[@]}" "$@"
"${PG[@]}" "$@" | head -c -40 # por pipe, como no docker exec
FIM
chmod +x "$TEMP/pg-cortado"
if saida="$(PG_REAL="${PG[*]}" JARVIS_PG="$TEMP/pg-cortado" "$AQUI/backup.sh" 2>&1)"; then errado "o dump cortado passou"; fi
[[ "$saida" == *"o dump está incompleto"* ]] || errado "o dump cortado parou por outro motivo: $saida"
[[ "$(backups)" == 1 ]] || errado "o dump cortado virou snapshot"
certo "dump cortado não vira backup"

"$AQUI/restaurar.sh" --teste
certo "restauração de teste"

sql "UPDATE tarefas SET texto = 'Mudou depois do backup'"
if echo nao | "$AQUI/restaurar.sh" --de-verdade; then errado "restaurou sem a confirmação"; fi
[[ "$(sql "SELECT texto FROM tarefas")" == "Mudou depois do backup" ]] || errado "mexeu no banco sem a confirmação"
certo "sem a confirmação, nada muda"

# Como num servidor novo, sem o usuário do MCP.
sql "DROP OWNED BY jarvis_mcp; DROP ROLE jarvis_mcp"
echo RESTAURAR | "$AQUI/restaurar.sh" --de-verdade
[[ "$(sql "SELECT texto FROM tarefas")" == "Tarefa fictícia do backup" ]] || errado "o backup não voltou"
guardado="$(sql "SELECT datname FROM pg_database WHERE datname LIKE 'jarvis_antes_%' ORDER BY 1 DESC LIMIT 1" postgres)"
[[ "$(sql "SELECT texto FROM tarefas" "$guardado")" == "Mudou depois do backup" ]] || errado "o banco anterior não foi guardado"
[[ "$(sql "SELECT has_table_privilege('jarvis_mcp', 'tarefas', 'INSERT')")" == t ]] || errado "as permissões do MCP não voltaram"
[[ "$(sql "SELECT projeto || ' ' || minutos FROM horas")" == "projeto-ficticio 45" ]] || errado "as horas não voltaram"
sql "INSERT INTO horas SELECT gen_random_uuid(), data, projeto, minutos, origem, nota, now(), now() FROM horas ON CONFLICT DO NOTHING"
[[ "$(sql "SELECT count(*) FROM horas")" == 1 ]] || errado "a restrição de uma sugestão por dia e projeto não voltou"
certo "restauração de verdade, com o banco anterior guardado e as permissões do MCP"

# Um backup vazio, com o banco cheio, não pode passar no teste.
sql "CREATE TABLE guarda AS TABLE tarefas; TRUNCATE tarefas"
"$AQUI/backup.sh"
sql "INSERT INTO tarefas TABLE guarda; DROP TABLE guarda"
if "$AQUI/restaurar.sh" --teste; then errado "o backup vazio passou no teste"; fi
certo "backup vazio é recusado"
