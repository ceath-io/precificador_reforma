-- 0014_seed_presumido_v3_limite_elegibilidade.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0276_planejamento_tributario_seed_presumido_v3_limite_elegibilidade.sql
-- Módulo Planejamento Tributário · Elegibilidade fase 2.2 — SEED da VERSÃO 3 do parameter_set
-- PRESUMIDO-LEI-9249, acrescentando `limiteElegibilidadeAnual` em 'parametros': o teto ANUAL de receita
-- bruta para optar pelo Lucro Presumido (Lei 12.814/2013 art. 7º = R$78.000.000/ano; o início de atividade
-- proporcionaliza no motor). Presunção e alíquotas base IDÊNTICAS à v2 (0266); só acrescenta o campo.
-- O runtime (criarDepsPresumido) pega o set publicado de MAIOR versão → passa a usar a v3 automaticamente;
-- v1/v2 permanecem publicadas e imutáveis (reproduzem runs antigos, onde o motor cai no default do código).
-- ADDITIVE ONLY. IDEMPOTENTE (só cria a v3 se não existe). Fluxo: rascunho → values → publica (a guarda só
-- deixa escrever value em set rascunho). checksum = md5 do conteúdo canônico (self-consistente).


do $$
declare v_sid uuid;
begin
  select id into v_sid from precificacao.parameter_sets
   where code = 'PRESUMIDO-LEI-9249' and version = 3;

  if v_sid is null then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, fonte_legal)
    values
      ('PRESUMIDO-LEI-9249', 'Lucro Presumido — presunção/alíquotas federais + LC 224/25 + limite de elegibilidade',
       'lucro_presumido', 3, 'rascunho', date '2026-01-01',
       'Lei 9.249/1995 art. 15/20; Lei 9.430/1996; LC 224/2025 art. 4º; Lei 12.814/2013 art. 7º')
    returning id into v_sid;

    insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values
      (v_sid, 'parametros', 0, $j${"irpjAliquota": "0.15", "irpjAdicionalAliquota": "0.10", "irpjAdicionalLimiteMensal": "20000.00", "csllAliquota": "0.09", "pisAliquota": "0.0065", "cofinsAliquota": "0.03", "lc224MajoracaoFrac": "0.10", "lc224LimiteAnual": "5000000.00", "limiteElegibilidadeAnual": "78000000.00"}$j$::jsonb),
      (v_sid, 'presuncao', 1, $j${"revenda_combustivel": {"irpj": "0.016", "csll": "0.12"}, "comercio_industria": {"irpj": "0.08", "csll": "0.12"}, "transporte_carga": {"irpj": "0.08", "csll": "0.12"}, "transporte_passageiros": {"irpj": "0.16", "csll": "0.12"}, "servico_hospitalar": {"irpj": "0.08", "csll": "0.12"}, "servico_pequeno_porte": {"irpj": "0.16", "csll": "0.32"}, "servico_geral": {"irpj": "0.32", "csll": "0.32"}, "profissao_regulamentada": {"irpj": "0.32", "csll": "0.32"}}$j$::jsonb);

    update precificacao.parameter_sets
       set status = 'publicado',
           checksum = md5((select string_agg(value_json::text, '' order by ordem)
                             from precificacao.parameter_values where parameter_set_id = v_sid)),
           published_at = now()
     where id = v_sid;
  end if;
end $$;


