#!/usr/bin/env bash
# Põe uma versão do JARVIS no ar. Roda na VPS, com o seu usuário (sem sudo).
# Quem chama é o workflow Deploy; à mão, serve para voltar o app:
#
#   implantar.sh COMMIT [USUARIO_GHCR]   baixa, migra o banco e sobe o app
#   implantar.sh --so-app COMMIT         só troca o app, sem mexer no banco
#
# Com USUARIO_GHCR, o token do GHCR vem pela entrada padrão e não fica gravado.
# Se o app novo não ficar saudável, volta o anterior. A migração não volta.
# A saída vai para o log PÚBLICO do Actions: nada de log do app nem da migração.

set -euo pipefail

falha() { printf 'Erro: %s\n' "$*" >&2; exit 1; }

SO_APP=""
if [[ "${1:-}" == "--so-app" ]]; then SO_APP=1; shift; fi
TAG="${1:-}"
USUARIO_GHCR="${2:-}"
[[ "$TAG" =~ ^[0-9a-f]{40}$ ]] || falha "passe o commit completo (40 caracteres)."

PACOTE="$(cd "$(dirname "$0")/../.." && pwd)"
cd "${JARVIS_PASTA:-/opt/jarvis}"
[[ -f .env ]] || falha "falta o .env em $PWD (veja docs/deploy.md)."
ANTERIOR="$(sed -n 's/^JARVIS_TAG=//p' .env)"

TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT

compose() { # compose TAG comando...
  JARVIS_TAG="$1" docker compose -f compose.yaml -f compose.vps.yaml "${@:2}"
}
subir_app() { compose "$1" up -d --no-deps --wait --wait-timeout 180 app; }
gravar() { # gravar CHAVE VALOR no .env
  if grep -q "^$1=" .env; then
    sed -i "s|^$1=.*|$1=$2|" .env
  else
    printf '\n%s=%s\n' "$1" "$2" >> .env
  fi
}
desfazer_compose() {
  [[ -f "$TEMP/compose.yaml" ]] || return 0
  cp "$TEMP/compose.yaml" "$TEMP/compose.vps.yaml" .
}

if [[ -z "$SO_APP" ]]; then
  [[ ! -f compose.yaml || ! -f compose.vps.yaml ]] || cp compose.yaml compose.vps.yaml "$TEMP/"
  cp "$PACOTE/compose.yaml" "$PACOTE/compose.vps.yaml" .
fi

if [[ -n "$USUARIO_GHCR" ]]; then
  # Config temporária: o token some com ela.
  export DOCKER_CONFIG="$TEMP/docker"
  docker login ghcr.io -u "$USUARIO_GHCR" --password-stdin >/dev/null || {
    desfazer_compose
    falha "o GHCR recusou o login. Nada mudou."
  }
fi

SERVICOS=(app)
[[ -n "$SO_APP" ]] || SERVICOS=(db migrar app)
compose "$TAG" pull --quiet --policy missing "${SERVICOS[@]}" || {
  desfazer_compose
  falha "não baixei as imagens de $TAG. Nada mudou."
}

if [[ -z "$SO_APP" ]]; then
  # Um erro do Postgres pode citar o conteúdo de uma linha: fica só na VPS.
  rm -f migracao.log
  (umask 077 && compose "$TAG" run --rm -T migrar </dev/null >migracao.log 2>&1) || {
    desfazer_compose
    falha "a migração falhou. O app não foi trocado. O motivo está na VPS, em $PWD/migracao.log"
  }
fi

if ! subir_app "$TAG"; then
  echo "O app $TAG não ficou saudável. Para ver o motivo: docker compose logs app" >&2
  desfazer_compose
  [[ -n "$ANTERIOR" ]] || falha "não há versão anterior para voltar."
  subir_app "$ANTERIOR" || falha "a versão anterior ($ANTERIOR) também não subiu."
  falha "voltei o app para $ANTERIOR. O banco continua com a migração nova."
fi

gravar COMPOSE_FILE compose.yaml:compose.vps.yaml
gravar JARVIS_TAG "$TAG"
echo "No ar: $TAG"
