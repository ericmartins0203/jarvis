# VPS do JARVIS — primeiro acesso

Servidor: Ubuntu 26.04 LTS (ou 24.04) só com o sistema, sem painel e sem aplicativo pré-instalado, com a sua chave SSH cadastrada na criação. Os dois scripts de `infra/vps/` deixam o servidor fechado enquanto o app não chega: login só por chave, sem root, firewall ligado, atualizações automáticas e, no fim, SSH só pelo Tailscale.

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

Ao final, o `~/.ssh/config` do notebook fica assim:

```
Host jarvis
  HostName 100.x.y.z
  User eric
  IdentityFile ~/.ssh/vps_jarvis
```

## Se algo der errado

- **O teste de login falhou no passo 7:** responda "n". Nada muda no SSH e o root continua entrando. Confira se a chave do `/root/.ssh/authorized_keys` é a do `vps_jarvis.pub` e rode o script de novo.
- **O WSL não alcança o endereço `100.x.y.z`:** o Tailscale está no Windows e o WSL às vezes não enxerga a rede dele. Ligue o modo de rede espelhado do WSL (`networkingMode=mirrored` na seção `[wsl2]` do `%UserProfile%\.wslconfig`, depois `wsl --shutdown`) ou instale o Tailscale também dentro do WSL.
- **Perdeu o acesso de vez:** o painel da Hostinger tem console e modo de recuperação. Localize essas opções antes de precisar.

## O que vem depois (Etapa 2)

Docker Compose com o app e o Postgres, o Caddy na frente do endpoint do MCP (o único com as portas 80 e 443 abertas) e o backup diário do banco para fora da VPS.
