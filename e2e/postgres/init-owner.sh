#!/bin/sh
# Runs once, when the postgres container makes its data folder: the role that owns Spanwire's database and runs its migrations. It is no
# superuser: it can make the role requests run as (CREATEROLE) and owns the tables, nothing more. The superuser (POSTGRES_PASSWORD) is
# only for administering Postgres itself.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v pw="$SPANWIRE_OWNER_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE spanwire_owner LOGIN CREATEROLE PASSWORD :'pw';
ALTER DATABASE :"db" OWNER TO spanwire_owner;
SQL
