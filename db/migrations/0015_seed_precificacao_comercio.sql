-- 0015_seed_precificacao_comercio.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0323_planejamento_tributario_seed_precificacao_comercio.sql
-- Precificação por OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20) · fatia 1a COMÉRCIO — SEED das
-- REGRAS TRIBUTÁRIAS de precificação de REVENDA no catálogo (parameter_sets), versionadas por VIGÊNCIA (REQ-010),
-- UM parameter_set por regime do vendedor: Simples / Presumido / Real (spec §5.1, §8). Molde: 0287 (serviço).
-- Guarda só a ESTRUTURA da regra por período — quais tributos incidem, o `modo` (INCLUDED = no preço /
-- OUTSIDE = por fora), a `recuperabilidade` e a FONTE da alíquota. NÃO grava alíquota nenhuma (fonte única):
--   • ICMS (Presumido/Real): fonte 'input' — alíquota da saída por UF/cliente, sugerida pelo motor de ICMS (§5.1);
--     `fatorVigencia` 0,9/0,8/0,7/0,6 em 2029-2032 (ADCT 128 — a MESMA régua de `fracaoIssVigente`); extinto 2033.
--   • PISCOFINS (Presumido/Real): fonte 'input' — a FONTE ÚNICA é o parameter_set do regime (PRESUMIDO-LEI-9249 /
--     REAL-LEI-9430: pis + cofins), somado e injetado na borda (§8 "PIS/COFINS hoje = fonte única"; v1 §12: duas
--     fontes de verdade = parar). Só na vigência 2026 — extinto a partir de 2027 (§5.3).
--   • DAS (Simples): fonte 'input' — alíquota efetiva do DAS vem do motor simples.ts (anexo I / RBT12) na borda,
--     em TODAS as vigências. Por dentro × por fora é atributo do CASO (LC 214 art. 41), resolvido na camada de
--     run: por dentro = carga do DAS preservada e IBS/CBS filtrados; por fora = DAS − parcela ICMS/PIS/COFINS via
--     `fracaoIcmsVigente` — nunca em cima de `fatorVigencia` (§5.2/§8). Sem linhas ICMS/PISCOFINS separadas.
--   • IBS e CBS (os 3 regimes): OUTSIDE / RECUPERAVEL / fonte 'calculadora' (Calculadora oficial, por ano) de
--     2027 em diante; ausentes em 2026 (ano-teste COMPENSÁVEL, §5.3). Sem linha IPI (comércio não destaca IPI na
--     saída, §4.3).
-- HOJE = estrutura do set vigente em 2026 (§8): o catálogo é a autoridade da estrutura, não da alíquota.
-- Fonte: LC 214/2025; EC 132/2023 (ADCT arts. 128/129); LC 123/2006. IDEMPOTENTE por (code, version).
-- ADDITIVE ONLY. Set publicado é IMUTÁVEL — ajuste depois de aplicado = NOVA version, nunca update do value.
-- Fluxo por versão: insere rascunho → values → publica com checksum (a guarda só deixa escrever value em set rascunho).


do $$
declare
  v_code    text;
  v_codes   text[] := array['PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES',
                            'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO',
                            'PRECIFICACAO-TRIBUTOS-COMERCIO-REAL'];
  v_regime  text;
  v_simples boolean;
  v_ver     record;
  v_sid     uuid;
  v_line    jsonb;
  v_ordem   int;
  -- linhas reutilizáveis (JSON) — a alíquota é resolvida na borda; aqui só a estrutura
  L_ICMS      jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_PISCOFINS jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_DAS       jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_IBS       jsonb := '{"modo":"OUTSIDE","recuperabilidade":"RECUPERAVEL","fonteAliquota":"calculadora"}';
  L_CBS       jsonb := '{"modo":"OUTSIDE","recuperabilidade":"RECUPERAVEL","fonteAliquota":"calculadora"}';
  -- lado VELHO do Simples: só o DAS, em todas as vigências (a carga é do motor simples.ts; §5.2)
  v_das       jsonb;
  -- lado NOVO: IBS + CBS por fora (Calculadora), igual p/ os 3 regimes de 2027 em diante
  v_novo      jsonb;
begin
  v_das  := jsonb_build_array(jsonb_build_object('key','DAS','value',L_DAS));
  v_novo := jsonb_build_array(jsonb_build_object('key','IBS','value',L_IBS),
                              jsonb_build_object('key','CBS','value',L_CBS));

  foreach v_code in array v_codes loop
    v_simples := v_code like '%SIMPLES';
    v_regime  := case when v_code like '%PRESUMIDO' then 'Lucro Presumido'
                      when v_code like '%REAL'      then 'Lucro Real'
                      else 'Simples Nacional' end;

    for v_ver in
      select * from (values
        -- 2026 ano-teste: ICMS + PIS/COFINS cheios (regular) | DAS (Simples); IBS/CBS compensável → ausente
        (1, date '2026-01-01', date '2026-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS),
                                       jsonb_build_object('key','PISCOFINS','value',L_PISCOFINS)) end),
        -- 2027-2028: PIS/COFINS extinto; ICMS cheio | DAS; IBS/CBS por fora (rampa vem da Calculadora)
        (2, date '2027-01-01', date '2028-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS)) end
           || v_novo),
        -- 2029-2032: ICMS × fração (ADCT 128) | DAS sem redução (o por fora reduz na camada de run, §8) + IBS/CBS
        (3, date '2029-01-01', date '2029-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS || '{"fatorVigencia":"0.9"}'::jsonb)) end
           || v_novo),
        (4, date '2030-01-01', date '2030-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS || '{"fatorVigencia":"0.8"}'::jsonb)) end
           || v_novo),
        (5, date '2031-01-01', date '2031-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS || '{"fatorVigencia":"0.7"}'::jsonb)) end
           || v_novo),
        (6, date '2032-01-01', date '2032-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ICMS','value',L_ICMS || '{"fatorVigencia":"0.6"}'::jsonb)) end
           || v_novo),
        -- 2033+: ICMS extinto (regular) | DAS segue (Simples); IBS/CBS pleno
        (7, date '2033-01-01', null::date,
           case when v_simples then v_das else '[]'::jsonb end
           || v_novo)
      ) as t(version, valid_from, valid_to, lines)
    loop
      if not exists (
        select 1 from precificacao.parameter_sets where code = v_code and version = v_ver.version
      ) then
        insert into precificacao.parameter_sets
          (code, titulo, categoria, version, status, valid_from, valid_to, fonte_legal)
        values
          (v_code, v_regime || ' — comércio (revenda): regras tributárias de precificação (transição da Reforma)',
           'precificacao', v_ver.version, 'rascunho', v_ver.valid_from, v_ver.valid_to,
           'LC 214/2025; EC 132/2023 (ADCT arts. 128/129); LC 123/2006')
        returning id into v_sid;

        v_ordem := 0;
        for v_line in select * from jsonb_array_elements(v_ver.lines) loop
          insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json)
          values (v_sid, v_line->>'key', v_ordem, v_line->'value');
          v_ordem := v_ordem + 1;
        end loop;

        -- checksum do conteúdo (auditabilidade NFR-002; convenção dos seeds 0266/0268/0270/0276/0287)
        update precificacao.parameter_sets
           set status = 'publicado',
               checksum = md5((select string_agg(value_json::text, '' order by ordem)
                                 from precificacao.parameter_values where parameter_set_id = v_sid)),
               published_at = now()
         where id = v_sid;
      end if;
    end loop;
  end loop;
end $$;


