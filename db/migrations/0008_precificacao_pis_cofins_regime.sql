-- 0008_precificacao_pis_cofins_regime.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0331_planejamento_tributario_precificacao_pis_cofins_regime.sql
-- Precificação por OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20) · fatia 6d — DP-S3:
-- o ENQUADRAMENTO do PIS/COFINS no Lucro Real vira campo do caso (§22).
--
-- POR QUE ESTE CAMPO EXISTE
-- O motor assume PIS/COFINS NÃO-CUMULATIVO no Lucro Real (9,25% com crédito) e avisa quando o caso é de
-- serviço. O art. 10 da Lei 10.833 mantém CUMULATIVAS (3,65%, SEM crédito) várias receitas de serviço —
-- telecom, saúde, educação, call center, hotelaria, TI, construção por empreitada. O enquadramento não é
-- dedutível do que o caso informa: é juízo do contador. O sistema REGISTRA a escolha, nunca a adivinha.
--
-- Diferença medida (§21.3): 9,25% × 3,65% = 5,6 p.p. da receita, e em serviço o crédito NÃO compensa,
-- porque o custo dominante é mão de obra, que não credita. São R$ 56,00 por mil de receita.
--
-- TRÊS ESTADOS, e NULL NÃO é igual a 'nao_cumulativo':
--   NULL ............. ninguém olhou → calcula como hoje E o aviso continua saindo
--   nao_cumulativo ... alguém olhou e afirmou → calcula como hoje, SEM aviso
--   cumulativo ....... 3,65% na saída e NENHUM crédito de PIS/COFINS na entrada
-- Colapsá-los apagaria a diferença entre "não respondido" e "respondido" — a mesma família do
-- ausência ≠ zero. Por isso NULLABLE e SEM DEFAULT.
--
-- Só tem efeito no LUCRO REAL: no Presumido e no Simples a cumulatividade não é escolha (§4.1).
--
-- ADDITIVE ONLY. Sem CREATE TYPE (convenção da casa: text + CHECK). A RPC é RECRIADA a partir da 0328
-- com TRÊS linhas a mais (coluna no INSERT, valor no INSERT, set no UPDATE) — diff mínimo, de propósito.


-- ══════════════════════════════════════════════════════════════════════════════
-- 1. precificacao_casos += pis_cofins_regime — NULLABLE, SEM DEFAULT
-- ══════════════════════════════════════════════════════════════════════════════
alter table precificacao.precificacao_casos
  add column if not exists pis_cofins_regime text;

alter table precificacao.precificacao_casos
  drop constraint if exists pt_precificacao_casos_pis_cofins_regime_ck;
alter table precificacao.precificacao_casos
  add constraint pt_precificacao_casos_pis_cofins_regime_ck check (
    pis_cofins_regime in ('cumulativo','nao_cumulativo')
  );

comment on column precificacao.precificacao_casos.pis_cofins_regime is
  'DP-S3/§22: enquadramento do PIS/COFINS no Lucro Real. NULL = não informado (motor assume '
  'não-cumulativo E avisa). Art. 10 da Lei 10.833. Ignorado em PRESUMIDO e SIMPLES.';

-- ══════════════════════════════════════════════════════════════════════════════
-- 2. salvar_caso — RECRIADA da 0328 §4 + pis_cofins_regime. NADA mais muda no corpo.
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
  -- S4 (§15.3): as parcelas viajam DENTRO de p_caso; v_ordens/v_nats_p são os conjuntos já vistos no
  -- passe de validação (duplicata de ordem, cobertura das naturezas); v_preco/v_lucro são os do CASO
  -- (derivados da Σ dos itens quando há itens); v_ordem_i é a `ordem` já convertida e blindada.
  v_parcelas   jsonb;
  v_enq        text;
  v_parcela    jsonb;
  v_ordem_p    int;
  v_ordem_i    int;
  v_nat_p      text;
  v_ordens     int[]  := '{}';
  v_nats_p     text[] := '{}';
  v_preco      numeric;
  v_lucro      numeric;
  v_np         int := 0;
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

  -- ── S4: parcelas — validação ANTES de qualquer escrita (mesma razão dos componentes) ──
  -- Ausente/vazio = caso PURO: o bloco inteiro é no-op e as fatias 1a/2a/3a ficam idênticas.
  v_parcelas := case when jsonb_typeof(p_caso->'parcelas') = 'array' then p_caso->'parcelas' else '[]'::jsonb end;
  v_enq      := nullif(btrim(coalesce(p_caso->>'enquadramento_misto', '')), '');

  for v_parcela, v_ordem_p in
    select t.value, (t.ordinality - 1)::int
      from jsonb_array_elements(v_parcelas) with ordinality as t
  loop
    if jsonb_typeof(v_parcela) <> 'object' then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_INVALIDA', 'ordem', v_ordem_p);
    end if;
    -- Toda conversão numérica do payload da parcela acontece AQUI, sob handler: texto não numérico em
    -- `ordem`, `preco_hoje`, `lucro_alvo` ou nas 4 alíquotas levantava 22P02 cru (a RPC EXPLODIA em vez
    -- de devolver {ok:false} como faz com todo o resto), e o estouro do INSERT ainda vinha DEPOIS do
    -- delete das parcelas. O `perform` força as mesmas conversões que o insert fará, no passe onde a
    -- falha ainda é resposta do usuário e não da transação.
    begin
      v_ordem_i := coalesce((v_parcela->>'ordem')::int, v_ordem_p);
      perform (v_parcela->>'preco_hoje')::numeric, (v_parcela->>'lucro_alvo')::numeric,
              (v_parcela->>'icms_saida_rate')::numeric, (v_parcela->>'iss_saida_rate')::numeric,
              (v_parcela->>'ipi_saida_rate')::numeric, (v_parcela->>'is_rate')::numeric;
    exception when invalid_text_representation then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_INVALIDA', 'ordem', v_ordem_p, 'campo', 'numero');
    end;
    v_nat_p := v_parcela->>'natureza';
    -- a parcela é SEMPRE pura: é ela que vira um caso de natureza única no motor
    if v_nat_p is null or v_nat_p not in ('revenda','fabricacao','servico') then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_INVALIDA', 'ordem', v_ordem_p, 'campo', 'natureza');
    end if;
    if nullif(btrim(coalesce(v_parcela->>'descricao', '')), '') is null then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_INVALIDA', 'ordem', v_ordem_p, 'campo', 'descricao');
    end if;
    -- a identidade da parcela é a ORDEM (unique(caso_id, ordem)): duplicata viraria 23505 no insert, e a
    -- RPC devolve {ok:false} — nunca levanta — para payload inválido do usuário.
    if v_ordem_i = any (v_ordens) then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_INVALIDA', 'ordem', v_ordem_p, 'campo', 'ordem');
    end if;
    v_ordens := v_ordens || v_ordem_i;
    -- keep_price é o objetivo em que o contador TRANSCREVE os itens da proposta: preço por parcela
    if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_price' and v_parcela->>'preco_hoje' is null then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_SEM_PRECO', 'ordem', v_ordem_p);
    end if;
    -- SIMÉTRICO ao preço (§15.1): em keep_unit_profit o lucro-alvo também é dado do orçamento, item a
    -- item. Sem esta guarda, `casoDaParcela` caía no `parcela.lucroAlvo ?? caso.lucroAlvo` e CADA item
    -- perseguia o lucro TOTAL da nota — preço inflado ~N×, sem erro e sem aviso em lugar nenhum.
    if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_unit_profit' and v_parcela->>'lucro_alvo' is null then
      return jsonb_build_object('ok', false, 'code', 'PARCELA_SEM_LUCRO', 'ordem', v_ordem_p);
    end if;
    if not (v_nat_p = any (v_nats_p)) then v_nats_p := v_nats_p || v_nat_p; end if;
  end loop;

  -- toda natureza declarada no caso precisa de ao menos UMA parcela: sem isso a receita dessa natureza
  -- sumiria da decomposição (o motor rodaria só as parcelas existentes e a soma não seria o caso).
  if jsonb_array_length(v_parcelas) > 0 then
    foreach v_nat_p in array v_naturezas loop
      if not (v_nat_p = any (v_nats_p)) then
        return jsonb_build_object('ok', false, 'code', 'NATUREZA_SEM_PARCELA', 'natureza', v_nat_p);
      end if;
    end loop;
  end if;

  -- §15.2: o sistema não classifica, ele PERGUNTA. Serviço junto de mercadoria só reparte depois de o
  -- usuário dizer QUAL enquadramento — é o que se defende em fiscalização. FORA desse domínio o campo não
  -- governa nada (duas mercadorias são duas bases de ICMS; caso puro é caso puro), e um 'icms_total'
  -- sobrevivente de uma edição anterior COLAPSARIA o caso no motor: gravar NULL é o que garante que o
  -- banco nunca guarde um enquadramento que ninguém deveria ler.
  if 'servico' = any (v_nats_p) and (v_nats_p && array['revenda','fabricacao']) then
    if v_enq is null then
      return jsonb_build_object('ok', false, 'code', 'ENQUADRAMENTO_OBRIGATORIO');
    end if;
  else
    v_enq := null;
  end if;

  -- §15.3: HAVENDO ITENS, o preco_hoje E o lucro_alvo do CASO são DERIVADOS (Σ das parcelas) — não
  -- existem dois números a conciliar, logo não existe tolerância nem regra de sobra. O gatilho é HAVER
  -- ITENS, não a cardinalidade das naturezas: com natureza única e N itens precificados (duas mercadorias
  -- de NCM diferente, §15.3) o caso gravava o preço DIGITADO enquanto o motor decompunha pela Σ — dois
  -- totais para a mesma nota, e o digitado é que entrava no input_hash.
  -- O `filter` NÃO é decoração: sum() IGNORA NULL, então com só UM item precificado a soma devolveria
  -- aquele valor solto — nem o total, nem "não sei". Total parcial não é total: ou TODO item tem o valor
  -- e o caso deriva a Σ, ou o caso fica NULL.
  v_preco := (p_caso->>'preco_hoje')::numeric;
  v_lucro := (p_caso->>'lucro_alvo')::numeric;
  if jsonb_array_length(v_parcelas) > 0 then
    select case when count(*) filter (where (t.value->>'preco_hoje') is null) = 0
                then sum((t.value->>'preco_hoje')::numeric) end,
           case when count(*) filter (where (t.value->>'lucro_alvo') is null) = 0
                then sum((t.value->>'lucro_alvo')::numeric) end
      into v_preco, v_lucro
      from jsonb_array_elements(v_parcelas) as t;
  end if;

  if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_price' and v_preco is null then
    return jsonb_build_object('ok', false, 'code', 'CAMPO_OBRIGATORIO', 'campo', 'preco_hoje');
  end if;
  if coalesce(p_caso->>'objetivo', 'keep_margin_percent') = 'keep_unit_profit' and v_lucro is null then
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
      icms_saida_rate, ipi_saida_rate, is_rate, iss_saida_rate, credito_comprador_frac, repasse_fornecedor_frac, enquadramento_misto, pis_cofins_regime, anos_ref, status, created_by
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
      v_preco,
      v_lucro,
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
      v_enq,
      -- 6d (§22.1): três estados, e NULL não é default — é "não informado". O CHECK barra qualquer
      -- outro valor; a zod da action é a primeira linha, este é o último.
      nullif(p_caso->>'pis_cofins_regime', ''),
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
      preco_hoje                 = v_preco,
      lucro_alvo                 = v_lucro,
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
      enquadramento_misto        = v_enq,
      pis_cofins_regime          = nullif(p_caso->>'pis_cofins_regime', ''),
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

  -- ── parcelas: substitui o conjunto inteiro, na ordem recebida (já validadas acima) ──
  delete from precificacao.precificacao_parcelas where caso_id = v_id;

  for v_parcela, v_ordem_p in
    select t.value, (t.ordinality - 1)::int
      from jsonb_array_elements(v_parcelas) with ordinality as t
  loop
    v_origem_ref := case when jsonb_typeof(v_parcela->'origem_ref_json') = 'object' then v_parcela->'origem_ref_json' else '{}'::jsonb end;

    insert into precificacao.precificacao_parcelas (
      caso_id, ordem, natureza, descricao, preco_hoje, lucro_alvo,
      icms_saida_rate, iss_saida_rate, ipi_saida_rate, is_rate,
      simples_anexo, lc116_subitem, origem, origem_ref_json, observacao
    ) values (
      v_id, coalesce((v_parcela->>'ordem')::int, v_ordem_p), v_parcela->>'natureza', btrim(v_parcela->>'descricao'),
      (v_parcela->>'preco_hoje')::numeric, (v_parcela->>'lucro_alvo')::numeric,
      -- SEM coalesce(...,0): chave ausente/null no jsonb grava NULL ("herda a alíquota do caso"), e 0 só
      -- chega aqui quando o contador DIGITOU zero (isenção). Coalescer aqui reintroduziria, na RPC, o
      -- mesmo "ausência = zero" que o `not null default 0` da tabela introduzia no banco.
      (v_parcela->>'icms_saida_rate')::numeric,
      (v_parcela->>'iss_saida_rate')::numeric,
      (v_parcela->>'ipi_saida_rate')::numeric,
      (v_parcela->>'is_rate')::numeric,
      v_parcela->>'simples_anexo', v_parcela->>'lc116_subitem',
      coalesce(v_parcela->>'origem', 'manual'), v_origem_ref, v_parcela->>'observacao'
    );
    v_np := v_np + 1;
  end loop;

  insert into precificacao.audit_log
    (actor_profile_id, actor_type, action, entity_type, entity_id, after_json)
  values (p_actor, case when p_actor is null then 'system' else 'user' end,
          'precificacao_caso_salvo', 'precificacao_caso', v_id,
          jsonb_build_object('novo', v_novo, 'empresa_id', v_empresa, 'regime_vendedor', v_regime,
                             'naturezas', to_jsonb(v_naturezas), 'componentes', v_n, 'parcelas', v_np, 'status', 'rascunho'));

  return jsonb_build_object('ok', true, 'caso_id', v_id, 'componentes', v_n);
end $$;

-- Assinatura inalterada preserva os grants da 0322/0324/0326; re-declarados por garantia (molde 0319:44).



