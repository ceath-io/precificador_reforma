-- 0007_precificacao_parcelas.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0328_planejamento_tributario_precificacao_parcelas.sql
-- Módulo Planejamento Tributário · Precificação v2 · Sprint 4 (OPERAÇÕES MISTAS, fatia 4a) — Migration A4
-- (spec docs/ai-spec/precificacao-tributaria/20 §15.1, §15.2, §15.3). Molde LITERAL da 0322 (tabela +
-- trigger + RLS/grants) e da 0326 (recriação da salvar_caso).
--
-- A TESE (§15.0): uma operação mista NÃO é um caso "de natureza mista" — são N operações PURAS vendidas
-- na mesma nota. O motor profundo não muda; a S4 põe um decompositor antes e um somador depois. No banco
-- isso é UMA tabela nova (as linhas de receita) e UMA coluna nova (o enquadramento declarado).
--
-- O que entra (delta sobre a 0326 — o resto do modelo de precificação fica como está):
--   1) precificacao_parcelas — a PARCELA é o ITEM do orçamento, não a natureza ("são itens separados
--      lançados no orçamento, na proposta e na execução", Mauro 09-set). Por isso a chave é
--      (caso_id, ordem) e NÃO (caso_id, natureza): unique por natureza petrificaria um teto de 3 parcelas
--      e proibiria duas mercadorias de NCM/ST diferentes na mesma nota (§15.3). Alíquotas de saída
--      (icms/iss/ipi/is), anexo do Simples (LC 123 art. 18 §4º) e subitem da LC 116 são POR PARCELA.
--      As 4 alíquotas são NULLABLE e SEM DEFAULT: AUSÊNCIA ≠ ZERO (convenção da casa, a mesma do
--      tributos_json do componente). NULL = "em branco, herda a do caso"; 0 = isenção EXPLÍCITA.
--   2) precificacao_casos += enquadramento_misto — NULLABLE e SEM DEFAULT de propósito (§15.2): o sistema
--      não classifica, ele PERGUNTA. Ausente é estado legítimo (caso puro); em caso misto a RPC recusa
--      com ENQUADRAMENTO_OBRIGATORIO. Um default aqui seria o sistema classificando pelo contador.
--   3) salvar_caso RECRIADA da 0326 (5ª recriação), ASSINATURA INALTERADA: as parcelas viajam em
--      p_caso->'parcelas' (nunca como 5º parâmetro — assinatura intacta preserva os grants). Corpo
--      copiado da 0326 (a versão VIGENTE) com EXATAMENTE 6 mudanças: (a) declarações do bloco S4;
--      (b) leitura + validação das parcelas ANTES de qualquer escrita, com preco_hoje E lucro_alvo do
--          caso DERIVADOS da Σ dos itens SEMPRE QUE HÁ ITENS — e derivados só quando TODO item tem o
--          valor (sum() ignora NULL: um único item precificado viraria "total" do caso, número solto que
--          entra no input_hash e vence a Σ no motor);
--      (c) enquadramento_misto no INSERT; (d) preco_hoje/lucro_alvo derivados + enquadramento_misto no
--          UPDATE; (e) terceiro bloco delete+insert (parcelas); (f) contagem de parcelas no audit_log.
--      Códigos NOVOS: PARCELA_INVALIDA · PARCELA_SEM_PRECO · PARCELA_SEM_LUCRO · NATUREZA_SEM_PARCELA ·
--      ENQUADRAMENTO_OBRIGATORIO.
--
-- O GATILHO É "HÁ ITENS", NUNCA "2+ NATUREZAS" (§15.3): duas mercadorias com NCM/ST diferentes são dois
-- itens de UMA natureza, cada um com a sua alíquota — é o cenário que a §15.3 nomeia. Decidir por
-- cardinalidade de naturezas gravava, nesse caso, o preço DIGITADO no lugar da Σ dos itens (e esse número
-- entrava no input_hash), enquanto o motor decompunha pela Σ. Três camadas (RPC, zod, tela) decidiam por
-- naturezas e duas (motor, run) por itens: a costura era o bug.
--
-- Escopo deliberado (4a): a RPC NÃO exige parcela.natureza ⊆ naturezas do caso — o contrato da fatia
-- valida o sentido que importa (natureza declarada SEM receita = NATUREZA_SEM_PARCELA); a simétrica fica
-- para quando a UI da 4a fechar o par natureza×parcela.
--
-- Convenções (0238/0247/0256/0322/0326): numeric(18,10) taxa (o motor converte p/ Rate na borda);
-- numeric(18,2) dinheiro; sem CREATE TYPE; ADDITIVE ONLY (o único DROP é de constraint, p/ recriá-lo com
-- o mesmo nome); idempotente; transacional. RLS/grants no padrão do schema: authenticated SÓ lê com
-- iam.has_permission('planejamento_tributario:read'); escrita SÓ service_role (via RPC).


-- ══════════════════════════════════════════════════════════════════════════════
-- 1. precificacao_parcelas — as LINHAS DE RECEITA do orçamento (§15.3)
-- ══════════════════════════════════════════════════════════════════════════════
create table if not exists precificacao.precificacao_parcelas (
  id               uuid primary key default gen_random_uuid(),
  caso_id          uuid not null
                     references precificacao.precificacao_casos(id) on delete cascade,
  ordem            int  not null,                    -- identidade da parcela no orçamento (§15.3)
  natureza         text not null check (natureza in ('revenda','fabricacao','servico')),  -- SEMPRE pura
  descricao        text not null,                    -- o item como ele sai na proposta
  preco_hoje       numeric(18,2),                    -- keep_price: preço DO ITEM, transcrito da proposta
  lucro_alvo       numeric(18,2),                    -- keep_unit_profit: lucro-alvo DO ITEM
  -- alíquotas de saída DA PARCELA (não do caso): duas mercadorias com NCM/ST distintos são duas parcelas.
  -- NULLABLE e SEM DEFAULT — é a convenção da casa "AUSÊNCIA ≠ ZERO" (a mesma do tributos_json do
  -- componente): NULL = "não informado, HERDA a alíquota do caso"; 0 = isenção/imunidade EXPLÍCITA,
  -- declarada pelo contador. Com `not null default 0` o banco tornaria impossível o que quatro camadas
  -- (spec, zod, tela e motor) documentam: item com o campo em branco viraria 0% e o preço sairia ~26%
  -- abaixo (o dourado do §15.0 devolveria 19.559,90 no lugar de 26.617,30).
  icms_saida_rate  numeric(18,10),
  iss_saida_rate   numeric(18,10),
  ipi_saida_rate   numeric(18,10),
  is_rate          numeric(18,10),
  simples_anexo    text check (simples_anexo in ('I','II','III','IV','V')),  -- segregação LC 123 art. 18 §4º
  lc116_subitem    text,                             -- vai VERBATIM p/ a memória (defesa do enquadramento)
  origem           text not null default 'manual' check (origem in ('manual','orcamento','contabil')),
  origem_ref_json  jsonb not null default '{}'::jsonb,  -- gancho da 4b: nº da proposta / centro de custo
  observacao       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- a chave é a ORDEM, não a natureza (§15.3): "teremos de tudo" — nada de teto de 3 parcelas
  constraint pt_precificacao_parcelas_caso_ordem_uk unique (caso_id, ordem),
  -- fração 0..1 QUANDO informada; NULL passa de propósito (é o "herda do caso", não um valor inválido)
  constraint pt_precificacao_parcelas_fracoes_ck check (
    (icms_saida_rate is null or icms_saida_rate between 0 and 1)
    and (iss_saida_rate is null or iss_saida_rate between 0 and 1)
    and (ipi_saida_rate is null or ipi_saida_rate between 0 and 1)
    and (is_rate        is null or is_rate        between 0 and 1)
  )
);

-- O acesso é sempre "as parcelas DESTE caso, na ordem": o índice do unique (caso_id, ordem) já É esse
-- índice (caso_id é a coluna-líder). Um índice extra só de caso_id seria duplicata pura — não se cria.

do $$ begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_pt_precificacao_parcelas_touch'
      and tgrelid = 'precificacao.precificacao_parcelas'::regclass
  ) then
    create trigger trg_pt_precificacao_parcelas_touch
      before update on precificacao.precificacao_parcelas
      for each row execute function precificacao.touch_updated_at();
  end if;
end $$;

-- ══════════════════════════════════════════════════════════════════════════════
-- 2. Grants + RLS (loop da 0322): authenticated SÓ lê (:read); escrita só service_role
-- ══════════════════════════════════════════════════════════════════════════════

-- ══════════════════════════════════════════════════════════════════════════════
-- 3. precificacao_casos += enquadramento_misto (§15.2) — NULLABLE, SEM DEFAULT
-- ══════════════════════════════════════════════════════════════════════════════
-- Os 4 desfechos: bases_separadas_lc116_ressalva e contratos_autonomos REPARTEM; icms_total e iss_total
-- COLAPSAM o caso numa natureza pura (o custo da outra parcela é absorvido). Sem default porque "não
-- respondido" é diferente de qualquer um dos 4 — e é a RPC que cobra a resposta no caso misto.
alter table precificacao.precificacao_casos
  add column if not exists enquadramento_misto text;

alter table precificacao.precificacao_casos
  drop constraint if exists pt_precificacao_casos_enquadramento_misto_ck;
alter table precificacao.precificacao_casos
  add constraint pt_precificacao_casos_enquadramento_misto_ck check (
    enquadramento_misto in ('bases_separadas_lc116_ressalva','contratos_autonomos','icms_total','iss_total')
  );

-- ══════════════════════════════════════════════════════════════════════════════
-- 4. salvar_caso — RECRIADA da 0326 §3 + o bloco S4; NADA mais muda no corpo (diff mínimo).
--    Contrato preservado: p_caso_id NULL = INSERT; senão UPDATE (lock + guarda de arquivado).
--    p_caso = estado COMPLETO do caso (chaves = nomes das colunas; chave ausente = default da coluna;
--    input_hash/engine_version NÃO vêm daqui — só registrar_resultado escreve). Substitui os componentes
--    E as parcelas (delete + insert na ordem recebida). Volta o status p/ 'rascunho'.
--    Códigos: CASO_INVALIDO · COMPONENTES_INVALIDOS · CAMPO_OBRIGATORIO(campo) · REGIME_INVALIDO ·
--             NATUREZA_OBRIGATORIA · NATUREZA_DESTINO_INVALIDA · CASO_NAO_ENCONTRADO · CASO_ARQUIVADO ·
--             PARCELA_INVALIDA(ordem[,campo]) · PARCELA_SEM_PRECO(ordem) · PARCELA_SEM_LUCRO(ordem) ·
--             NATUREZA_SEM_PARCELA(natureza) · ENQUADRAMENTO_OBRIGATORIO.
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
      icms_saida_rate, ipi_saida_rate, is_rate, iss_saida_rate, credito_comprador_frac, repasse_fornecedor_frac, enquadramento_misto, anos_ref, status, created_by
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


