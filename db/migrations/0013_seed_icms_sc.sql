-- 0013_seed_icms_sc.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0270_planejamento_tributario_seed_icms_sc.sql
-- Módulo Planejamento Tributário · ICMS S0 — SEED do catálogo de alíquotas de ICMS de Santa Catarina
-- (parameter_set ICMS-ALIQUOTAS-SC). Escopo (decisão do Mauro, 25-ago): SC + interestaduais; ST/DIFAL fase 2.
-- Fonte: RICMS/SC Dec.2.870/2001 art.26 + Res.Senado 22/89 e 13/2012 + Lei 19.397/2025 (cesta isenta).
-- STARTER: as listas por NCM (supérfluos/cesta) são confirmadas/expandidas pelo Mauro; mudam por pacote
-- tributário anual. UMA linha de parameter_values ('tabela'). value_json espelha os tipos do motor
-- (regimes/icms.ts) → o loader (montarTabelaIcms) remonta direto. ADDITIVE ONLY. IDEMPOTENTE.
-- Fluxo: insere rascunho → values → publica. checksum = md5 do conteúdo canônico.


do $$
declare v_sid uuid;
begin
  select id into v_sid from precificacao.parameter_sets
   where code = 'ICMS-ALIQUOTAS-SC' and version = 1;

  if v_sid is null then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, fonte_legal)
    values
      ('ICMS-ALIQUOTAS-SC', 'ICMS — alíquotas de Santa Catarina (RICMS/SC art.26 + interestaduais)',
       'icms', 1, 'rascunho', date '2026-01-01',
       'RICMS/SC Dec.2.870/2001 art.26/Anexo 1; Res.Senado 22/1989 e 13/2012; Lei SC 19.397/2025')
    returning id into v_sid;

    insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values
      (v_sid, 'tabela', 0, $j${"fonte": "RICMS/SC Dec.2.870/2001 art.26 (17% geral, 25% supérfluos Anexo 1 Seção I) + Res.Senado 22/89 e 13/2012 (interestaduais); cesta ISENTA = Lei 19.397/2025 (NCMs literais, só VAREJO a consumidor final, até 31/12/2026); cesta REDUZIDA (7%) = Anexo 2 art.11-A, concedida por DESCRIÇÃO — NCMs são mapeamento [CONFIRMAR]. STARTER: muda por pacote tributário anual; Mauro confirma antes de selar.", "internas": {"geral": "0.17", "entreContribuintes": "0.12", "superfluos": "0.25", "energiaComunicacao": "0.17"}, "interestaduais": {"com12": "0.12", "demais": "0.07", "importado": "0.04", "ufs12": ["RS", "PR", "SP", "RJ", "MG"]}, "fcp": "0.00", "basePorDentro": true, "reducaoCestaBasicaCargaEfetiva": "0.07", "classificacaoNcm": {"superfluos": ["2203", "2204", "2205", "2206", "2208", "2402", "2403", "3303", "3304", "3305", "3307", "8801", "43", "93"], "cestaReduzida": ["0203", "0206", "0207", "0401", "0713", "0903", "1006", "1101", "110220", "110620", "11029000", "1902", "1905", "04090000", "19012010", "19012020", "19012090"], "cestaIsenta": ["10062010", "10062020", "10063011", "10063021", "07133319", "07133399", "11010010", "11022000", "11029000", "11062000"]}}$j$::jsonb);

    update precificacao.parameter_sets
       set status = 'publicado',
           checksum = md5((select string_agg(value_json::text, '' order by ordem)
                             from precificacao.parameter_values where parameter_set_id = v_sid)),
           published_at = now()
     where id = v_sid;
  end if;
end $$;


