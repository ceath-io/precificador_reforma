-- 0006_precificacao_servico_campos.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0326_planejamento_tributario_precificacao_servico_campos.sql
-- Módulo Planejamento Tributário · Precificação v2 · Sprint 3 (SERVIÇO, fatia 3a) — Migration A3
-- (spec docs/ai-spec/precificacao-tributaria/20 §14.3, §14.5). Molde LITERAL da 0324.
--
-- O que entra (delta sobre a 0324 — o resto do modelo de precificação fica como está):
--   1) precificacao_casos += a taxa de SAÍDA do prestador (§14.3):
--      · iss_saida_rate — ISS INCLUDED (no preço) na saída do serviço, fonte 'input': a alíquota
--        municipal (2-5%) vem do caso, exatamente como o icms_saida_rate do comércio. A rampa 2029-2032
--        (fatorVigencia 0,9/0,8/0,7/0,6 — ADCT arts. 128/129, a régua de fracaoIssVigente) e a extinção
--        2033 são ESTRUTURA no catálogo 0327 — a coluna continua existindo, só deixa de ter linha que
--        a leia.
--      Default 0: casos de comércio (1a) e indústria (2a) re-salvos sem mexer não mudam de resultado
--      (AC-307).
--   2) CHECK de frações estendido — DROP CONSTRAINT IF EXISTS + ADD com a lista EXATA da 0324 (que já
--      tem ipi_saida_rate/is_rate) MAIS o campo novo (drop+add no mesmo begin/commit = idempotente como
--      par; ADD valida as linhas existentes, que passam: coluna nova nasce 0).
--   3) salvar_caso RECRIADA da 0324 + 1 campo S3 (3ª recriação): o INSERT e o UPDATE da RPC são listas
--      LITERAIS de colunas — campo extra no jsonb era descartado em silêncio (§13.4) —, então a função
--      precisa ser recriada por inteiro. Corpo copiado da 0324 (a versão VIGENTE) com EXATAMENTE 3
--      mudanças (coluna no INSERT, valor no INSERT, set no UPDATE), todas lendo
--      coalesce((p_caso->>'iss_saida_rate')::numeric, 0). Assinatura INALTERADA → grants preservados;
--      revoke/grant re-declarados por garantia (molde 0319).
--
-- Convenções (0238/0247/0256/0322/0324): numeric(18,10) taxa (o motor converte p/ Rate na borda); sem
-- CREATE TYPE; ADDITIVE ONLY (o único DROP é do constraint, p/ recriá-lo mais largo com o mesmo nome);
-- idempotente; transacional.


-- ══════════════════════════════════════════════════════════════════════════════
-- 1. Coluna nova de saída do prestador (§14.3) — default 0 preserva os casos da 1a/2a (AC-307)
-- ══════════════════════════════════════════════════════════════════════════════
alter table precificacao.precificacao_casos
  add column if not exists iss_saida_rate numeric(18,10) not null default 0;

-- ══════════════════════════════════════════════════════════════════════════════
-- 2. CHECK de frações — lista da 0324 + iss_saida_rate (todas as frações em 0..1)
-- ══════════════════════════════════════════════════════════════════════════════
alter table precificacao.precificacao_casos
  drop constraint if exists pt_precificacao_casos_fracoes_ck;
alter table precificacao.precificacao_casos
  add constraint pt_precificacao_casos_fracoes_ck check (
    comissao_rate           between 0 and 1 and taxa_financeira_rate between 0 and 1
    and rateio_fixas_rate   between 0 and 1 and margem_alvo_rate     between 0 and 1
    and icms_saida_rate     between 0 and 1 and credito_comprador_frac between 0 and 1
    and repasse_fornecedor_frac between 0 and 1
    and ipi_saida_rate      between 0 and 1 and is_rate              between 0 and 1
    and iss_saida_rate      between 0 and 1
  );

-- ══════════════════════════════════════════════════════════════════════════════
-- 3. salvar_caso — RECRIADA da 0324 §3 + 1 campo S3 (iss_saida_rate no INSERT E no UPDATE);
--    NADA mais muda no corpo (diff mínimo). Contrato preservado: p_caso_id NULL = INSERT; senão UPDATE
--    (lock + guarda de arquivado). p_caso = estado COMPLETO do caso (chaves = nomes das colunas; chave
--    ausente = default da coluna; input_hash/engine_version NÃO vêm daqui — só registrar_resultado
--    escreve). Substitui os componentes (delete + insert na ordem; ordem = índice). Volta o status p/
--    'rascunho': o resultado anterior deixa de valer (a tela compara input_hash).
--    Códigos: CASO_INVALIDO · COMPONENTES_INVALIDOS · CAMPO_OBRIGATORIO(campo) · REGIME_INVALIDO ·
--             NATUREZA_OBRIGATORIA · NATUREZA_DESTINO_INVALIDA · CASO_NAO_ENCONTRADO · CASO_ARQUIVADO.
--    Valores fora dos enums estouram no CHECK (a zod da action é a primeira linha; aqui é a última).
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
      icms_saida_rate, ipi_saida_rate, is_rate, iss_saida_rate, credito_comprador_frac, repasse_fornecedor_frac, anos_ref, status, created_by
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
      coalesce((p_caso->>'ipi_saida_rate')::numeric, 0),
      coalesce((p_caso->>'is_rate')::numeric, 0),
      coalesce((p_caso->>'iss_saida_rate')::numeric, 0),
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
      ipi_saida_rate             = coalesce((p_caso->>'ipi_saida_rate')::numeric, 0),
      is_rate                    = coalesce((p_caso->>'is_rate')::numeric, 0),
      iss_saida_rate             = coalesce((p_caso->>'iss_saida_rate')::numeric, 0),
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

-- Assinatura inalterada preserva os grants da 0322/0324; re-declarados por garantia (molde 0319:44).


