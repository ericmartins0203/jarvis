# O Claude nas tarefas do JARVIS (MCP)

O servidor MCP deixa o Claude ler e escrever as tarefas do banco, no Claude Code (WSL) e no Claude Desktop (Windows). Ele roda no notebook: o Claude inicia um container quando precisa e fala com ele pela entrada e saída do processo. Não abre porta e não usa token.

**Diga "no JARVIS".** Até a VPS, o Claude só usa o banco quando você fala isso ("anota no JARVIS pra sexta: ..."). Sem a frase, vale o `tarefas.md`, que continua alimentando o briefing.

| Ferramenta | O que faz |
|---|---|
| `listar_tarefas` | Lê as tarefas, com o dia de hoje e os próximos 14 |
| `criar_tarefa` | Cria uma; se houver parecida aberta, pergunta antes |
| `editar_tarefa` | Muda os campos informados |
| `adiar_tarefa` | Muda o dia |
| `concluir_tarefa`, `reabrir_tarefa` | Fecha e reabre |

Apagar não existe ali: é na tela.

## 1. Preparar

No terminal do WSL, na pasta do projeto, com o JARVIS já no ar ([local.md](local.md)). Gere uma senha:

```bash
openssl rand -hex 24
```

Ponha no `.env` como `MCP_DB_PASSWORD=...` (só letras e números, diferente da `POSTGRES_PASSWORD`) e rode:

```bash
npm run mcp:preparar
```

Ele monta a imagem e cria o usuário restrito `jarvis_mcp` no banco. Pode rodar de novo quando quiser. **Rode de novo** depois de um `git pull` que mude o código (o `docker compose up --build` não refaz a imagem do MCP) e sempre que trocar a senha.

## 2. Claude Code, no WSL

Ainda na pasta do projeto:

```bash
claude mcp add --scope user jarvis -- docker compose -f "$PWD/compose.yaml" run --rm -T --no-deps mcp
claude mcp list
```

O `--scope user` vale para todos os seus projetos.

## 3. Claude Desktop, no Windows

Descubra o nome da sua distribuição com `wsl -l -q`, no PowerShell. No Claude Desktop, abra as configurações, a parte de desenvolvedor, e edite o `claude_desktop_config.json`. Junte isto ao que já existir, trocando `<distro>` e `<user>`:

```json
{
  "mcpServers": {
    "jarvis": {
      "command": "wsl.exe",
      "args": [
        "-d", "<distro>", "-e",
        "docker", "compose", "-f", "/home/<user>/jarvis/compose.yaml",
        "run", "--rm", "-T", "--no-deps", "mcp"
      ]
    }
  }
}
```

O caminho é o do projeto dentro do WSL. Feche o Claude Desktop por completo (também no ícone perto do relógio) e abra de novo.

## 4. O que roda sem perguntar

A combinação é liberar só `listar_tarefas` e `criar_tarefa`. O resto pede o seu ok a cada uso.

- **Claude Code:** em `~/.claude/settings.json`, junte ao que já existir:

  ```json
  {
    "permissions": {
      "allow": ["mcp__jarvis__listar_tarefas", "mcp__jarvis__criar_tarefa"]
    }
  }
  ```

- **Claude Desktop:** quando ele pedir para usar uma dessas duas, escolha permitir sempre. Nas outras, permita só daquela vez.

Não libere o servidor inteiro (`mcp__jarvis`): isso inclui editar e concluir.

## Conferir

1. "O que eu tenho aberto no JARVIS?"
2. "Anota no JARVIS pra sexta: uma tarefa de teste."
3. "Adia essa, no JARVIS, pra segunda."
4. "Conclui essa no JARVIS."

Com a tela aberta, a mudança aparece em até 20 segundos. Com um editor aberto, a tela espera ele fechar.

Depois, feche o Claude Desktop, espere 30 segundos e veja se sobrou container:

```bash
docker ps --filter name=jarvis-mcp-run
```

Se sobrar, pare com `docker stop <nome>`.

## O que fica protegido

- O usuário `jarvis_mcp` lê, cria e muda tarefas. Não apaga, não lê o histórico nem a conexão com o Google e não cria tabelas.
- Cada mudança do Claude fica em `mudancas` com `origem = 'mcp'`.
- Alterar exige a versão que o Claude leu. Se a tarefa mudou no meio, nada é gravado. Na tela, editar, apagar e arrastar na semana fazem o mesmo; arrastar no mês muda só o dia e mantém o horário gravado.
- Caracteres invisíveis ou que invertem a direção do texto são retirados do texto e do projeto.
- No máximo 20 gravações em 10 minutos por conversa.
- O texto das tarefas vai marcado como dado. Isso reduz, mas não elimina, o risco de o Claude seguir algo escrito ali: por isso o ok nas alterações.
- O log do servidor tem só a ferramenta, o resultado e o tempo.
- O que o Claude lê vai para a conversa, como qualquer texto que você cola nela.

## Desfazer

```bash
claude mcp remove --scope user jarvis
docker compose exec -T db psql -U jarvis -d jarvis -c 'DROP OWNED BY jarvis_mcp' -c 'DROP ROLE jarvis_mcp'
```

Tire também o bloco `jarvis` do `claude_desktop_config.json`, as duas linhas do `settings.json` e a `MCP_DB_PASSWORD` do `.env`. As tarefas ficam.

## Se algo der errado

- **`Defina MCP_DB_PASSWORD no .env`:** falta a senha, ela tem menos de 16 caracteres ou tem símbolo.
- **O Claude responde "não conseguiu falar com o banco", com uma referência:** veja se o `db` está no ar (`docker compose ps`). Se estiver, rode `npm run mcp:preparar`: a senha do `.env` pode não ser a do banco. A referência aparece também no log do servidor, com o código do erro.
- **O servidor não conecta no Claude Code:** rode o comando do `docker compose ... run` à mão. Ele deve ficar parado, esperando; saia com Ctrl+C. Se der erro, a mensagem diz o que falta.
- **Não conecta no Desktop:** confira a distribuição, o caminho e se o Docker está ligado. No PowerShell, `wsl.exe -d <distro> -e docker ps` precisa funcionar.
- **O Claude usou o `tarefas.md`:** faltou dizer "no JARVIS".
- **"Esta tarefa mudou…", na tela:** o Claude (ou outra aba) mexeu nela. Copie o que digitou, feche e abra de novo.
