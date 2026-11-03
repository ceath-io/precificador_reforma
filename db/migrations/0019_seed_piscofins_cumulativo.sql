-- 0019_seed_piscofins_cumulativo.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0332_planejamento_tributario_seed_piscofins_cumulativo.sql
-- Precificação por OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20) · fatia 6d — SEED da
-- alíquota CUMULATIVA de PIS/COFINS, que o DP-S3 passou a precisar (§22.2).
-- Molde: 0330 (rascunho → values → publica com checksum; idempotente por (code, version)).
--
-- ── POR QUE UM SET PRÓPRIO, SE O NÚMERO JÁ EXISTE NO CATÁLOGO ───────────────────────────────────────
-- `PRESUMIDO-LEI-9249` já traz pis 0,65% e cofins 3% — e reusá-lo seria a escolha óbvia. Está ERRADA,
-- por um motivo de AUDITORIA: o `fonte_legal` daquele set cita Lei 9.249 (presunção de IR), Lei 9.430,
-- LC 224/2025 e Lei 12.814. NENHUMA delas cria a alíquota cumulativa de PIS/COFINS. Um caso de Lucro
-- Real calculado com 3,65% apontaria, na trilha, para a lei da presunção do imposto de renda.
--
-- ⇒ O número passa a existir em DOIS sets, e isso é TRADE DECLARADO, não descuido: fonte única do
--   VALOR perde para fonte única do SIGNIFICADO. Quem audita um caso cumulativo tem de ver a lei que
--   cria aquela alíquota. Se um dia a cumulativa mudar, os dois sets ganham version nova — e o teste
--   que compara os dois avisa se só um for atualizado.
--
-- ── A BASE LEGAL, conferida (não citada de memória) ─────────────────────────────────────────────────
--   • PIS 0,65% .... Lei 9.715/1998, art. 8º, I
--   • COFINS 3% .... Lei 9.718/1998, art. 8º (elevou de 2% para 3%)
-- E o que torna essas alíquotas aplicáveis a quem está no Lucro Real: Lei 10.833/2003 art. 10 (rol das
-- receitas que permanecem cumulativas) + art. 15, V (o que disso vale para o PIS) e Lei 10.637/2002
-- art. 8º. A Receita é explícita: as alíquotas de 0,65% e 3% valem MESMO quando o prestador está, de
-- modo geral, no regime não-cumulativo.
--
-- ── VIGÊNCIA: ABERTA, e de propósito ────────────────────────────────────────────────────────────────
-- `valid_to` NULO aqui NÃO é o mesmo caso do 0330 (onde a ausência É o bloqueio, §17.4). Lá a ausência
-- de linha significa "o Senado não fixou". Aqui a alíquota cumulativa existe e não tem prazo em lei.
-- A extinção do PIS/COFINS em 2027 (LC 214/2025) é tratada no MOTOR, por `pisCofinsVigente(ano)`, que
-- zera o tributo nos anos da reforma — não por vigência deste set. Quando a extinção for consumada, o
-- fechamento correto é uma version nova com `valid_to`, não um UPDATE (set publicado é IMUTÁVEL).
--
-- IDEMPOTENTE por (code, version). ADDITIVE ONLY. Sem CREATE TYPE (convenção da casa: text + CHECK).


do $$
declare
  v_code  text := 'PISCOFINS-CUMULATIVO-LEI-9718';
  v_fonte text := 'Lei 9.715/1998 art. 8º, I (PIS 0,65%); Lei 9.718/1998 art. 8º (COFINS 3%); '
                  || 'aplicáveis a quem está no Lucro Real pelo art. 10 e art. 15, V da Lei 10.833/2003 '
                  || 'e pelo art. 8º da Lei 10.637/2002';
  v_sid   uuid;
  v_line  jsonb;
  v_ordem int;
  -- `aliquotaPct` = PERCENTUAL em string decimal com ponto, no mesmo formato do 0330 (0.65 = 0,65%).
  L_PIS    jsonb := $j${"aliquotaPct":"0.65","fonte":"Lei 9.715/1998, art. 8º, I"}$j$::jsonb;
  L_COFINS jsonb := $j${"aliquotaPct":"3.00","fonte":"Lei 9.718/1998, art. 8º (elevou de 2% para 3%)"}$j$::jsonb;
  v_linhas jsonb;
begin
  v_linhas := jsonb_build_array(jsonb_build_object('key','PIS','value',L_PIS),
                                jsonb_build_object('key','COFINS','value',L_COFINS));

  if not exists (
    select 1 from precificacao.parameter_sets where code = v_code and version = 1
  ) then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, valid_to, fonte_legal)
    values
      (v_code, 'PIS/COFINS no regime CUMULATIVO — 0,65% + 3,00%', 'precificacao', 1, 'rascunho',
       -- A COFINS a 3% vale desde 01/02/1999 (Lei 9.718, art. 8º c/c art. 17, I). Antes disso o módulo
       -- não calcula nada, então a data é o início real da regra, não uma conveniência.
       date '1999-02-01', null, v_fonte)
    returning id into v_sid;

    v_ordem := 0;
    for v_line in select * from jsonb_array_elements(v_linhas) loop
      insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json)
      values (v_sid, v_line->>'key', v_ordem, v_line->'value');
      v_ordem := v_ordem + 1;
    end loop;

    -- checksum do conteúdo (auditabilidade NFR-002; mesma convenção dos seeds 0323/0325/0327/0330)
    update precificacao.parameter_sets
       set status = 'publicado',
           checksum = md5((select string_agg(value_json::text, '' order by ordem)
                             from precificacao.parameter_values where parameter_set_id = v_sid)),
           published_at = now()
     where id = v_sid;
  end if;
end $$;


