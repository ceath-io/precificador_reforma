-- 0003_compras_nfe.sql
-- Compras da empresa vindas de XML de NF-e/NFC-e: a fonte do picker "Adicionar da NF-e" do caso.
--
-- No sistema de origem as compras vinham das ANÁLISES do Planejamento Tributário (analises → analise_versoes →
-- operacoes_fiscais, ingeridas pela RPC 0248/0317/0319). O módulo independente não tem análises: a NF
-- pertence direto à EMPRESA. O que se preserva, por ser regra fiscal e não encanamento:
--   • a ÓTICA DA EMPRESA (0317): empresa DESTINATÁRIA de nfe/nfce → a operação é ENTRADA (compra) e o
--     débito destacado de ICMS/PIS/COFINS/IPI vira CRÉDITO (ICMS-ST não vira crédito simples);
--   • dedup por chave+item (re-enviar o mesmo XML não duplica custo);
--   • cancelamento na origem marca as operações daquela chave como canceladas;
--   • ausência ≠ zero (valores nulos ficam nulos).
-- O XML original fica guardado (auditável): `notas_fiscais.xml_conteudo`, deduplicado por sha256.

create table if not exists precificacao.notas_fiscais (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references precificacao.empresas(id),
  tipo_documento  text not null check (tipo_documento in ('nfe','nfce')),
  chave_fiscal    text,
  nome_original   text not null,
  tamanho_bytes   int  not null check (tamanho_bytes > 0),
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  xml_conteudo    text not null,
  parser_version  text,
  enviado_por     uuid references precificacao.usuarios(id),
  enviado_em      timestamptz not null default now(),
  constraint notas_fiscais_empresa_sha_uk unique (empresa_id, sha256)
);
create index if not exists notas_fiscais_chave_idx on precificacao.notas_fiscais (empresa_id, chave_fiscal);

create table if not exists precificacao.operacoes_fiscais (
  id                 uuid primary key default gen_random_uuid(),
  empresa_id         uuid not null references precificacao.empresas(id),
  nota_fiscal_id     uuid not null references precificacao.notas_fiscais(id),
  direcao            text not null check (direcao in ('entrada','saida')),
  tipo_documento     text not null,
  chave_fiscal       text,
  numero             bigint,
  serie              int,
  item_seq           int,
  data_operacao      date,
  competencia        date,
  emitente_cnpj      text,
  contraparte_cnpj   text,
  cfop               text,
  cst_icms           text,
  cst_pis            text,
  cst_cofins         text,
  ncm                text,
  uf_origem          text,
  uf_destino         text,
  quantidade         numeric(18,4),
  valor_bruto        numeric(18,2),
  desconto           numeric(18,2),
  frete              numeric(18,2),
  outras_despesas    numeric(18,2),
  valor_operacao     numeric(18,2),
  cancelada          boolean not null default false,
  dedupe_key         text not null,
  parser_version     text,
  created_by         uuid references precificacao.usuarios(id),
  created_at         timestamptz not null default now(),
  constraint operacoes_fiscais_dedupe_uk unique (empresa_id, dedupe_key)
);
create index if not exists operacoes_fiscais_picker_idx
  on precificacao.operacoes_fiscais (empresa_id, direcao, cancelada, data_operacao desc);

create table if not exists precificacao.operacao_tributos_origem (
  id              uuid primary key default gen_random_uuid(),
  operacao_id     uuid not null references precificacao.operacoes_fiscais(id) on delete cascade,
  tributo_codigo  text not null,
  base_calculo    numeric(18,2),
  aliquota        numeric(18,6),
  valor           numeric(18,2),
  cst_codigo      text,
  natureza        text not null check (natureza in ('debito','credito','retencao','informativo')),
  constraint operacao_tributos_origem_uk unique (operacao_id, tributo_codigo, natureza)
);

-- ══════════════════════════════════════════════════════════════════════════════
-- ingerir_nfe_compra — p_record = ParserRecord (lib/fiscal/parsers/types.ts) inteiro em jsonb.
-- Pré-condição (verificada pela aplicação ANTES de chamar, e de novo aqui): a NF é da empresa.
-- Devolve {ok:true, operacoes, tributos, direcao} | {ok:true, cancelada:true, operacoes_afetadas} |
--         {ok:false, code}.
-- ══════════════════════════════════════════════════════════════════════════════
create or replace function precificacao.ingerir_nfe_compra(
  p_empresa_id uuid, p_nota_fiscal_id uuid, p_record jsonb, p_actor uuid
) returns jsonb language plpgsql
set search_path = precificacao, public as $$
declare
  v_tipo         text := p_record->>'tipo_documento';
  v_chave        text := nullif(p_record->>'chave_fiscal', '');
  v_direcao      text := nullif(p_record->>'direcao', '');
  v_data_op      date := nullif(p_record->>'data_operacao', '')::date;
  v_comp         date := nullif(p_record->>'competencia', '')::date;
  v_cancelada    boolean := coalesce((p_record->>'cancelada')::boolean, false);
  v_parserv      text := nullif(p_record->>'parser_version', '');
  v_numero       bigint := nullif(p_record->>'numero', '')::bigint;
  v_serie        integer := nullif(p_record->>'serie', '')::integer;
  -- CNPJ normalizado SEM perder letras (CNPJ alfanumérico, RFB jul/2026): só tira máscara e espaço.
  v_emit_cnpj    text := regexp_replace(upper(coalesce(p_record->>'emitente_cnpj','')), '[^0-9A-Z]', '', 'g');
  v_contrapt     text := regexp_replace(upper(coalesce(p_record->>'contraparte_cnpj','')), '[^0-9A-Z]', '', 'g');
  v_empresa_cnpj text;
  v_flip_credito boolean := false;
  v_nat          text;
  v_op           record;
  v_trib         jsonb;
  v_op_id        uuid;
  v_dedupe       text;
  v_item_seq     integer;
  v_op_count     int := 0;
  v_trib_count   int := 0;
  v_afetadas     int := 0;
begin
  if coalesce(v_tipo, '') not in ('nfe','nfce') then
    return jsonb_build_object('ok', false, 'code', 'TIPO_INVALIDO');
  end if;

  select cnpj into v_empresa_cnpj from precificacao.empresas where id = p_empresa_id for update;
  if v_empresa_cnpj is null then
    return jsonb_build_object('ok', false, 'code', 'EMPRESA_NAO_ENCONTRADA');
  end if;

  -- Ótica da empresa (molde 0317): emitente = empresa mantém a direção do parser; destinatária vira ENTRADA.
  if v_emit_cnpj = v_empresa_cnpj then
    null;
  elsif v_contrapt <> '' and v_contrapt = v_empresa_cnpj then
    v_direcao := 'entrada';
    v_flip_credito := true;
  else
    return jsonb_build_object('ok', false, 'code', 'NF_NAO_E_DA_EMPRESA');
  end if;
  if v_direcao <> 'entrada' then
    return jsonb_build_object('ok', false, 'code', 'NF_DE_VENDA');
  end if;

  -- Cancelamento na origem: marca as operações da chave; não cria operação.
  if v_cancelada then
    if v_chave is not null then
      update precificacao.operacoes_fiscais
         set cancelada = true
       where empresa_id = p_empresa_id and chave_fiscal = v_chave and cancelada = false;
      get diagnostics v_afetadas = row_count;
    end if;
    insert into precificacao.audit_log (actor_profile_id, actor_type, action, entity_type, entity_id, after_json)
    values (p_actor, case when p_actor is null then 'system' else 'user' end,
            'nfe_cancelada', 'nota_fiscal', p_nota_fiscal_id,
            jsonb_build_object('chave_fiscal', v_chave, 'operacoes_afetadas', v_afetadas));
    return jsonb_build_object('ok', true, 'cancelada', true, 'operacoes_afetadas', v_afetadas);
  end if;

  for v_op in
    select value as op, ordinality as ord
      from jsonb_array_elements(coalesce(p_record->'operacoes', '[]'::jsonb)) with ordinality
  loop
    v_item_seq := nullif(v_op.op->>'item_seq', '')::integer;
    v_dedupe := coalesce(v_chave, 'nf:' || p_nota_fiscal_id::text) || ':' || coalesce(v_item_seq::text, v_op.ord::text);

    insert into precificacao.operacoes_fiscais
      (empresa_id, nota_fiscal_id, direcao, tipo_documento, chave_fiscal, numero, serie, item_seq,
       data_operacao, competencia, emitente_cnpj, contraparte_cnpj, cfop, cst_icms, cst_pis, cst_cofins,
       ncm, uf_origem, uf_destino, quantidade, valor_bruto, desconto, frete, outras_despesas,
       valor_operacao, cancelada, dedupe_key, parser_version, created_by)
    values
      (p_empresa_id, p_nota_fiscal_id, v_direcao, v_tipo, v_chave, v_numero, v_serie, v_item_seq,
       v_data_op, v_comp, nullif(v_emit_cnpj,''), nullif(v_contrapt,''), nullif(v_op.op->>'cfop',''),
       nullif(v_op.op->>'cst_icms',''), nullif(v_op.op->>'cst_pis',''), nullif(v_op.op->>'cst_cofins',''),
       nullif(v_op.op->>'ncm',''), nullif(v_op.op->>'uf_origem',''), nullif(v_op.op->>'uf_destino',''),
       (v_op.op->>'quantidade')::numeric, (v_op.op->>'valor_bruto')::numeric,
       (v_op.op->>'desconto')::numeric, (v_op.op->>'frete')::numeric,
       (v_op.op->>'outras_despesas')::numeric, (v_op.op->>'valor_operacao')::numeric,
       false, v_dedupe, v_parserv, p_actor)
    on conflict (empresa_id, dedupe_key) do update set
      nota_fiscal_id = excluded.nota_fiscal_id, direcao = excluded.direcao,
      tipo_documento = excluded.tipo_documento, chave_fiscal = excluded.chave_fiscal,
      numero = excluded.numero, serie = excluded.serie, item_seq = excluded.item_seq,
      data_operacao = excluded.data_operacao, competencia = excluded.competencia,
      emitente_cnpj = excluded.emitente_cnpj, contraparte_cnpj = excluded.contraparte_cnpj,
      cfop = excluded.cfop, cst_icms = excluded.cst_icms, cst_pis = excluded.cst_pis,
      cst_cofins = excluded.cst_cofins, ncm = excluded.ncm, uf_origem = excluded.uf_origem,
      uf_destino = excluded.uf_destino, quantidade = excluded.quantidade,
      valor_bruto = excluded.valor_bruto, desconto = excluded.desconto, frete = excluded.frete,
      outras_despesas = excluded.outras_despesas, valor_operacao = excluded.valor_operacao,
      cancelada = false, parser_version = excluded.parser_version
    returning id into v_op_id;

    -- Re-ingestão idempotente: os tributos da operação são substituídos (sem natureza órfã).
    delete from precificacao.operacao_tributos_origem where operacao_id = v_op_id;

    for v_trib in select value from jsonb_array_elements(coalesce(v_op.op->'tributos', '[]'::jsonb))
    loop
      v_nat := coalesce(nullif(v_trib->>'natureza',''), 'informativo');
      if v_flip_credito and v_nat = 'debito' and (v_trib->>'tributo_codigo') in ('ICMS','PIS','COFINS','IPI') then
        v_nat := 'credito';
      end if;
      insert into precificacao.operacao_tributos_origem
        (operacao_id, tributo_codigo, base_calculo, aliquota, valor, cst_codigo, natureza)
      values
        (v_op_id, coalesce(nullif(v_trib->>'tributo_codigo',''), 'DESCONHECIDO'),
         (v_trib->>'base_calculo')::numeric, (v_trib->>'aliquota')::numeric, (v_trib->>'valor')::numeric,
         nullif(v_trib->>'cst_codigo',''), v_nat)
      on conflict (operacao_id, tributo_codigo, natureza) do update set
        base_calculo = excluded.base_calculo, aliquota = excluded.aliquota,
        valor = excluded.valor, cst_codigo = excluded.cst_codigo;
      v_trib_count := v_trib_count + 1;
    end loop;

    v_op_count := v_op_count + 1;
  end loop;

  update precificacao.notas_fiscais set chave_fiscal = v_chave, parser_version = v_parserv
   where id = p_nota_fiscal_id;

  insert into precificacao.audit_log (actor_profile_id, actor_type, action, entity_type, entity_id, after_json)
  values (p_actor, case when p_actor is null then 'system' else 'user' end,
          'nfe_compra_ingerida', 'nota_fiscal', p_nota_fiscal_id,
          jsonb_build_object('empresa_id', p_empresa_id, 'chave_fiscal', v_chave, 'competencia', v_comp,
                             'operacoes', v_op_count, 'tributos', v_trib_count,
                             'parser_version', v_parserv, 'direcao_rederivada', v_flip_credito));

  return jsonb_build_object('ok', true, 'operacoes', v_op_count, 'tributos', v_trib_count, 'direcao', v_direcao);
end $$;
