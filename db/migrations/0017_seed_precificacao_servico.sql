-- 0017_seed_precificacao_servico.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0327_planejamento_tributario_seed_precificacao_servico.sql
-- Precificação por OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20) · Sprint 3 fatia 3a SERVIÇO —
-- SEED das REGRAS TRIBUTÁRIAS de precificação de PRESTAÇÃO no catálogo (parameter_sets), versionadas por
-- VIGÊNCIA (REQ-010), UM parameter_set por regime do vendedor: Simples / Presumido / Real (spec §14.3, §14.5).
-- Molde: 0325 (indústria); conteúdo PRESUMIDO/REAL espelha a 0287 (que JÁ era serviço regular) + IS ≥2027.
-- A 0287 NÃO é tocada (set publicado é imutável; a família sem sufixo fica como legado da seção antiga).
-- Guarda só a ESTRUTURA da regra por período — quais tributos incidem, o `modo` (INCLUDED = no preço /
-- OUTSIDE = por fora), a `recuperabilidade` e a FONTE da alíquota. NÃO grava alíquota nenhuma (fonte única):
--   • ISS (Presumido/Real): INCLUDED / NAO_RECUPERAVEL / fonte 'input' — a alíquota municipal (2-5%) é
--     `iss_saida_rate` do caso (0326), como o ICMS do comércio; `fatorVigencia` 0,9/0,8/0,7/0,6 em
--     2029-2032 (ADCT arts. 128/129 — a régua de `fracaoIssVigente`, a MESMA do ICMS); extinto 2033.
--   • PISCOFINS (Presumido/Real): fonte 'input' (fonte única = parameter_set do regime, como na 0323/0325);
--     só na vigência 2026 — extinto a partir de 2027 (§5.3).
--   • SEM linha IPI em vigência nenhuma: serviço NÃO destaca IPI na saída (§14.3; delta vs 0325 — a
--     coluna ipi_saida_rate do caso fica 0 e nenhuma linha a lê). SEM linha ICMS também (prestador puro).
--   • IS (os 3 regimes, vigências ≥2027): OUTSIDE / NAO_RECUPERAVEL / fonte 'input' — o Seletivo alcança
--     serviços específicos (ex.: apostas/prognósticos) e incide independente do regime, INCLUSIVE Simples
--     (§14.3); a alíquota é `is_rate` do caso (0 = não sujeito; linha efetiva-0 é filtrada antes do
--     formarPreco). IS não gera crédito (nunca recuperável). Simetria com a 0325: custo zero.
--   • DAS (Simples): fonte 'input' em TODAS as vigências, como na 0323/0325 — a carga vem do motor
--     simples.ts (anexos III/IV/V / RBT12) na borda. SEM linha ISS separada no lado Simples (o ISS está
--     DENTRO do DAS; o por fora segrega `parcelaIss × (1 − fracaoIssVigente)` na camada de run, §14.3 —
--     fração ADCT gradual, sem mudar o seed).
--   • IBS e CBS (os 3 regimes): OUTSIDE / RECUPERAVEL / fonte 'calculadora' (Calculadora oficial, por ano)
--     de 2027 em diante; ausentes em 2026 (ano-teste COMPENSÁVEL, §5.3).
-- HOJE = estrutura do set vigente em 2026 (§8). Datas de vigência EXATAS da 0323/0325.
-- Fonte: LC 214/2025; EC 132/2023 (ADCT arts. 126/128/129); LC 123/2006; LC 116/2003 (ISS).
-- IDEMPOTENTE por (code, version). ADDITIVE ONLY. Set publicado é IMUTÁVEL — ajuste depois de aplicado =
-- NOVA version, nunca update do value.
-- Fluxo por versão: insere rascunho → values → publica com checksum (a guarda só deixa escrever value em set rascunho).


do $$
declare
  v_code    text;
  v_codes   text[] := array['PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES',
                            'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO',
                            'PRECIFICACAO-TRIBUTOS-SERVICO-REAL'];
  v_regime  text;
  v_simples boolean;
  v_ver     record;
  v_sid     uuid;
  v_line    jsonb;
  v_ordem   int;
  -- linhas reutilizáveis (JSON) — a alíquota é resolvida na borda; aqui só a estrutura
  L_ISS       jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_PISCOFINS jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_DAS       jsonb := '{"modo":"INCLUDED","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_IS        jsonb := '{"modo":"OUTSIDE","recuperabilidade":"NAO_RECUPERAVEL","fonteAliquota":"input"}';
  L_IBS       jsonb := '{"modo":"OUTSIDE","recuperabilidade":"RECUPERAVEL","fonteAliquota":"calculadora"}';
  L_CBS       jsonb := '{"modo":"OUTSIDE","recuperabilidade":"RECUPERAVEL","fonteAliquota":"calculadora"}';
  -- lado VELHO do Simples: só o DAS, em todas as vigências (a carga é do motor simples.ts; §5.2/§14.3)
  v_das       jsonb;
  -- IS por fora nas vigências ≥2027, nos TRÊS regimes (incide independente do regime; §14.3)
  v_is        jsonb;
  -- lado NOVO: IBS + CBS por fora (Calculadora), igual p/ os 3 regimes de 2027 em diante
  v_novo      jsonb;
begin
  v_das  := jsonb_build_array(jsonb_build_object('key','DAS','value',L_DAS));
  v_is   := jsonb_build_array(jsonb_build_object('key','IS','value',L_IS));
  v_novo := jsonb_build_array(jsonb_build_object('key','IBS','value',L_IBS),
                              jsonb_build_object('key','CBS','value',L_CBS));

  foreach v_code in array v_codes loop
    v_simples := v_code like '%SIMPLES';
    v_regime  := case when v_code like '%PRESUMIDO' then 'Lucro Presumido'
                      when v_code like '%REAL'      then 'Lucro Real'
                      else 'Simples Nacional' end;

    for v_ver in
      select * from (values
        -- 2026 ano-teste: ISS + PIS/COFINS cheios (regular; SEM IPI — serviço não destaca) | DAS (Simples);
        -- IBS/CBS compensável → ausente; IS ainda não existe.
        (1, date '2026-01-01', date '2026-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS),
                                       jsonb_build_object('key','PISCOFINS','value',L_PISCOFINS)) end),
        -- 2027-2028: PIS/COFINS extinto; ISS cheio | DAS; IS por fora (os 3 regimes) + IBS/CBS
        (2, date '2027-01-01', date '2028-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS)) end
           || v_is || v_novo),
        -- 2029-2032: ISS × fração (ADCT arts. 128/129) | DAS sem redução (o por fora reduz na camada de
        -- run, §14.3) + IS + IBS/CBS
        (3, date '2029-01-01', date '2029-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS || '{"fatorVigencia":"0.9"}'::jsonb)) end
           || v_is || v_novo),
        (4, date '2030-01-01', date '2030-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS || '{"fatorVigencia":"0.8"}'::jsonb)) end
           || v_is || v_novo),
        (5, date '2031-01-01', date '2031-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS || '{"fatorVigencia":"0.7"}'::jsonb)) end
           || v_is || v_novo),
        (6, date '2032-01-01', date '2032-12-31',
           case when v_simples then v_das
                else jsonb_build_array(jsonb_build_object('key','ISS','value',L_ISS || '{"fatorVigencia":"0.6"}'::jsonb)) end
           || v_is || v_novo),
        -- 2033+: ISS extinto (regular) | DAS segue (Simples); IS + IBS/CBS pleno
        (7, date '2033-01-01', null::date,
           case when v_simples then v_das else '[]'::jsonb end
           || v_is || v_novo)
      ) as t(version, valid_from, valid_to, lines)
    loop
      if not exists (
        select 1 from precificacao.parameter_sets where code = v_code and version = v_ver.version
      ) then
        insert into precificacao.parameter_sets
          (code, titulo, categoria, version, status, valid_from, valid_to, fonte_legal)
        values
          (v_code, v_regime || ' — serviço (prestação): regras tributárias de precificação (transição da Reforma)',
           'precificacao', v_ver.version, 'rascunho', v_ver.valid_from, v_ver.valid_to,
           'LC 214/2025; EC 132/2023 (ADCT arts. 126/128/129); LC 123/2006; LC 116/2003')
        returning id into v_sid;

        v_ordem := 0;
        for v_line in select * from jsonb_array_elements(v_ver.lines) loop
          insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json)
          values (v_sid, v_line->>'key', v_ordem, v_line->'value');
          v_ordem := v_ordem + 1;
        end loop;

        -- checksum do conteúdo (auditabilidade NFR-002; convenção dos seeds 0266/0268/0270/0276/0287/0323/0325)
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


