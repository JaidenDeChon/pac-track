#!/usr/bin/env bash
# Local Postgres (already at $PG), Supabase Auth, PostgREST and a gateway, with the repo's migrations and sample data.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); repo=$1
export JWT_SECRET=local-only-secret-for-throwaway-tests-000000
q() { psql "$PG" -v ON_ERROR_STOP=1 -q "$@"; }
q <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit password 'local'; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login createrole password 'local'; create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth; grant create on database postgres to supabase_auth_admin;
create schema extensions;
SQL
docker run -d --name pt-auth --network host -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://localhost:54321 \
  -e GOTRUE_DB_DRIVER=postgres -e "GOTRUE_DB_DATABASE_URL=${PG/postgres:postgres@/supabase_auth_admin:local@}" -e GOTRUE_SITE_URL=http://localhost:3300 \
  -e GOTRUE_JWT_SECRET=$JWT_SECRET -e GOTRUE_JWT_EXP=${JWT_EXP:-3600} -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_DISABLE_SIGNUP=true -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true supabase/gotrue:v2.184.0 >/dev/null
for i in $(seq 40); do curl -sf localhost:9999/health >/dev/null && break; sleep 0.5; done
q -c "grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;"
# The suggestion form's migration comes from its own branch until that is merged.
for f in $(ls "$repo"/supabase/migrations/*.sql | sort); do
  case $f in *20261224050000*) q -f "$here/form.sql";; esac
  q -f "$f"
done
docker run -d --name pt-rest --network host -e "PGRST_DB_URI=${PG/postgres:postgres@/authenticator:local@}" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET=$JWT_SECRET -e PGRST_SERVER_PORT=3000 postgrest/postgrest:v14.1 >/dev/null
PORT=54321 nohup node "$here/gateway.mjs" > /tmp/gateway.log 2>&1 &
SERVICE=$(node -e "
const {createHmac}=require('node:crypto');const b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const s=b({alg:'HS256',typ:'JWT'})+'.'+b({role:'service_role',exp:4102444800});
console.log(s+'.'+createHmac('sha256',process.env.JWT_SECRET).update(s).digest('base64url'))")
for u in admin reviewer outsider; do
  curl -sf localhost:9999/admin/users -H "Authorization: Bearer $SERVICE" -H 'content-type: application/json' \
    -d "{\"email\":\"$u@example.test\",\"password\":\"throwaway-$u\",\"email_confirm\":true}" >/dev/null
done
q -f "$here/seed.sql"
