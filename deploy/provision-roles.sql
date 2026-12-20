-- Run once per Pila PostgreSQL 16 database as a superuser or DBA role:
--   psql -X -v ON_ERROR_STOP=1 \
--     -v owner_password='...' \
--     -v runtime_password='...' \
--     -d <pila_db> -f deploy/provision-roles.sql
-- Do not store real passwords in this file, Git or shell history.
BEGIN;
CREATE ROLE pila_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD :'owner_password';
CREATE ROLE pila_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD :'runtime_password';
ALTER SCHEMA public OWNER TO pila_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
COMMIT;
