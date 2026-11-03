-- 0002_catalogo_normativo.sql
-- Catálogo normativo VERSIONADO (parameter_sets → parameter_values): de onde o motor lê TODA alíquota,
-- faixa e parâmetro (REQ-010 — nenhuma alíquota de produção no código).
--
-- Portado da migration 0254 do sistema de origem (só parameter_sets/parameter_values e a guarda de imutabilidade — regras,
-- regra_versoes e regra_propostas são do Planejamento Tributário e não entram) + 0257 (guarda que impede
-- "des-parentar" um value de um set publicado). Regra: set PUBLICADO é imutável; correção = nova versão.

create or replace function precificacao.guard_normativo_imutavel()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'rascunho' then
      raise exception 'IMMUTABLE_VIOLATION: registro % não pode ser deletado', old.status
        using errcode = 'check_violation';
    end if;
    return old;
  end if;

  new.updated_at := now();

  if old.status <> 'rascunho' then
    -- conteúdo congelado: só status (ciclo) + updated_at podem diferir
    if (pg_catalog.to_jsonb(new) - 'status' - 'updated_at')
       is distinct from (pg_catalog.to_jsonb(old) - 'status' - 'updated_at') then
      raise exception 'IMMUTABLE_VIOLATION: conteúdo de registro % é imutável (correção = nova versão)', old.status
        using errcode = 'check_violation';
    end if;
    -- transição de status só publicado → substituido|revogado
    if new.status is distinct from old.status
       and not (old.status = 'publicado' and new.status in ('substituido','revogado')) then
      raise exception 'IMMUTABLE_VIOLATION: transição de status % -> % não permitida', old.status, new.status
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end $$;

create table if not exists precificacao.parameter_sets (
  id           uuid primary key default gen_random_uuid(),
  code         text not null,
  titulo       text not null,
  categoria    text,
  version      int  not null,
  status       text not null default 'rascunho'
                 check (status in ('rascunho','publicado','substituido','revogado')),
  valid_from   date,
  valid_to     date,
  fonte_legal  text,
  fonte_url    text,
  checksum     text,
  created_by   uuid,
  reviewed_by  uuid,
  published_by uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz,
  constraint pt_parameter_sets_uk unique (code, version),
  constraint pt_parameter_sets_version_ck check (version >= 1),
  constraint pt_parameter_sets_vigencia_ck check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists idx_pt_parameter_sets_code on precificacao.parameter_sets (code, status);

drop trigger if exists trg_pt_parameter_sets_imutavel on precificacao.parameter_sets;
create trigger trg_pt_parameter_sets_imutavel
  before update or delete on precificacao.parameter_sets
  for each row execute function precificacao.guard_normativo_imutavel();

create table if not exists precificacao.parameter_values (
  id               uuid primary key default gen_random_uuid(),
  parameter_set_id uuid not null references precificacao.parameter_sets(id) on delete cascade,
  key              text not null,
  ordem            int  not null default 0,
  value_numeric    numeric,
  value_text       text,
  value_json       jsonb,
  unit             text,
  scope_json       jsonb not null default '{}'::jsonb,
  condition_json   jsonb not null default '{}'::jsonb,
  constraint pt_parameter_values_uk unique (parameter_set_id, key, ordem)
);
create index if not exists idx_pt_parameter_values_set on precificacao.parameter_values (parameter_set_id);

-- value só muta enquanto o SET pai é rascunho; e um value nunca troca de set (0257).
create or replace function precificacao.guard_parameter_values_imutavel()
returns trigger language plpgsql set search_path = '' as $$
declare v_status text;
begin
  if tg_op = 'UPDATE' and new.parameter_set_id is distinct from old.parameter_set_id then
    raise exception 'IMMUTABLE_VIOLATION: parameter_set_id de um value não pode mudar'
      using errcode = 'check_violation';
  end if;
  select status into v_status from precificacao.parameter_sets
   where id = coalesce(new.parameter_set_id, old.parameter_set_id);
  if v_status is not null and v_status <> 'rascunho' then
    raise exception 'IMMUTABLE_VIOLATION: parameter_value de set % é imutável (correção = nova versão do set)', v_status
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_pt_parameter_values_imutavel on precificacao.parameter_values;
create trigger trg_pt_parameter_values_imutavel
  before insert or update or delete on precificacao.parameter_values
  for each row execute function precificacao.guard_parameter_values_imutavel();
