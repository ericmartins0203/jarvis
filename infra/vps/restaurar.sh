#!/usr/bin/env bash
# Restaura um backup do JARVIS. Rode com sudo.
#
#   restaurar.sh --teste [BACKUP]        num Postgres temporário, que some no fim
#   restaurar.sh --de-verdade [BACKUP]   no banco do JARVIS, com confirmação
#
# BACKUP é o ID que aparece em `restaurar.sh --lista`. Sem ele, vale o último.
# No modo de verdade, o banco atual não é apagado: ganha outro nome.

set -euo pipefail
umask 077

passo() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m%s\033[0m\n' "$*"; }
falha() { printf '\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }

MODO="${1:-}"
BACKUP="${2:-latest}"
[[ "$MODO" =~ ^--(teste|de-verdade|lista)$ ]] || falha "use --teste, --de-verdade ou --lista."

CONFIG="${JARVIS_BACKUP_ENV:-/etc/jarvis/backup.env}"
[[ -r "$CONFIG" ]] || falha "não consigo ler $CONFIG. Rode com sudo, depois do 03-backup.sh."
set -a
# shellcheck source=/dev/null
. "$CONFIG"
set +a
cd "${JARVIS_PASTA:-/opt/jarvis}"

if [[ "$MODO" == "--lista" ]]; then
  restic snapshots --host jarvis --tag jarvis
  exit
fi

# O que vem antes do psql, no banco do JARVIS e no temporário. Os testes sem
# Docker trocam os dois.
read -ra PG <<< "${JARVIS_PG:-docker compose exec -T db}"
TEMPORARIO="jarvis-restauracao-$$"
read -ra PG_TESTE <<< "${JARVIS_PG_TESTE:-docker exec -i $TEMPORARIO}"
IMAGEM="pgvector/pgvector:pg18" # a mesma do compose.yaml

TEMP="$(mktemp -d)"
APP_PARADO=""
terminar() {
  rm -rf "$TEMP"
  if [[ "$MODO" == "--teste" ]]; then
    [[ -n "${JARVIS_PG_TESTE:-}" ]] || docker rm -fv "$TEMPORARIO" >/dev/null 2>&1 || true
  else
    "${PG[@]}" dropdb -U jarvis --if-exists jarvis_restaurado < /dev/null >/dev/null 2>&1 || true
    [[ -z "$APP_PARADO" ]] || docker compose start app
  fi
}
trap terminar EXIT

passo "Baixando o backup ($BACKUP)"
restic snapshots --compact --host jarvis --tag jarvis "$BACKUP"
restic dump --host jarvis --tag jarvis "$BACKUP" jarvis.dump > "$TEMP/jarvis.dump"

# Daqui até a conferência, os dois modos fazem o mesmo, em servidores diferentes.
if [[ "$MODO" == "--teste" ]]; then
  ALVO=("${PG_TESTE[@]}")
  if [[ -z "${JARVIS_PG_TESTE:-}" ]]; then
    passo "Ligando um Postgres temporário, sem rede"
    docker run -d --name "$TEMPORARIO" --network none \
      -e POSTGRES_USER=jarvis -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGEM" >/dev/null
    # Pelo 127.0.0.1: durante a preparação, a imagem só responde pelo socket.
    for _ in $(seq 1 30); do
      docker exec "$TEMPORARIO" pg_isready -q -h 127.0.0.1 -U jarvis && break
      sleep 1
    done
  fi
else
  ALVO=("${PG[@]}")
fi

passo "Restaurando num banco à parte"
"${ALVO[@]}" dropdb -U jarvis --if-exists jarvis_restaurado < /dev/null
"${ALVO[@]}" createdb -U jarvis jarvis_restaurado < /dev/null
# O dump traz as permissões do usuário do MCP, mas não o usuário. Num servidor
# novo ele nasce sem login; quem dá a senha é a preparação do MCP.
"${ALVO[@]}" psql -U jarvis -d postgres -Xq -v ON_ERROR_STOP=1 -c "DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jarvis_mcp') THEN CREATE ROLE jarvis_mcp NOLOGIN; END IF;
END \$\$" < /dev/null
"${ALVO[@]}" pg_restore -U jarvis -d jarvis_restaurado --exit-on-error --single-transaction < "$TEMP/jarvis.dump"

passo "Conferindo"
contar() { # contar BANCO TABELA comando...
  "${@:3}" psql -U jarvis -d "$1" -XAtc "SELECT count(*) FROM public.\"$2\"" < /dev/null 2>/dev/null
}
"${ALVO[@]}" psql -U jarvis -d jarvis_restaurado -XAtc \
  "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1" < /dev/null > "$TEMP/tabelas"
for tabela in _prisma_migrations tarefas mudancas; do
  grep -qx "$tabela" "$TEMP/tabelas" || falha "o backup não tem a tabela $tabela."
done
printf '%-22s %8s %8s\n' tabela backup atual
while read -r tabela; do
  no_backup="$(contar jarvis_restaurado "$tabela" "${ALVO[@]}")"
  agora="$(contar jarvis "$tabela" "${PG[@]}")" || agora="?"
  printf '%-22s %8s %8s\n' "$tabela" "$no_backup" "$agora"
  if [[ "$tabela" =~ ^(tarefas|_prisma_migrations)$ && "$no_backup" == 0 && "$agora" != 0 ]]; then
    falha "a tabela $tabela voltou vazia."
  fi
done < "$TEMP/tabelas"

if [[ "$MODO" == "--teste" ]]; then
  passo "O backup restaura. O banco do JARVIS não foi tocado."
  exit
fi

# ---------------------------------------------------------------------------
GUARDADO="jarvis_antes_$(date +%Y%m%d_%H%M%S)"
passo "Trocar o banco"
aviso "O JARVIS passa a usar o backup acima. O banco atual fica guardado como $GUARDADO."
read -r -p "Para continuar, digite RESTAURAR: " resposta || true
[[ "${resposta:-}" == "RESTAURAR" ]] || falha "nada mudou."

if [[ -z "${JARVIS_PG:-}" ]]; then
  APP_PARADO=1
  docker compose stop app
fi
"${PG[@]}" psql -U jarvis -d postgres -Xq --single-transaction -v ON_ERROR_STOP=1 \
  -c "DO \$\$ BEGIN PERFORM pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'jarvis'; END \$\$" \
  -c "ALTER DATABASE jarvis RENAME TO $GUARDADO" \
  -c "ALTER DATABASE jarvis_restaurado RENAME TO jarvis" < /dev/null
if [[ -n "$APP_PARADO" ]]; then
  # Passa pelo migrar: um backup antigo recebe as migrações que faltam.
  docker compose up -d --wait app
  APP_PARADO=""
fi

passo "Pronto"
cat <<FIM
- Confira o JARVIS. Quando estiver tudo certo, apague a cópia:
    docker compose exec db dropdb -U jarvis $GUARDADO
- Para desfazer, veja "Restaurar" em docs/backup.md.
FIM
