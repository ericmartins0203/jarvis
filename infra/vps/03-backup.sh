#!/usr/bin/env bash
# Liga o backup diário do banco do JARVIS. Rode depois do primeiro deploy:
#   sudo bash /opt/jarvis/pacote/infra/vps/03-backup.sh
#
# Na primeira vez, cria o /etc/jarvis/backup.env para você preencher e para.
# Na segunda, cria o repositório do restic, faz o primeiro backup e liga o
# timer das 3h30. Pode rodar de novo: é assim que os scripts se atualizam.

set -euo pipefail

passo() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m%s\033[0m\n' "$*"; }
falha() { printf '\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || falha "rode com sudo."
[[ -f /opt/jarvis/.env ]] || falha "faça o primeiro deploy antes (docs/deploy.md)."
AQUI="$(cd "$(dirname "$0")" && pwd)"
CONFIG=/etc/jarvis/backup.env
DESTINO=/usr/local/lib/jarvis

# ---------------------------------------------------------------------------
passo "1/4 Instalando o restic"
command -v restic >/dev/null || { apt-get update -q; DEBIAN_FRONTEND=noninteractive apt-get -y -q install restic; }
restic version

# ---------------------------------------------------------------------------
passo "2/4 Segredos em $CONFIG"
install -d -m 700 /etc/jarvis
if [[ ! -f "$CONFIG" ]]; then
  install -m 600 /dev/null "$CONFIG"
  cat > "$CONFIG" <<'FIM'
# Backup do JARVIS. O que é cada um e onde criar: docs/deploy.md
# Mantenha as aspas simples.

# R2: s3:https://ID_DA_CONTA.r2.cloudflarestorage.com/NOME_DO_BUCKET
# B2: s3:https://s3.REGIAO.backblazeb2.com/NOME_DO_BUCKET
RESTIC_REPOSITORY=''
AWS_ACCESS_KEY_ID=''
AWS_SECRET_ACCESS_KEY=''

# Sem esta senha, os backups não abrem NUNCA mais. Crie e guarde no gerenciador
# de senhas antes de colar aqui.
RESTIC_PASSWORD=''

# Opcional: https://hc-ping.com/...
HEALTHCHECKS_URL=''
FIM
fi
chown root:root "$CONFIG"
chmod 600 "$CONFIG"
set -a
# shellcheck source=/dev/null
. "$CONFIG"
set +a
for nome in RESTIC_REPOSITORY AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY RESTIC_PASSWORD; do
  if [[ -z "${!nome:-}" ]]; then
    aviso "Falta $nome. Preencha e rode este script de novo:"
    echo "    sudo nano $CONFIG"
    exit 0
  fi
done
echo "Preenchido."

# ---------------------------------------------------------------------------
passo "3/4 Repositório do restic"
if restic cat config >/dev/null 2>&1; then
  echo "Já existe."
else
  aviso "Não achei um repositório que abra com esses dados. Vou criar um."
  aviso "Sem a senha do restic não há como recuperar os backups."
  read -r -p "A senha está guardada no gerenciador de senhas, fora desta VPS? [s/N] " resposta
  [[ "${resposta,,}" == "s" ]] || { aviso "Guarde e rode de novo. Nada foi criado."; exit 0; }
  restic init
fi

# ---------------------------------------------------------------------------
passo "4/4 Scripts e timer"
install -d -m 755 "$DESTINO"
install -m 755 "$AQUI/backup.sh" "$AQUI/restaurar.sh" "$DESTINO/"
cat > /etc/systemd/system/jarvis-backup.service <<EOF_UNIDADE
[Unit]
Description=Backup do banco do JARVIS
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
User=root
ExecStart=$DESTINO/backup.sh
TimeoutStartSec=1h
PrivateTmp=yes
EOF_UNIDADE
cat > /etc/systemd/system/jarvis-backup.timer <<'EOF_UNIDADE'
[Unit]
Description=Backup diário do JARVIS

[Timer]
# Antes do reinício das 4h30 (01-base.sh). Se a VPS estava desligada, roda ao ligar.
OnCalendar=*-*-* 03:30
Persistent=true

[Install]
WantedBy=timers.target
EOF_UNIDADE
systemctl daemon-reload

BACKUPS="$(restic snapshots --host jarvis --tag jarvis --json)" || falha "o restic não listou os backups. O timer não foi mexido."
if [[ "$BACKUPS" == "[]" ]]; then
  systemctl start jarvis-backup || falha "o primeiro backup falhou. Veja: journalctl -u jarvis-backup"
elif ! systemctl is-enabled --quiet jarvis-backup.timer 2>/dev/null; then
  # Servidor novo com backups antigos: um backup do banco vazio viraria o "último".
  aviso "Este repositório já tem backups. Se esta VPS é nova, restaure ANTES de ligar o timer:"
  echo "    sudo $DESTINO/restaurar.sh --de-verdade"
  read -r -p "O banco desta VPS já é o certo? Posso ligar o backup diário? [s/N] " resposta
  [[ "${resposta,,}" == "s" ]] || { aviso "Timer desligado. Restaure e rode de novo."; exit 0; }
fi
systemctl enable --now jarvis-backup.timer
systemctl list-timers jarvis-backup.timer --no-pager

passo "Pronto"
cat <<FIM
- Prove que o backup volta:     sudo $DESTINO/restaurar.sh --teste
- Fazer um backup agora:        sudo systemctl start jarvis-backup
- Ver o último:                 journalctl -u jarvis-backup -n 20
FIM
