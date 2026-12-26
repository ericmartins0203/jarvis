#!/usr/bin/env bash
# Liga a VPS do JARVIS ao Tailscale e, depois do seu teste, fecha o SSH para
# a internet: a partir daí, só quem está na sua rede Tailscale chega ao SSH.
# Rode com o seu usuário, depois do 01-base.sh:  sudo bash 02-tailscale.sh

set -euo pipefail

passo() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m%s\033[0m\n' "$*"; }
falha() { printf '\033[1;31mErro: %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || falha "rode com sudo."
command -v ufw >/dev/null || falha "rode o 01-base.sh antes."
USUARIO="${SUDO_USER:-}"
[[ -n "$USUARIO" && "$USUARIO" != "root" ]] || falha "rode com o seu usuário e sudo, não como root."

# ---------------------------------------------------------------------------
passo "1/3 Instalando o Tailscale"
if ! command -v tailscale >/dev/null; then
  # Instalador oficial: adiciona o repositório do Tailscale e instala o pacote.
  curl -fsSL https://tailscale.com/install.sh | sh
fi
systemctl enable --now tailscaled >/dev/null

# ---------------------------------------------------------------------------
passo "2/3 Entrando na sua rede Tailscale"
if tailscale ip -4 >/dev/null 2>&1; then
  echo "Já está na rede."
else
  aviso "Vai aparecer um link. Abra no navegador e autorize esta máquina com a sua conta do Tailscale."
  tailscale up --hostname=jarvis
fi
IP_TS="$(tailscale ip -4 | head -n1)"
ufw allow in on tailscale0 >/dev/null
echo "Endereço no Tailscale: $IP_TS (nome: jarvis)"

# ---------------------------------------------------------------------------
passo "3/3 Fechar o SSH para a internet"
if ! grep -qE '^OpenSSH +ALLOW +Anywhere' <<< "$(ufw status)"; then
  echo "O SSH já está fechado para a internet."
else
  aviso "Antes, duas coisas. No notebook, com o Tailscale ligado, abra OUTRO terminal:"
  echo "    ssh -i ~/.ssh/vps_jarvis $USUARIO@$IP_TS"
  echo
  aviso "E desligue a expiração desta máquina, senão em 180 dias ela sai da rede, e nem o SSH entra:"
  echo "    https://login.tailscale.com/admin/machines → jarvis → ⋯ → Disable key expiry"
  echo
  aviso "Não feche este terminal até o teste dar certo."
  read -r -p "Entrou pelo Tailscale e desligou a expiração? Posso fechar o SSH para a internet? [s/N] " resposta
  if [[ "${resposta,,}" != "s" ]]; then
    aviso "O SSH continua aberto para a internet (só por chave). Quando o teste der certo, rode de novo."
    exit 0
  fi
  ufw delete allow OpenSSH >/dev/null
fi
ufw status verbose | sed -n '1,12p'

passo "Pronto"
cat <<EOF
- O SSH agora só responde pelo Tailscale. No ~/.ssh/config do notebook:
    Host jarvis
      HostName $IP_TS
      User $USUARIO
      IdentityFile ~/.ssh/vps_jarvis
- Sem o Tailscale ligado no notebook, o ssh não conecta: é o esperado.
- Confira se a expiração da máquina está desligada (Disable key expiry), em
  https://login.tailscale.com/admin/machines
- Próximo passo: a tela no ar (docs/vps.md, passo 3).
- Se um dia perder o acesso, o painel da Hostinger tem opções de emergência
  (console e modo de recuperação). Vale localizar essas opções antes de precisar.
EOF
