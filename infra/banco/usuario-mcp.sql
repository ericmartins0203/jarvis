-- O usuário do servidor MCP, só com o que as 6 ferramentas usam. Pode rodar
-- quantas vezes quiser: refaz as permissões do zero e troca a senha pela atual
-- do .env. Quem roda é `npm run mcp:preparar`.
--
-- A senha chega pela variável de ambiente MCP_DB_PASSWORD, nunca por aqui.

\set ON_ERROR_STOP on
\set senha ''
\getenv senha MCP_DB_PASSWORD

SELECT :'senha' ~ '^[A-Za-z0-9]{16,}$' AS senha_ok \gset
\if :senha_ok
\else
DO $$ BEGIN
  RAISE EXCEPTION 'Defina MCP_DB_PASSWORD no .env: só letras e números, 16 ou mais (veja docs/mcp.md).';
END $$;
\endif

BEGIN;

SELECT 'CREATE ROLE jarvis_mcp'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'jarvis_mcp') \gexec

ALTER ROLE jarvis_mcp WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'senha';

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM jarvis_mcp;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM jarvis_mcp;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM jarvis_mcp;

GRANT USAGE ON SCHEMA public TO jarvis_mcp;
-- O que não aparece abaixo (horas, cronômetro, conexão com o Google) ele não lê nem escreve.

-- Tarefas: lê, cria e muda as colunas editáveis. Sem DELETE.
GRANT SELECT, INSERT ON tarefas TO jarvis_mcp;
GRANT UPDATE (texto, status, data, hora, est_min, prio, projeto, adiada, feita_em, atualizada_em)
  ON tarefas TO jarvis_mcp;

-- Histórico: só acrescenta. Não lê, não muda, não apaga.
GRANT INSERT ON mudancas TO jarvis_mcp;
GRANT USAGE ON SEQUENCE mudancas_id_seq TO jarvis_mcp;

COMMIT;
