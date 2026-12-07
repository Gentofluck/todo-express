#!/bin/sh
set -eu

install -d -m 700 -o postgres -g postgres /run/todo-postgres
install -m 600 -o postgres -g postgres /run/input-tls/server.key /run/todo-postgres/server.key
install -m 644 -o postgres -g postgres /run/input-tls/server.crt /run/todo-postgres/server.crt

exec docker-entrypoint.sh postgres \
	-c hba_file=/etc/todo/pg_hba.conf \
	-c ssl=on \
	-c ssl_cert_file=/run/todo-postgres/server.crt \
	-c ssl_key_file=/run/todo-postgres/server.key
