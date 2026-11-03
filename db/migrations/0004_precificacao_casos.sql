-- 0004_precificacao_casos.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0322_planejamento_tributario_precificacao_casos.sql
-- Módulo Planejamento Tributário · Precificação v2 · Sprint 1 (comércio, fatia 1a) — Migration A
-- (spec docs/ai-spec/precificacao-tributaria/20 §3.1, §3.2, §8).
--
-- O que entra:
--   1) precificacao.touch_updated_at() — NÃO existia neste schema (0238:11); molde 0299.
--   2) precificacao_casos        — 1 caso por produto×empresa "já existente hoje" (§3.1): regime do
--      vendedor (snapshot sobrescrevível), naturezas marcáveis (D1), matriz comercial, objetivo do solver,
--      cliente (B2B/B2C + regime), frações parametrizadas (DP-2/DP-5) e anos do comparativo.
--   3) precificacao_componentes  — linhas de custo MARCADAS pelo usuário (D2, §3.2): tipo, natureza-destino,
--      origem (nfe|manual), regime do fornecedor, regime do item, tributos destacados, overrides humanos de
--      crédito (BR-104: quem/quando). FK física intra-schema p/ operacoes_fiscais (ON DELETE SET NULL) +
--      trigger que faz `origem` virar 'manual' com aviso na observação quando a NF-e some (§8).
--   4) precificacao_resultados   — 1 LINHA POR CÁLCULO (§8): snapshot das colunas HOJE|anos + avisos, com
--      input_hash/engine_version (NFR-002). Recalcular = NOVA linha, nunca sobrescrever (convenção 0256).
--   5) Grants + RLS no padrão do schema (loop da 0256): authenticated SÓ lê com
--      iam.has_permission('planejamento_tributario:read'); escrita SÓ via RPC service_role.
--   6) Menu/IAM (§8): iam.modules 'precificacao' (rota /precificacao, categoria 'operacao', ATIVO) +
--      permissão 'precificacao:_access' concedida aos 4 papéis do 0237 (o header só mostra rotas de
--      iam.modules acessíveis por <code>:_access). Gate de escrita das actions = analise.edit (DP-6).
--   7) 3 RPCs public.* (molde 0318): salvar_caso (insert/update + substitui componentes; volta a
--      'rascunho'), registrar_resultado (append + status 'calculado'), arquivar_caso. SECURITY DEFINER,
--      search_path fixo, ator por p_actor, {ok:false,code} p/ regra de negócio, FOR UPDATE antes de checar
--      estado (TOCTOU), 1 INSERT em audit_log, REVOKE public + GRANT service_role.
--
-- Convenções (0238/0247/0256): text+CHECK sem CREATE TYPE (enums ESPELHAM motor/preco-operacao/tipos.ts);
-- numeric(18,2) dinheiro / numeric(18,10) taxa (o motor converte p/ Money/Rate na borda);
-- empresa_id FK LÓGICA (sem references public.empresas); FK física SÓ intra-schema.
-- ADDITIVE ONLY · idempotente · transacional.


-- ══════════════════════════════════════════════════════════════════════════════
-- 1. touch_updated_at — molde controle_notas.touch_updated_at (0299:30-38)
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function precificacao.touch_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Helpers PUROS de conversão jsonb → array (usados pelas RPCs; chave ausente/não-array → NULL).
create or replace function precificacao.jsonb_para_text_array(p jsonb)
returns text[] language sql immutable strict
set search_path = ''
as $$
  select case
    when jsonb_typeof(p) = 'array' then
      coalesce((select array_agg(t.x order by t.ord)
                  from jsonb_array_elements_text(p) with ordinality as t(x, ord)), '{}'::text[])
    else null
  end
$$;

create or replace function precificacao.jsonb_para_int_array(p jsonb)
returns int[] language sql immutable strict
set search_path = ''
as $$
  select case
    when jsonb_typeof(p) = 'array' then
      coalesce((select array_agg(t.x::int order by t.ord)
                  from jsonb_array_elements_text(p) with ordinality as t(x, ord)), '{}'::int[])
    else null
  end
$$;

-- ══════════════════════════════════════════════════════════════════════════════
-- 2. precificacao_casos — 1 caso por produto×empresa (§3.1)
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.precificacao_casos (
  id                         uuid primary key default gen_random_uuid(),
  empresa_id                 uuid not null,                     -- → public.empresas.id (FK LÓGICA cross-schema)
  -- vendedor: snapshot do cadastro, SOBRESCREVÍVEL (simular outro regime)
  regime_vendedor            text not null check (regime_vendedor in ('SIMPLES','PRESUMIDO','REAL')),
  simples_anexo              text check (simples_anexo in ('I','II','III','IV','V')),   -- só SIMPLES
  simples_rbt12              numeric(18,2),                                            -- só SIMPLES
  simples_modo_reforma       text check (simples_modo_reforma in ('por_dentro','por_fora')),  -- só SIMPLES (LC 214 art. 41)
  -- o produto/serviço "já existente hoje"
  nome                       text not null,
  descricao                  text,
  unidade                    text,
  naturezas                  text[] not null default '{revenda}'
                               check (cardinality(naturezas) >= 1
                                      and naturezas <@ array['revenda','fabricacao','servico']),  -- D1: ≥ 1, marcável
  -- insumos da Calculadora oficial (IBS/CBS por ano): NCM p/ mercadoria, NBS p/ serviço
  ncm                        text,
  nbs                        text,
  cclasstrib                 text,
  cst_ibscbs                 text,
  municipio_ibge             text,
  -- a MATRIZ comercial (frações sobre o preço)
  comissao_rate              numeric(18,10) not null default 0,
  taxa_financeira_rate       numeric(18,10) not null default 0,
  rateio_fixas_rate          numeric(18,10) not null default 0,
  margem_alvo_rate           numeric(18,10) not null default 0,
  objetivo                   text not null default 'keep_margin_percent'
                               check (objetivo in ('keep_margin_percent','keep_price','keep_unit_profit')),
  preco_hoje                 numeric(18,2),                     -- obrigatório só em keep_price (validado na RPC)
  lucro_alvo                 numeric(18,2),                     -- obrigatório só em keep_unit_profit (validado na RPC)
  -- cliente (§5.5): B2C nunca credita; B2B regular/Simples define o crédito do comprador
  cliente_tipo               text not null default 'b2b' check (cliente_tipo in ('b2b','b2c')),
  cliente_regime             text not null default 'REGULAR' check (cliente_regime in ('REGULAR','SIMPLES')),
  cliente_credita_pis_cofins boolean not null default false,   -- B2B regular no Lucro Real credita PIS/COFINS hoje
  cliente_uf                 text,                             -- UF de destino; vazio = mesma UF da empresa
  icms_saida_rate            numeric(18,10) not null default 0, -- ICMS da saída HOJE (fonte input); ignorado no SIMPLES
  credito_comprador_frac     numeric(18,10) not null default 1, -- fração IBS/CBS creditável c/ Simples por dentro (CGSN pendente → entrada)
  repasse_fornecedor_frac    numeric(18,10) not null default 1, -- DP-2: fração da desoneração repassada no preço (§4.4)
  anos_ref                   int[] not null default '{2027,2033}',  -- colunas além de HOJE (§6)
  -- auditoria
  status                     text not null default 'rascunho' check (status in ('rascunho','calculado','arquivado')),
  input_hash                 text,                             -- do último cálculo registrado (NFR-002)
  engine_version             text,                             -- idem
  created_by                 uuid,                             -- iam.profiles.id (FK lógica)
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint pt_precificacao_casos_fracoes_ck check (
    comissao_rate           between 0 and 1 and taxa_financeira_rate between 0 and 1
    and rateio_fixas_rate   between 0 and 1 and margem_alvo_rate     between 0 and 1
    and icms_saida_rate     between 0 and 1 and credito_comprador_frac between 0 and 1
    and repasse_fornecedor_frac between 0 and 1
  )
);

create index if not exists idx_pt_precificacao_casos_empresa
  on precificacao.precificacao_casos (empresa_id, updated_at desc);

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_pt_precificacao_casos_touch'
      and tgrelid = 'precificacao.precificacao_casos'::regclass
  ) then
    create trigger trg_pt_precificacao_casos_touch
      before update on precificacao.precificacao_casos
      for each row execute function precificacao.touch_updated_at();
  end if;
end $$;

-- ══════════════════════════════════════════════════════════════════════════════
-- 3. precificacao_componentes — linhas de custo marcadas pelo usuário (§3.2, D2)
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.precificacao_componentes (
  id                          uuid primary key default gen_random_uuid(),
  caso_id                     uuid not null
                                references precificacao.precificacao_casos(id) on delete cascade,
  ordem                       int  not null default 0,
  descricao                   text not null,
  tipo                        text not null check (tipo in (
                                'mercadoria_revenda','insumo','mao_de_obra','servico_tomado',
                                'despesa_direta','rateio_indireto','tributo_nao_reformado')),
  natureza_destino            text[] not null default '{revenda}'
                                check (natureza_destino <@ array['revenda','fabricacao','servico']),  -- ⊆ naturezas do caso
  origem                      text not null default 'manual' check (origem in ('nfe','manual')),
  operacao_fiscal_id          uuid
                                references precificacao.operacoes_fiscais(id) on delete set null,  -- FK física intra-schema
  fornecedor_regime           text not null default 'REGULAR'
                                check (fornecedor_regime in ('REGULAR','SIMPLES_POR_DENTRO','SIMPLES_POR_FORA')),
  regime_item                 text not null default 'normal'
                                check (regime_item in ('normal','st','monofasico','isento')),
  quantidade                  numeric(18,4),                        -- informativa (valor_bruto já é o total da linha)
  valor_bruto                 numeric(18,2) not null default 0,     -- total pago na linha; 0 em tributo_nao_reformado
  aliquota_rate               numeric(18,10),                       -- só tributo_nao_reformado: % sobre o preço (BR-103)
  tributos_json               jsonb not null default '{}'::jsonb,   -- {icms, icms_st, pis, cofins, ipi} string decimal; ausente ≠ zero
  com_ibscbs                  boolean not null default false,       -- só despesa_direta: creditável na reforma (§4.2)
  origem_ref_json             jsonb not null default '{}'::jsonb,   -- snapshot mínimo da NF (chave/item/fornecedor) p/ a 1b
  creditavel_hoje_override    boolean,                              -- NULL = deriva (§4.1); true/false = humano (BR-104)
  creditavel_reforma_override boolean,                              -- NULL = deriva (§4.2); true/false = humano (BR-104)
  override_by                 uuid,                                 -- quem decidiu o override (iam.profiles.id, FK lógica)
  override_at                 timestamptz,
  observacao                  text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

create index if not exists idx_pt_precificacao_componentes_caso
  on precificacao.precificacao_componentes (caso_id, ordem);
create index if not exists idx_pt_precificacao_componentes_op
  on precificacao.precificacao_componentes (operacao_fiscal_id)
  where operacao_fiscal_id is not null;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_pt_precificacao_componentes_touch'
      and tgrelid = 'precificacao.precificacao_componentes'::regclass
  ) then
    create trigger trg_pt_precificacao_componentes_touch
      before update on precificacao.precificacao_componentes
      for each row execute function precificacao.touch_updated_at();
  end if;
end $$;

-- §8: "FK operacao_fiscal_id → operacoes_fiscais (ON DELETE SET NULL + origem vira manual com aviso)".
-- O SET NULL sozinho não muda `origem`; este trigger fecha a lacuna: quando a operação de origem some
-- (cascade do SET NULL) e ninguém mexeu em `origem`, a linha vira entrada manual com o aviso registrado
-- na observação (os valores/tributos ficam — eram um snapshot, não uma referência viva).
create or replace function precificacao.precificacao_componente_desvincula_nfe()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  if old.operacao_fiscal_id is not null and new.operacao_fiscal_id is null and new.origem = 'nfe' then
    new.origem := 'manual';
    new.observacao := concat_ws(' ', new.observacao,
      '[NF-e desvinculada: a operação de origem foi removida; valores mantidos como entrada manual]');
  end if;
  return new;
end;
$$;

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_pt_precificacao_componentes_nfe'
      and tgrelid = 'precificacao.precificacao_componentes'::regclass
  ) then
    create trigger trg_pt_precificacao_componentes_nfe
      before update of operacao_fiscal_id on precificacao.precificacao_componentes
      for each row execute function precificacao.precificacao_componente_desvincula_nfe();
  end if;
end $$;

-- ══════════════════════════════════════════════════════════════════════════════
-- 4. precificacao_resultados — 1 linha por CÁLCULO (§8); a tela lê a mais recente
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.precificacao_resultados (
  id             uuid primary key default gen_random_uuid(),
  caso_id        uuid not null
                   references precificacao.precificacao_casos(id) on delete cascade,
  input_hash     text not null,                          -- hash do input que gerou este snapshot (NFR-002)
  engine_version text,
  colunas_json   jsonb not null default '[]'::jsonb,     -- [{lado, ano, erro?, motivo?, custo, preco, comprador, memoria}]
  avisos_json    jsonb not null default '[]'::jsonb,     -- avisos do caso (overrides, repasse ≠ 100%, Simples por dentro…)
  calculated_by  uuid,                                   -- iam.profiles.id (FK lógica)
  calculated_at  timestamptz not null default now()
);

create index if not exists idx_pt_precificacao_resultados_caso
  on precificacao.precificacao_resultados (caso_id, calculated_at desc);

-- ══════════════════════════════════════════════════════════════════════════════
-- 5. Grants + RLS por PERMISSÃO (loop da 0256): authenticated SÓ lê (:read); escrita só service_role
-- ══════════════════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════════════════
-- 6. Menu/IAM — módulo 'precificacao' (ATIVO, categoria 'operacao') + permissão de visibilidade
-- ══════════════════════════════════════════════════════════════════════════════
-- O AppHeader só mostra rotas de iam.modules acessíveis (get_my_modules → can_access_module →
-- has_permission(code || ':_access')). Nasce ATIVO (spec §8); o upsert NÃO toca is_active (padrão 0237:
-- preserva desativação manual futura).


-- Mesmos 4 papéis do 0237 §4-7 (REG-002: quem opera Fiscal opera Planejamento). Leitura/escrita dos
-- dados continuam gated por planejamento_tributario:read (RLS) e :analise.edit (actions, DP-6).

-- ══════════════════════════════════════════════════════════════════════════════
-- 7a) salvar_caso — p_caso_id NULL = INSERT; senão UPDATE (lock + guarda de arquivado).
--     p_caso = estado COMPLETO do caso (chaves = nomes das colunas; chave ausente = default da coluna;
--     input_hash/engine_version NÃO vêm daqui — só registrar_resultado escreve). Substitui os
--     componentes (delete + insert na ordem; ordem = índice). Volta o status p/ 'rascunho': o
--     resultado anterior deixa de valer (a tela compara input_hash).
--     Códigos: CASO_INVALIDO · COMPONENTES_INVALIDOS · CAMPO_OBRIGATORIO(campo) · REGIME_INVALIDO ·
--              NATUREZA_OBRIGATORIA · NATUREZA_DESTINO_INVALIDA · CASO_NAO_ENCONTRADO · CASO_ARQUIVADO.
--     Valores fora dos enums estouram no CHECK (a zod da action é a primeira linha; aqui é a última).
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function precificacao.salvar_caso(
  p_caso_id uuid, p_caso jsonb, p_componentes jsonb, p_actor uuid
) returns jsonb language plpgsql
set search_path = precificacao, public as $$
declare
  v_id         uuid;
  v_novo       boolean := (p_caso_id is null);
  v_status     text;
  v_empresa    uuid;
  v_regime     text;
  v_nome       text;
  v_naturezas  text[];
  v_anos       int[];
  v_comp       jsonb;
  v_ordem      int;
  v_nat_dest   text[];
  v_tributos   jsonb;
  v_origem_ref jsonb;
  v_ov_hoje    boolean;
  v_ov_ref     boolean;
  v_n          int := 0;
begin
  -- ── validação mínima do payload ───────────────────────────────────────────────
  if p_caso is null or jsonb_typeof(p_caso) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'CASO_INVALIDO');
  end if;
  if p_componentes is not null and jsonb_typeof(p_componentes) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'COMPONENTES_INVALIDOS');
  end if;

  v_empresa := (p_caso->>'empresa_id')::uuid;
  v_regime  := p_caso->>'regime_vendedor';
  v_nome    := nullif(btrim(coalesce(p_caso->>'nome', '')), '');

  if v_empresa is null then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'empresa_id');
  end if;
  if v_nome is null then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'nome');
  end if;
  if v_regime is null or v_regime not in ('SIMPLES','PRESUMIDO','REAL') then
    return jsonb_build_object('ok', false, 'code', 'REGIME_INVALIDO');
  end if;

  v_naturezas := precificacao.jsonb_para_text_array(p_caso->'naturezas');
  if v_naturezas is null or cardinality(v_naturezas) = 0 then
    return jsonb_build_object('ok', false, 'code', 'NATUREZA_OBRIGATORIA');
  end if;

  if v_regime = 'SIMPLES' then
    if p_caso->>'simples_anexo' is null then
      return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'simples_anexo');
    end if;
    if p_caso->>'simples_rbt12' is null then
      return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'simples_rbt12');
    end if;
    if p_caso->>'simples_modo_reforma' is null then
      return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'simples_modo_reforma');
    end if;
  end if;
  if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_price' and p_caso->>'preco_hoje' is null then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'preco_hoje');
  end if;
  if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_unit_profit' and p_caso->>'lucro_alvo' is null then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'lucro_alvo');
  end if;

  v_anos := coalesce(precificacao.jsonb_para_int_array(p_caso->'anos_ref'), '{2027,2033}'::int[]);

  -- ── validação dos componentes ANTES de qualquer escrita ───────────────────────
  -- A RPC devolve {ok:false} (não levanta): se validasse depois do DELETE, um payload inválido
  -- deixaria o caso sem componentes. Por isso o passe de validação é separado do passe de insert.
  for v_comp, v_ordem in
    select t.value, (t.ordinality - 1)::int
      from jsonb_array_elements(coalesce(p_componentes, '[]'::jsonb)) with ordinality as t
  loop
    if jsonb_typeof(v_comp) <> 'object' then
      return jsonb_build_object('ok', false, 'code', 'COMPONENTES_INVALIDOS', 'ordem', v_ordem);
    end if;
    if nullif(btrim(coalesce(v_comp->>'descricao', '')), '') is null then
      return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'componentes[' || v_ordem || '].descricao');
    end if;
    if v_comp->>'tipo' is null then
      return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'componentes[' || v_ordem || '].tipo');
    end if;
    -- natureza-destino ⊆ naturezas do caso (§3.2); ausente/vazia = todas as naturezas do caso
    v_nat_dest := coalesce(precificacao.jsonb_para_text_array(v_comp->'natureza_destino'), v_naturezas);
    if cardinality(v_nat_dest) > 0 and not (v_nat_dest <@ v_naturezas) then
      return jsonb_build_object('ok', false, 'code', 'NATUREZA_DESTINO_INVALIDA', 'ordem', v_ordem);
    end if;
  end loop;

  -- ── caso: insert ou update (lock ANTES de checar o estado — TOCTOU, molde 0318) ──
  if v_novo then
    insert into precificacao.precificacao_casos (
      empresa_id, regime_vendedor, simples_anexo, simples_rbt12, simples_modo_reforma,
      nome, descricao, unidade, naturezas, ncm, nbs, cclasstrib, cst_ibscbs, municipio_ibge,
      comissao_rate, taxa_financeira_rate, rateio_fixas_rate, margem_alvo_rate,
      objetivo, preco_hoje, lucro_alvo, cliente_tipo, cliente_regime, cliente_credita_pis_cofins, cliente_uf,
      icms_saida_rate, credito_comprador_frac, repasse_fornecedor_frac, anos_ref, status, created_by
    ) values (
      v_empresa, v_regime,
      case when v_regime = 'SIMPLES' then p_caso->>'simples_anexo' end,
      case when v_regime = 'SIMPLES' then (p_caso->>'simples_rbt12')::numeric end,
      case when v_regime = 'SIMPLES' then p_caso->>'simples_modo_reforma' end,
      v_nome, p_caso->>'descricao', p_caso->>'unidade', v_naturezas,
      p_caso->>'ncm', p_caso->>'nbs', p_caso->>'cclasstrib', p_caso->>'cst_ibscbs', p_caso->>'municipio_ibge',
      coalesce((p_caso->>'comissao_rate')::numeric, 0),
      coalesce((p_caso->>'taxa_financeira_rate')::numeric, 0),
      coalesce((p_caso->>'rateio_fixas_rate')::numeric, 0),
      coalesce((p_caso->>'margem_alvo_rate')::numeric, 0),
      coalesce(p_caso->>'objetivo', 'keep_margin_percent'),
      (p_caso->>'preco_hoje')::numeric,
      (p_caso->>'lucro_alvo')::numeric,
      coalesce(p_caso->>'cliente_tipo', 'b2b'),
      coalesce(p_caso->>'cliente_regime', 'REGULAR'),
      coalesce((p_caso->>'cliente_credita_pis_cofins')::boolean, false),
      p_caso->>'cliente_uf',
      coalesce((p_caso->>'icms_saida_rate')::numeric, 0),
      coalesce((p_caso->>'credito_comprador_frac')::numeric, 1),
      coalesce((p_caso->>'repasse_fornecedor_frac')::numeric, 1),
      v_anos, 'rascunho', p_actor
    ) returning id into v_id;
  else
    select status into v_status
      from precificacao.precificacao_casos where id = p_caso_id for update;
    if not found then
      return jsonb_build_object('ok', false, 'code', 'CASO_NAO_ENCONTRADO');
    end if;
    if v_status = 'arquivado' then
      return jsonb_build_object('ok', false, 'code', 'CASO_ARQUIVADO');
    end if;

    update precificacao.precificacao_casos set
      empresa_id                 = v_empresa,
      regime_vendedor            = v_regime,
      simples_anexo              = case when v_regime = 'SIMPLES' then p_caso->>'simples_anexo' end,
      simples_rbt12              = case when v_regime = 'SIMPLES' then (p_caso->>'simples_rbt12')::numeric end,
      simples_modo_reforma       = case when v_regime = 'SIMPLES' then p_caso->>'simples_modo_reforma' end,
      nome                       = v_nome,
      descricao                  = p_caso->>'descricao',
      unidade                    = p_caso->>'unidade',
      naturezas                  = v_naturezas,
      ncm                        = p_caso->>'ncm',
      nbs                        = p_caso->>'nbs',
      cclasstrib                 = p_caso->>'cclasstrib',
      cst_ibscbs                 = p_caso->>'cst_ibscbs',
      municipio_ibge             = p_caso->>'municipio_ibge',
      comissao_rate              = coalesce((p_caso->>'comissao_rate')::numeric, 0),
      taxa_financeira_rate       = coalesce((p_caso->>'taxa_financeira_rate')::numeric, 0),
      rateio_fixas_rate          = coalesce((p_caso->>'rateio_fixas_rate')::numeric, 0),
      margem_alvo_rate           = coalesce((p_caso->>'margem_alvo_rate')::numeric, 0),
      objetivo                   = coalesce(p_caso->>'objetivo', 'keep_margin_percent'),
      preco_hoje                 = (p_caso->>'preco_hoje')::numeric,
      lucro_alvo                 = (p_caso->>'lucro_alvo')::numeric,
      cliente_tipo               = coalesce(p_caso->>'cliente_tipo', 'b2b'),
      cliente_regime             = coalesce(p_caso->>'cliente_regime', 'REGULAR'),
      cliente_credita_pis_cofins = coalesce((p_caso->>'cliente_credita_pis_cofins')::boolean, false),
      cliente_uf                 = p_caso->>'cliente_uf',
      icms_saida_rate            = coalesce((p_caso->>'icms_saida_rate')::numeric, 0),
      credito_comprador_frac     = coalesce((p_caso->>'credito_comprador_frac')::numeric, 1),
      repasse_fornecedor_frac    = coalesce((p_caso->>'repasse_fornecedor_frac')::numeric, 1),
      anos_ref                   = v_anos,
      status                     = 'rascunho'
    where id = p_caso_id;
    v_id := p_caso_id;
  end if;

  -- ── componentes: substitui o conjunto inteiro, na ordem recebida (já validados acima) ──
  delete from precificacao.precificacao_componentes where caso_id = v_id;

  for v_comp, v_ordem in
    select t.value, (t.ordinality - 1)::int
      from jsonb_array_elements(coalesce(p_componentes, '[]'::jsonb)) with ordinality as t
  loop
    v_nat_dest := coalesce(precificacao.jsonb_para_text_array(v_comp->'natureza_destino'), v_naturezas);
    if cardinality(v_nat_dest) = 0 then v_nat_dest := v_naturezas; end if;

    v_tributos   := case when jsonb_typeof(v_comp->'tributos_json')   = 'object' then v_comp->'tributos_json'   else '{}'::jsonb end;
    v_origem_ref := case when jsonb_typeof(v_comp->'origem_ref_json') = 'object' then v_comp->'origem_ref_json' else '{}'::jsonb end;
    v_ov_hoje    := (v_comp->>'creditavel_hoje_override')::boolean;
    v_ov_ref     := (v_comp->>'creditavel_reforma_override')::boolean;

    insert into precificacao.precificacao_componentes (
      caso_id, ordem, descricao, tipo, natureza_destino, origem, operacao_fiscal_id,
      fornecedor_regime, regime_item, quantidade, valor_bruto, aliquota_rate,
      tributos_json, com_ibscbs, origem_ref_json,
      creditavel_hoje_override, creditavel_reforma_override, override_by, override_at, observacao
    ) values (
      v_id, v_ordem, btrim(v_comp->>'descricao'), v_comp->>'tipo', v_nat_dest,
      coalesce(v_comp->>'origem', 'manual'), (v_comp->>'operacao_fiscal_id')::uuid,
      coalesce(v_comp->>'fornecedor_regime', 'REGULAR'), coalesce(v_comp->>'regime_item', 'normal'),
      (v_comp->>'quantidade')::numeric, coalesce((v_comp->>'valor_bruto')::numeric, 0), (v_comp->>'aliquota_rate')::numeric,
      v_tributos, coalesce((v_comp->>'com_ibscbs')::boolean, false), v_origem_ref,
      v_ov_hoje, v_ov_ref,
      case when v_ov_hoje is not null or v_ov_ref is not null then p_actor end,   -- BR-104: quem
      case when v_ov_hoje is not null or v_ov_ref is not null then now() end,     -- BR-104: quando
      v_comp->>'observacao'
    );
    v_n := v_n + 1;
  end loop;

  insert into precificacao.audit_log
    (actor_profile_id, actor_type, action, entity_type, entity_id, after_json)
  values (p_actor, case when p_actor is null then 'system' else 'user' end,
          'precificacao_caso_salvo', 'precificacao_caso', v_id,
          jsonb_build_object('novo', v_novo, 'empresa_id', v_empresa, 'regime_vendedor', v_regime,
                             'naturezas', to_jsonb(v_naturezas), 'componentes', v_n, 'status', 'rascunho'));

  return jsonb_build_object('ok', true, 'caso_id', v_id, 'componentes', v_n);
end $$;


-- ══════════════════════════════════════════════════════════════════════════════
-- 7b) registrar_resultado — APPEND de 1 linha em precificacao_resultados (nunca sobrescreve) +
--     caso vira 'calculado' com input_hash/engine_version do cálculo. O cálculo é do TS (motor puro);
--     aqui só se persiste o snapshot (colunas HOJE|anos + avisos, DTO de strings).
--     Códigos: CAMPO_OBRIGATORIO(input_hash) · COLUNAS_INVALIDAS · AVISOS_INVALIDOS ·
--              CASO_NAO_ENCONTRADO · CASO_ARQUIVADO.
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function precificacao.registrar_resultado(
  p_caso_id uuid, p_input_hash text, p_engine_version text, p_colunas jsonb, p_avisos jsonb, p_actor uuid
) returns jsonb language plpgsql
set search_path = precificacao, public as $$
declare
  v_status text;
  v_res_id uuid;
  v_avisos jsonb := coalesce(p_avisos, '[]'::jsonb);
begin
  if p_input_hash is null or btrim(p_input_hash) = '' then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'input_hash');
  end if;
  if p_colunas is null or jsonb_typeof(p_colunas) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'COLUNAS_INVALIDAS');
  end if;
  if jsonb_typeof(v_avisos) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'AVISOS_INVALIDOS');
  end if;

  -- lock ANTES de checar o estado (TOCTOU, molde 0318): serializa contra arquivar/salvar concorrentes
  select status into v_status
    from precificacao.precificacao_casos where id = p_caso_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'CASO_NAO_ENCONTRADO');
  end if;
  if v_status = 'arquivado' then
    return jsonb_build_object('ok', false, 'code', 'CASO_ARQUIVADO');
  end if;

  insert into precificacao.precificacao_resultados
    (caso_id, input_hash, engine_version, colunas_json, avisos_json, calculated_by)
  values (p_caso_id, p_input_hash, p_engine_version, p_colunas, v_avisos, p_actor)
  returning id into v_res_id;

  update precificacao.precificacao_casos
     set status = 'calculado', input_hash = p_input_hash, engine_version = p_engine_version
   where id = p_caso_id;

  insert into precificacao.audit_log
    (actor_profile_id, actor_type, action, entity_type, entity_id, before_json, after_json)
  values (p_actor, case when p_actor is null then 'system' else 'user' end,
          'precificacao_caso_calculado', 'precificacao_caso', p_caso_id,
          jsonb_build_object('status', v_status),
          jsonb_build_object('status', 'calculado', 'resultado_id', v_res_id, 'input_hash', p_input_hash,
                             'engine_version', p_engine_version, 'colunas', jsonb_array_length(p_colunas),
                             'avisos', jsonb_array_length(v_avisos)));

  return jsonb_build_object('ok', true, 'resultado_id', v_res_id);
end $$;


-- ══════════════════════════════════════════════════════════════════════════════
-- 7c) arquivar_caso — status → 'arquivado' (terminal: salvar/registrar passam a devolver CASO_ARQUIVADO).
--     Já arquivado → CASO_ARQUIVADO (não é idempotente por desenho: a tela não deve oferecer 2×).
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function precificacao.arquivar_caso(
  p_caso_id uuid, p_actor uuid
) returns jsonb language plpgsql
set search_path = precificacao, public as $$
declare
  v_status text;
begin
  select status into v_status
    from precificacao.precificacao_casos where id = p_caso_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'CASO_NAO_ENCONTRADO');
  end if;
  if v_status = 'arquivado' then
    return jsonb_build_object('ok', false, 'code', 'CASO_ARQUIVADO');
  end if;

  update precificacao.precificacao_casos
     set status = 'arquivado'
   where id = p_caso_id;

  insert into precificacao.audit_log
    (actor_profile_id, actor_type, action, entity_type, entity_id, before_json, after_json)
  values (p_actor, case when p_actor is null then 'system' else 'user' end,
          'precificacao_caso_arquivado', 'precificacao_caso', p_caso_id,
          jsonb_build_object('status', v_status), jsonb_build_object('status', 'arquivado'));

  return jsonb_build_object('ok', true, 'caso_id', p_caso_id);
end $$;



