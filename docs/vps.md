# VPS do JARVIS

Do servidor vazio à tela no celular: dois scripts e seis comandos. Nada fica aberto para a internet, e só você abre a tela.

Servidor: Ubuntu 26.04 LTS (ou 24.04) só com o sistema, sem painel e sem aplicativo pré-instalado, com a sua chave SSH cadastrada na criação. Os dois scripts de `infra/vps/` fecham o servidor antes de o app chegar: login só por chave, sem root, firewall ligado, atualizações automáticas e, no fim, SSH só pelo Tailscale.

Cada script mostra o que vai fazer, pede confirmação antes de qualquer passo que possa trancar você do lado de fora e pode ser rodado de novo sem estragar nada.

## 1. Preparação (como root)

No notebook:

```bash
ssh -i ~/.ssh/vps_jarvis root@IP_DA_VPS
```

Na VPS, baixe o script, leia e rode:

```bash
curl -fsSLO https://raw.githubusercontent.com/ericmartins0203/Jarvis/main/infra/vps/01-base.sh
less 01-base.sh
bash 01-base.sh eric
```

O script vai:

1. atualizar o sistema e acertar o fuso para São Paulo;
2. criar o usuário `eric` com sudo, copiando a chave SSH do root, e pedir uma senha para ele (ela serve só para o sudo);
3. ligar as atualizações automáticas de segurança, com reinício às 4h30 quando uma atualização pedir;
4. criar 2 GB de swap;
5. instalar o Docker do repositório oficial. As portas publicadas pelos containers ficam presas em `127.0.0.1` por padrão, porque o Docker passa por cima do firewall;
6. ligar o firewall, deixando entrar só SSH;
7. pedir que você teste o login com o novo usuário e, só depois do seu "s", desligar o login do root e o login por senha.

No passo 7, **abra outro terminal** no notebook e teste antes de responder:

```bash
ssh -i ~/.ssh/vps_jarvis eric@IP_DA_VPS
sudo true
```

Depois, no `~/.ssh/config` do notebook, troque `User root` por `User eric`.

## 2. Tailscale (como eric)

Instale o Tailscale no notebook e no celular e entre com a mesma conta. Na VPS:

```bash
curl -fsSLO https://raw.githubusercontent.com/ericmartins0203/Jarvis/main/infra/vps/02-tailscale.sh
less 02-tailscale.sh
sudo bash 02-tailscale.sh
```

O script instala o Tailscale, mostra um link para você autorizar a máquina (ela aparece como `jarvis`) e, depois do seu teste pelo endereço `100.x.y.z`, fecha o SSH para a internet.

**Antes de fechar, desligue a expiração da máquina:** em <https://login.tailscale.com/admin/machines>, na linha `jarvis`, menu ⋯ → *Disable key expiry*. Por padrão, o Tailscale desconecta cada máquina depois de 180 dias. Com o SSH fechado para a internet, você ficaria do lado de fora.

Ao final, o `~/.ssh/config` do notebook fica assim:

```
Host jarvis
  HostName 100.x.y.z
  User eric
  IdentityFile ~/.ssh/vps_jarvis
```

## 3. A tela no ar

Na VPS, com o seu usuário:

```bash
sudo install -d -m 750 -o "$USER" -g "$USER" /opt/jarvis
git clone https://github.com/ericmartins0203/Jarvis.git /opt/jarvis && cd /opt/jarvis
tailscale whois "$(tailscale ip -4)"
```

O terceiro mostra dois nomes: o da máquina, em *Machine* (`jarvis.ALGUMA-COISA.ts.net`), e o seu login, em *User*. Troque os dois abaixo antes de colar:

```bash
(umask 077; set -C; cat > .env) <<FIM
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JARVIS_URL=https://jarvis.ALGUMA-COISA.ts.net:8443
JARVIS_DONO=SEU-LOGIN
FIM
docker compose up -d --build --wait app
sudo tailscale serve --bg --https=8443 3000
```

Para corrigir o `.env` depois, use `nano .env`. O bloco não escreve por cima, de propósito: ele criaria outra senha, e o banco só aceita a primeira.

A montagem leva alguns minutos. Na primeira vez, o último comando mostra um link para ligar o https na sua conta do Tailscale; autorize e rode de novo.

No celular, com o Tailscale ligado, abra o endereço do `JARVIS_URL`, com o `:8443`. No menu do navegador, *Adicionar à tela inicial* deixa um atalho.

**Quem abre a tela:** só o login do `JARVIS_DONO`. O Tailscale Serve diz ao app quem está pedindo, e o app recusa o resto, até um pedido feito de dentro da VPS. A porta é a 8443 porque a 443 fica livre para o conector do Claude.

O https publica o nome da máquina num registro público de certificados. Ninguém abre nada com ele, mas não ponha ali um nome que você não queira ver público.

Para a agenda, cadastre no Google o endereço que a página `/agenda` mostrar ([google-agenda.md](google-agenda.md)), acrescente as credenciais ao `.env` e rode `docker compose up -d --wait app`.

## 4. Antes de confiar

Faça os três, nesta ordem, antes de existir ali algo que você não possa perder.

1. **A porta está trancada.** Abra a tela para a internet de propósito. O comando mostra um link na primeira vez:

   ```bash
   sudo tailscale funnel --bg --https=8443 3000
   ```

   No celular, **desligue o Tailscale** e abra o mesmo endereço pela rede móvel. Pode levar alguns minutos para responder. Tem de aparecer *Este JARVIS só abre para o dono*, e nada mais. Depois, volte a fechar. Vale o último comando dado à porta:

   ```bash
   sudo tailscale serve --bg --https=8443 3000
   sudo tailscale funnel status      # não pode dizer "Funnel on"
   ```

2. **Tudo volta sozinho.** `sudo reboot`, espere uns dois minutos e abra a tela no celular.
3. **O backup volta.** Siga [backup.md](backup.md) até o `restaurar.sh --teste` passar.

## 5. Versão nova, e como voltar

```bash
cd /opt/jarvis
sudo systemctl start jarvis-backup      # um backup de agora, antes de mexer
git switch main && git pull --ff-only
docker compose build --pull && docker compose run --rm migrar && docker compose up -d --wait app
```

O app antigo segue no ar enquanto o novo é montado e o banco, migrado: se um dos dois falhar, a linha para ali e nada foi trocado. Não encurte para um `up --build` só: o Compose tiraria o app antigo do ar antes de migrar.

Se quem falhar for o app novo, a linha termina com erro e a tela fica fora. Volte à versão anterior:

```bash
git log --oneline -10                   # ache a que funcionava
git switch --detach COMMIT
docker compose build --pull && docker compose run --rm migrar && docker compose up -d --wait app
```

**A migração do banco não volta.** A versão antiga sobe assim mesmo, com o banco já migrado, porque ignora a migração que não conhece. Se ela não se entender com o banco, restaure o backup feito antes: [backup.md](backup.md#restaurar).

**Migração que falhou trava as próximas.** O motivo está em `docker compose logs migrar`. Desfaça à mão o que ela tiver deixado pela metade, marque-a como desfeita e suba de novo:

```bash
docker compose run --rm migrar ./node_modules/.bin/prisma migrate resolve --rolled-back NOME_DA_MIGRACAO
```

De vez em quando, duas coisas que não acontecem sozinhas: `docker image prune` apaga as imagens antigas, e `docker compose pull db && docker compose up -d --wait app` traz as correções do Postgres 18.

## Se algo der errado

- **"Este JARVIS só abre para o dono", e você é o dono:** a `JARVIS_DONO` não é igual ao login que o `tailscale whois` mostra. Corrija o `.env` e rode `docker compose up -d --wait app`.
- **`container jarvis-app-1 is unhealthy`:** o motivo está em `docker compose logs app`. O mais comum é faltar a `JARVIS_DONO` no `.env`.
- **"Endereço não permitido":** a mensagem diz qual abrir. A `JARVIS_URL` precisa ter o `:8443`.
- **O endereço não abre no celular:** confira se o Tailscale está ligado ali. Na VPS, `sudo tailscale serve status` mostra o que está publicado, e `docker compose ps`, se o app está `healthy`.
- **`permission denied` no `docker`:** o grupo só vale a partir do próximo login. Saia da VPS e entre de novo.
- **`git: command not found`:** você rodou uma versão antiga do `01-base.sh`. `sudo apt-get install -y git`.
- **O teste de login falhou no passo 7:** responda "n". Nada muda no SSH e o root continua entrando. Confira se a chave do `/root/.ssh/authorized_keys` é a do `vps_jarvis.pub` e rode o script de novo.
- **O WSL não alcança o endereço `100.x.y.z`:** o Tailscale está no Windows e o WSL às vezes não enxerga a rede dele. Ligue o modo de rede espelhado do WSL (`networkingMode=mirrored` na seção `[wsl2]` do `%UserProfile%\.wslconfig`, depois `wsl --shutdown`) ou instale o Tailscale também dentro do WSL.
- **Perdeu o acesso de vez:** o painel da Hostinger tem console e modo de recuperação. Localize essas opções antes de precisar.

## O que vem depois

- **O conector do Claude** (spec 003), na porta 443.
- **Deploy pelo GitHub Actions,** opcional: só compensa quando atualizar à mão incomodar. Está em [deploy.md](deploy.md).
