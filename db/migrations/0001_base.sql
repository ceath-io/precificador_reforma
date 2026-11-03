-- 0001_base.sql
-- Base da instalação independente do módulo de Precificação (uma organização por instalação).
--
-- O que entra:
--   1) schema `precificacao` (tudo do módulo mora nele) + touch_updated_at;
--   2) usuarios / sessoes / login_tentativas — login próprio (e-mail + senha com hash scrypt), papéis
--      'admin' (gerencia usuários) e 'usuario'. O controle de acesso é da APLICAÇÃO (lib/auth): não há
--      RLS porque só o servidor fala com o banco, com um único usuário de banco;
--   3) empresas — cadastro PRÓPRIO do módulo (no sistema de origem vinha de public.empresas);
--   4) audit_log — trilha append-only, mesmas colunas do sistema de origem (as RPCs portadas gravam nele).
--
-- Convenções herdadas do sistema de origem: text + CHECK em vez de CREATE TYPE; numeric para dinheiro/taxa;
-- idempotente (if not exists); o runner (scripts/migrate.ts) envolve o arquivo numa transação.

create schema if not exists precificacao;

-- gen_random_uuid() é nativa do PostgreSQL 13+; nada de extensão.

create or replace function precificacao.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ══════════════════════════════════════════════════════════════════════════════
-- 1. usuarios
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.usuarios (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null,
  nome               text not null,
  papel              text not null default 'usuario' check (papel in ('admin','usuario')),
  senha_hash         text not null,
  ativo              boolean not null default true,
  -- true = o próximo login obriga a trocar a senha (senha criada pelo admin ou redefinida por ele)
  deve_trocar_senha  boolean not null default true,
  ultimo_login_em    timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint usuarios_email_formato_ck check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint usuarios_nome_ck check (btrim(nome) <> '')
);
create unique index if not exists usuarios_email_uk on precificacao.usuarios (email);

drop trigger if exists trg_usuarios_touch on precificacao.usuarios;
create trigger trg_usuarios_touch before update on precificacao.usuarios
  for each row execute function precificacao.touch_updated_at();

-- ══════════════════════════════════════════════════════════════════════════════
-- 2. sessoes — o cookie carrega um token aleatório; o banco guarda só o SHA-256 dele
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.sessoes (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid not null references precificacao.usuarios(id) on delete cascade,
  token_hash    text not null unique,
  criada_em     timestamptz not null default now(),
  expira_em     timestamptz not null,
  revogada_em   timestamptz,
  ip            text,
  user_agent    text
);
create index if not exists sessoes_usuario_idx on precificacao.sessoes (usuario_id);

-- ══════════════════════════════════════════════════════════════════════════════
-- 3. login_tentativas — base do bloqueio por força bruta (N falhas em M minutos por e-mail)
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.login_tentativas (
  id          bigserial primary key,
  email       text not null,
  ip          text,
  sucesso     boolean not null,
  ocorreu_em  timestamptz not null default now()
);
create index if not exists login_tentativas_email_idx on precificacao.login_tentativas (email, ocorreu_em desc);

-- ══════════════════════════════════════════════════════════════════════════════
-- 4. empresas — cadastro do próprio módulo
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.empresas (
  id                  uuid primary key default gen_random_uuid(),
  razao_social        text not null,
  nome_fantasia       text,
  cnpj                text not null,                 -- normalizado (14, sem máscara); alfanumérico RFB jul/2026
  -- regime ATUAL da empresa: pré-preenche o caso (snapshot sobrescrevível lá). NULL = não informado.
  regime_tributario   text check (regime_tributario in ('SIMPLES','PRESUMIDO','REAL')),
  uf                  text check (uf ~ '^[A-Z]{2}$'),
  municipio           text,
  municipio_ibge      text check (municipio_ibge ~ '^[0-9]{7}$'),
  inscricao_estadual  text,
  observacoes         text,
  ativa               boolean not null default true,
  created_by          uuid references precificacao.usuarios(id),
  updated_by          uuid references precificacao.usuarios(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint empresas_cnpj_formato_ck check (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  constraint empresas_razao_ck check (btrim(razao_social) <> '')
);
create unique index if not exists empresas_cnpj_uk on precificacao.empresas (cnpj);
create index if not exists empresas_razao_idx on precificacao.empresas (lower(razao_social));

drop trigger if exists trg_empresas_touch on precificacao.empresas;
create trigger trg_empresas_touch before update on precificacao.empresas
  for each row execute function precificacao.touch_updated_at();

-- ══════════════════════════════════════════════════════════════════════════════
-- 5. audit_log — append-only (mesmas colunas do audit_log do sistema de origem)
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.audit_log (
  id               uuid primary key default gen_random_uuid(),
  actor_profile_id uuid,             -- precificacao.usuarios.id; null = sistema
  actor_type       text,             -- 'user' | 'system'
  action           text not null,
  entity_type      text,
  entity_id        uuid,
  before_json      jsonb,
  after_json       jsonb,
  ip_hash          text,
  created_at       timestamptz not null default now()
);
create index if not exists audit_log_entity_idx on precificacao.audit_log (entity_type, entity_id);
create index if not exists audit_log_created_idx on precificacao.audit_log (created_at desc);

-- Append-only de verdade: UPDATE/DELETE abortam (a trilha não se reescreve).
create or replace function precificacao.guard_audit_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'IMMUTABLE_VIOLATION: audit_log é append-only' using errcode = 'check_violation';
end $$;
drop trigger if exists trg_audit_log_append_only on precificacao.audit_log;
create trigger trg_audit_log_append_only before update or delete on precificacao.audit_log
  for each row execute function precificacao.guard_audit_append_only();
