import os
import uuid
from pathlib import Path

import psycopg
import pytest

ROOT = Path(__file__).resolve().parents[2]
ADMIN_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@/postgres?host=/tmp&port=54329")

BOOTSTRAP = """
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
alter role service_role bypassrls;
grant usage on schema extensions to anon, authenticated, service_role;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated;
"""


@pytest.fixture()
def db():
    name = "t_" + uuid.uuid4().hex[:10]
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f"create database {name}")
    conn = psycopg.connect(ADMIN_URL, dbname=name, autocommit=True)
    conn.execute(BOOTSTRAP)
    conn.execute("set search_path = public, extensions")
    for mig in sorted((ROOT / "supabase/migrations").glob("*.sql")):
        conn.execute(mig.read_text())
    yield conn
    conn.close()
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f"drop database {name} with (force)")
