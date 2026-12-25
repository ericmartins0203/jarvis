#!/usr/bin/env bash
# Backup do banco do JARVIS: pg_dump → restic (criptografado) → S3 compatível.
# Quem roda é o jarvis-backup.timer, instalado pelo 03-backup.sh. À mão:
#   sudo systemctl start jarvis-backup
#
# O dump vai inteiro para um arquivo temporário e é conferido antes de chegar
# ao restic: dump que falha no meio nunca vira backup.

set -euo pipefail
umask 077

falha() { printf 'Erro: %s\n' "$*" >&2; exit 1; }

CONFIG="${JARVIS_BACKUP_ENV:-/etc/jarvis/backup.env}"
[[ -r "$CONFIG" ]] || falha "não consigo ler $CONFIG. Rode com sudo, depois do 03-backup.sh."
set -a
# shellcheck source=/dev/null
. "$CONFIG"
set +a

# O que vem antes do pg_dump. O CI e os testes trocam por outro Postgres.
read -ra PG <<< "${JARVIS_PG:-docker compose exec -T db}"
cd "${JARVIS_PASTA:-/opt/jarvis}"

# O Healthchecks.io também avisa se o backup nem começar. Sem URL, não faz nada.
avisar() {
  [[ -n "${HEALTHCHECKS_URL:-}" ]] || return 0
  curl -fsS -m 10 --retry 3 -o /dev/null "$HEALTHCHECKS_URL$1" 2>/dev/null ||
    echo "Aviso: o Healthchecks.io não respondeu." >&2
}

TEMP="$(mktemp -d)"
DEU_CERTO=""
terminar() {
  rm -rf "$TEMP"
  if [[ -n "$DEU_CERTO" ]]; then avisar ""; else avisar /fail; fi
}
trap terminar EXIT
avisar /start

"${PG[@]}" pg_dump -U jarvis -d jarvis --format=custom < /dev/null > "$TEMP/jarvis.dump" ||
  falha "o pg_dump falhou. Nenhum backup foi gravado."
"${PG[@]}" pg_restore --list < "$TEMP/jarvis.dump" > "$TEMP/lista" ||
  falha "o dump está corrompido. Nenhum backup foi gravado."
# O --list só lê o índice, no começo do arquivo. Este lê tudo, e pega um dump cortado.
"${PG[@]}" pg_restore -f /dev/null < "$TEMP/jarvis.dump" ||
  falha "o dump está incompleto. Nenhum backup foi gravado."
grep -q 'TABLE DATA public tarefas ' "$TEMP/lista" ||
  falha "o dump não tem a tabela de tarefas. Nenhum backup foi gravado."

restic unlock --quiet # só remove travas velhas, de um backup interrompido
restic backup --quiet --host jarvis --tag jarvis --stdin --stdin-filename jarvis.dump < "$TEMP/jarvis.dump"
restic forget --quiet --host jarvis --tag jarvis --group-by host,tags \
  --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune

DEU_CERTO=1
echo "Backup gravado ($(du -h "$TEMP/jarvis.dump" | cut -f1))."
