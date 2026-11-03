-- 0012_seed_real.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0268_planejamento_tributario_seed_real.sql
-- Módulo Planejamento Tributário · Lucro Real — SEED do pacote normativo do LUCRO REAL no catálogo
-- (parameter_set REAL-LEI-9430). Fonte: Lei 9.430/1996 + 9.249/1995 + 7.689/1988 (IRPJ/CSLL); Lei
-- 10.637/2002 e 10.833/2003 (PIS/COFINS NÃO-CUMULATIVO); Lei 9.065/1995 (trava dos 30% na compensação de
-- prejuízo). UMA linha de parameter_values: 'parametros' (alíquotas fixas + trava). value_json espelha os
-- tipos do motor (regimes/real.ts) → o loader (montarTabelaReal) remonta direto. As adições/exclusões do
-- LALUR ficam FORA do motor (contrato). Dado de REFERÊNCIA (lei federal), revisado via PR — inserido
-- publicado. IDEMPOTENTE (só semeia se não existe). ADDITIVE ONLY. checksum = md5 do conteúdo canônico.
-- Fluxo: insere rascunho → values → publica (a guarda só deixa escrever value em set rascunho).


do $$
declare v_sid uuid;
begin
  select id into v_sid from precificacao.parameter_sets
   where code = 'REAL-LEI-9430' and version = 1;

  if v_sid is null then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, fonte_legal)
    values
      ('REAL-LEI-9430', 'Lucro Real — alíquotas federais + trava dos 30% (Lei 9.430/96, 9.065/95)',
       'lucro_real', 1, 'rascunho', date '1996-01-01',
       'Lei 9.430/1996; Lei 9.249/1995; Lei 7.689/1988; Lei 10.637/2002; Lei 10.833/2003; Lei 9.065/1995')
    returning id into v_sid;

    insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values
      (v_sid, 'parametros', 0, $j${"irpjAliquota": "0.15", "irpjAdicionalAliquota": "0.10", "irpjAdicionalLimiteMensal": "20000.00", "csllAliquota": "0.09", "pisAliquota": "0.0165", "cofinsAliquota": "0.076", "limiteCompensacaoPrejuizo": "0.30"}$j$::jsonb);

    update precificacao.parameter_sets
       set status = 'publicado',
           checksum = md5((select string_agg(value_json::text, '' order by ordem)
                             from precificacao.parameter_values where parameter_set_id = v_sid)),
           published_at = now()
     where id = v_sid;
  end if;
end $$;


