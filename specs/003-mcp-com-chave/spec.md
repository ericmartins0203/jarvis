---
id: 003
title: "O Claude nas tarefas, de qualquer lugar"
status: rascunho
classificacao: estrutural
projeto: jarvis
criado: 2026-12-25
---

# 003 — O Claude nas tarefas, de qualquer lugar

**Risco:** A · **Depende de:** 002, para publicar (o código não espera)

## Problema

O servidor MCP só existe dentro do notebook. O Claude do celular, o da web e as tarefas agendadas não enxergam o JARVIS.

O plano anterior resolvia isso com um servidor de login próprio (OAuth), um domínio, um Caddy e duas portas abertas. Era a entrega mais cara e mais arriscada da fila, para um usuário só.

## Solução

O mesmo servidor, ligado o tempo todo na VPS e publicado em https pelo Tailscale Funnel, sem domínio e sem abrir porta. O Claude se identifica com uma chave fixa num cabeçalho, que os conectores próprios aceitam. São duas chaves: a das conversas usa as 6 ferramentas; a das tarefas agendadas só lê.

| Caminho | A favor | Contra |
|---|---|---|
| **Chave fixa e Funnel** (proposto) | Pouco código; sem login, domínio ou porta aberta | A chave não vence sozinha; depende do Tailscale |
| OAuth próprio, domínio e Caddy | O acesso vence sozinho; é o padrão do protocolo | Login, registro de cliente, renovação e revogação para manter; 80 e 443 abertas |
| Endereço secreto, sem chave | Nenhum código | O endereço vaza em log e histórico |

## Histórias de usuário

1. Quero criar e concluir tarefas pelo Claude do celular, para não abrir o computador.
2. Quero que o resumo da manhã leia as mesmas tarefas da tela, para confiar nele.
3. Quero que uma tarefa agendada não consiga gravar nada, para que um texto malicioso não mexa na minha lista.

## Critérios de aceite

**Acesso**

- **CA-01** — Sem chave, com chave errada ou com a chave na URL: 401, corpo sem detalhe, nenhuma ferramenta listada ou executada.
- **CA-02** — Com a chave de conversa, a lista tem as 6 ferramentas de hoje. Com a agendada, só `listar_tarefas`: chamar outra dá erro de ferramenta inexistente, e nada é gravado.
- **CA-03** — `npm run mcp:chave` cria uma chave de 256 bits, mostra uma vez só e dá a linha com o hash para o `.env`. O servidor só conhece o hash.
- **CA-04** — Cada perfil aceita dois hashes ao mesmo tempo, para trocar a chave sem parar. Sem o hash antigo no `.env`, a chave antiga deixa de valer no próximo início do serviço.
- **CA-05** — Pedido da internet fora das faixas de IP que a Anthropic publica recebe 403 antes de a chave ser olhada. Quem está na rede Tailscale segue para a conferência da chave.
- **CA-06** — Por chave, somando todas as conversas: até 20 gravações em 10 minutos e 60 chamadas por minuto. O que passa é recusado, com texto fixo.
- **CA-07** — Pedido com mais de 100 KB é recusado com 413, antes de ser interpretado.
- **CA-08** — O log tem hora, perfil, ferramenta, resultado e tempo. Nunca a chave, o texto, os argumentos ou a mensagem do banco.

**Convivência**

- **CA-09** — De fora, a VPS continua sem porta aberta. O endereço público só atende `/mcp`; o resto é 404.
- **CA-10** — Parar o MCP não derruba a tela, nem o contrário.
- **CA-11** — O container usa o banco pelo `jarvis_mcp`, com as permissões de hoje.
- **CA-12** — O MCP local do notebook segue funcionando até a virada.
- **CA-15** — O container do MCP alcança o banco, mas não o app: numa rede em comum, quem o invadisse forjaria a identidade do dono e abriria a tela (002).

**Em uso** (Eric)

- **CA-13** — "O que eu tenho aberto?" responde igual à tela, no celular e numa tarefa agendada.
- **CA-14** — Se a tarefa agendada da manhã não ler as tarefas até as 7h de um dia útil, chega um aviso por e-mail.

## Seams de teste

- O serviço HTTP, chamado pelo cliente oficial do MCP — pega: CA-01 a CA-08; não pega: o Funnel.
- A imagem no CI, com o compose — pega: CA-09 a CA-12; não pega: o conector.
- O conector de verdade, à mão — pega: CA-05, CA-13 e CA-14.

## Decisões

- **Container próprio, fora do app:** uma falha no MCP não alcança a tela, e o usuário do banco continua restrito.
- **Sem sessão:** cada pedido se basta. Por isso o limite de gravações passa da conexão para a chave.
- **A faixa de IP é a segunda tranca, não a primeira:** todos os clientes da Anthropic saem por ela.
- **No Claude, as ferramentas que alteram ficam em "sempre perguntar",** menos `criar_tarefa`. Vale em conversa e em tarefa agendada.
- **O aviso usa o Healthchecks.io,** como o backup: quem avisa é ele, porque um JARVIS parado não avisa nada.
- **O OAuth vira estudo,** depois da virada, sem segurar o uso.

## Fora de escopo

OAuth, domínio próprio, apagar tarefa, horas e plano do dia pelo MCP, outros usuários.

## Dúvidas em aberto

Um teste curto, com um servidor descartável que só responde "oi", antes de aprovar:

- **S1** — A conta mostra a opção "API key" ao adicionar um conector próprio? A documentação diz que sim, em todos os planos.
- **S2** — O conector aceita um endereço `.ts.net`, do Funnel?
- **S3** — O servidor recebe o IP de quem chama pelo Funnel? Se não, o CA-05 sai.
- **S4** — Uma tarefa agendada usa o conector sem parar para pedir aprovação?

Se o S2 falhar: domínio e Caddy, com a mesma chave. Se o S1 falhar: OAuth, e este spec volta a ser discutido.

Fontes: [conector próprio por URL](https://claude.com/docs/connectors/custom/remote-mcp), [IPs da Anthropic](https://platform.claude.com/docs/en/api/ip-addresses), [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel), [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve).

## Histórico

- 2026-12-25 — rascunho criado. Substitui o "MCP com login (OAuth), por HTTP" do plano anterior.
- 2026-12-25 — acrescentado o CA-15, consequência do 002.
