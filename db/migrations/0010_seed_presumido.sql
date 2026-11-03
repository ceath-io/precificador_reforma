-- 0010_seed_presumido.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0264_planejamento_tributario_seed_presumido.sql
-- Módulo Planejamento Tributário · Presumido S1b — SEED do pacote normativo do LUCRO PRESUMIDO (bloco
-- federal) no catálogo (parameter_set). Fonte: Lei 9.249/1995 (art. 15/20) + Lei 9.430/1996. Duas linhas
-- de parameter_values: 'parametros' (alíquotas fixas) e 'presuncao' (mapa categoria→{irpj,csll}). value_json
-- espelha os tipos do motor (regimes/presumido.ts) → o loader (montarTabelaPresumido) remonta direto.
-- A presunção é DEFAULT; o usuário pode sobrepor por cálculo (particularidade). Dado de REFERÊNCIA
-- (lei federal), revisado via PR — inserido publicado. IDEMPOTENTE (só semeia se não existe). ADDITIVE ONLY.
-- Fluxo: insere rascunho → values → publica (a guarda só deixa escrever value em set rascunho).


do $$
declare v_sid uuid;
begin
  select id into v_sid from precificacao.parameter_sets
   where code = 'PRESUMIDO-LEI-9249' and version = 1;

  if v_sid is null then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, fonte_legal)
    values
      ('PRESUMIDO-LEI-9249', 'Lucro Presumido — presunção e alíquotas federais (Lei 9.249/95)',
       'lucro_presumido', 1, 'rascunho', date '1996-01-01', 'Lei 9.249/1995 art. 15/20; Lei 9.430/1996')
    returning id into v_sid;

    insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values
      (v_sid, 'parametros', 0, $j${"irpjAliquota": "0.15", "irpjAdicionalAliquota": "0.10", "irpjAdicionalLimiteMensal": "20000.00", "csllAliquota": "0.09", "pisAliquota": "0.0065", "cofinsAliquota": "0.03"}$j$::jsonb),
      (v_sid, 'presuncao', 1, $j${"revenda_combustivel": {"irpj": "0.016", "csll": "0.12"}, "comercio_industria": {"irpj": "0.08", "csll": "0.12"}, "transporte_carga": {"irpj": "0.08", "csll": "0.12"}, "transporte_passageiros": {"irpj": "0.16", "csll": "0.12"}, "servico_hospitalar": {"irpj": "0.08", "csll": "0.12"}, "servico_pequeno_porte": {"irpj": "0.16", "csll": "0.32"}, "servico_geral": {"irpj": "0.32", "csll": "0.32"}, "profissao_regulamentada": {"irpj": "0.32", "csll": "0.32"}}$j$::jsonb);

    update precificacao.parameter_sets
       set status = 'publicado', checksum = '7b19ea064fd78831c4cf32a9e8e1e521', published_at = now()
     where id = v_sid;
  end if;
end $$;


