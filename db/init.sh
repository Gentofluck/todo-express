#!/bin/sh
set -eu

psql --set=ON_ERROR_STOP=1 --username=postgres --dbname=todo_study --file=/etc/todo/schema.sql

psql --set=ON_ERROR_STOP=1 --username=postgres --dbname=todo_study \
	--set=app_password="$APP_DB_PASSWORD" --set=reviewer_password="$REVIEWER_DB_PASSWORD" <<'SQL'
BEGIN;

CREATE ROLE todo_app LOGIN PASSWORD :'app_password';
CREATE ROLE todo_reviewer LOGIN PASSWORD :'reviewer_password';

REVOKE ALL ON DATABASE todo_study FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE todo_study TO todo_app, todo_reviewer;
GRANT USAGE ON SCHEMA public TO todo_app, todo_reviewer;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO todo_app, todo_reviewer;

COMMIT;
SQL
