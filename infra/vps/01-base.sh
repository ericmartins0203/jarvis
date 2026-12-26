#!/usr/bin/env bash
# Preparação inicial da VPS do JARVIS (Ubuntu 26.04 ou 24.04).
# Rode como root, no primeiro acesso:  bash 01-base.sh [usuario]
#
# O que faz, nesta ordem:
#   1. atualiza o sistema e acerta o fuso;
#   2. cria o seu usuário (com sudo) e copia a chave SSH do root para ele;
#   3. liga as atualizações automáticas de segurança;
#   4. cria 2 GB de swap, se não houver;
#   5. instala o Docker do repositório oficial, com as portas presas no
#      endereço local por padrão;
#   6. liga o firewall (só SSH entra);
#   7. depois que você testar o login com o novo usuário, desliga o login
#      do root e o login por senha.
#
# Pode rodar de novo sem estragar nada: cada passo confere se já foi feito.

set -euo pipefail

USUARIO="${1:-eric}"
FUSO="America/Sao_Paulo"

passo() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m%s\033[0m\n' "$*"; }
falha() { printf '\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || falha "rode como root (ou com sudo)."
# shellcheck source=/dev/null
. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || falha "este script é para Ubuntu (encontrei: ${ID:-desconhecido})."
[[ "$USUARIO" =~ ^[a-z][a-z0-9_-]{0,31}$ ]] || falha "nome de usuário inválido: $USUARIO"
[[ -s /root/.ssh/authorized_keys ]] ||
  falha "não achei /root/.ssh/authorized_keys. Cadastre a sua chave SSH no painel da Hostinger antes."

export DEBIAN_FRONTEND=noninteractive
APT=(apt-get -y -q -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold)

# ---------------------------------------------------------------------------
passo "1/7 Atualizando o sistema"
apt-get update -q
"${APT[@]}" upgrade
"${APT[@]}" install ca-certificates curl git gnupg ufw unattended-upgrades
timedatectl set-timezone "$FUSO"
echo "Fuso: $(timedatectl show -p Timezone --value)"

# ---------------------------------------------------------------------------
passo "2/7 Usuário $USUARIO"
if ! id "$USUARIO" &>/dev/null; then
  adduser --disabled-password --gecos "" "$USUARIO"
fi
usermod -aG sudo "$USUARIO"
install -d -m 700 -o "$USUARIO" -g "$USUARIO" "/home/$USUARIO/.ssh"
install -m 600 -o "$USUARIO" -g "$USUARIO" /root/.ssh/authorized_keys "/home/$USUARIO/.ssh/authorized_keys"
# "P" no passwd -S = já tem senha. A senha serve só para o sudo; o login é por chave.
if [[ "$(passwd -S "$USUARIO" | awk '{print $2}')" != "P" ]]; then
  aviso "Crie a senha do $USUARIO. Ela é pedida pelo sudo; o login continua só por chave."
  passwd "$USUARIO"
fi

# ---------------------------------------------------------------------------
passo "3/7 Atualizações automáticas de segurança"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
cat > /etc/apt/apt.conf.d/52jarvis-unattended <<'EOF'
// JARVIS: quando uma atualização pedir (ex.: kernel), reinicia de madrugada.
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
EOF
systemctl enable --now unattended-upgrades >/dev/null

# ---------------------------------------------------------------------------
passo "4/7 Swap"
if [[ -n "$(swapon --show --noheadings)" ]]; then
  echo "Já existe swap: $(swapon --show --noheadings | awk '{print $1, $3}')"
else
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "Swap de 2 GB criado."
fi

# ---------------------------------------------------------------------------
passo "5/7 Docker (repositório oficial)"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${UBUNTU_CODENAME:-$VERSION_CODENAME}
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
  apt-get update -q
  "${APT[@]}" install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
# As portas que o Docker publica passam por cima do ufw. Com "ip": "127.0.0.1",
# um "ports: 5432:5432" esquecido no compose fica só no próprio servidor; para
# abrir de verdade (o Caddy, nas portas 80 e 443), é preciso escrever 0.0.0.0.
# Os logs dos containers giram em 3 arquivos de 10 MB, para não lotar o disco.
if [[ ! -f /etc/docker/daemon.json ]]; then
  install -d -m 755 /etc/docker
  cat > /etc/docker/daemon.json <<'EOF'
{
  "ip": "127.0.0.1",
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
  systemctl restart docker
fi
usermod -aG docker "$USUARIO"
docker --version
docker compose version

# ---------------------------------------------------------------------------
passo "6/7 Firewall"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow OpenSSH >/dev/null
ufw --force enable >/dev/null
ufw status verbose | sed -n '1,12p'

# ---------------------------------------------------------------------------
passo "7/7 SSH só por chave e sem root"
IP_PUBLICO="$(hostname -I | awk '{print $1}')"
CONF_SSH=/etc/ssh/sshd_config.d/01-jarvis.conf
if [[ -f "$CONF_SSH" ]]; then
  echo "Já configurado:"
else
  aviso "Antes de fechar o acesso do root, teste o novo usuário. Num OUTRO terminal do notebook:"
  echo "    ssh -i ~/.ssh/vps_jarvis $USUARIO@$IP_PUBLICO"
  echo "    sudo true        # deve pedir a senha que você acabou de criar"
  echo
  aviso "Não feche este terminal até o teste dar certo."
  read -r -p "Entrou como $USUARIO e o sudo funcionou? [s/N] " resposta
  if [[ "${resposta,,}" != "s" ]]; then
    aviso "Nada mudou no SSH: root e senha continuam valendo. Quando o teste der certo, rode de novo:"
    echo "    bash 01-base.sh $USUARIO"
    exit 0
  fi
  # O sshd usa o PRIMEIRO valor que encontra. Este arquivo é lido antes dos
  # outros da pasta, então vale mesmo que a imagem tenha liberado senha em outro.
  cat > "$CONF_SSH" <<EOF
# JARVIS: login só por chave, sem root, só o usuário $USUARIO.
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers $USUARIO
EOF
  if ! sshd -t; then
    rm -f "$CONF_SSH"
    falha "a configuração do SSH não passou no teste; desfiz a mudança."
  fi
  systemctl reload ssh 2>/dev/null || systemctl restart ssh
fi
sshd -T 2>/dev/null | grep -E '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication|allowusers) '

passo "Pronto"
cat <<EOF
- Entre sempre como $USUARIO:   ssh -i ~/.ssh/vps_jarvis $USUARIO@$IP_PUBLICO
  (no ~/.ssh/config do notebook, troque "User root" por "User $USUARIO")
- O grupo docker vale a partir do próximo login.
- Próximo passo: o Tailscale, com  sudo bash 02-tailscale.sh
EOF
