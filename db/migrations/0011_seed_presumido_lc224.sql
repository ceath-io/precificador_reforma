-- 0011_seed_presumido_lc224.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0266_planejamento_tributario_seed_presumido_lc224.sql
-- Módulo Planejamento Tributário · Presumido S2b — SEED da VERSÃO 2 do parameter_set PRESUMIDO-LEI-9249,
-- acrescentando os parâmetros da majoração LC 224/2025 (art. 4º §4º VII): +10% na presunção (IRPJ/CSLL)
-- sobre a receita bruta que excede R$ 5.000.000/ano (proporcional por período = meses/12). Presunção e
-- alíquotas base IDÊNTICAS à v1 (0264); só acrescenta lc224MajoracaoFrac + lc224LimiteAnual em 'parametros'.
-- O runtime (criarDepsPresumido) pega o set publicado de MAIOR versão → passa a usar a v2 automaticamente;
-- a v1 permanece publicada e imutável (reproduz runs antigos). Motor lê os params só quando o toggle lc224
-- da análise está ligado (S2c). ADDITIVE ONLY. IDEMPOTENTE (só cria a v2 se não existe).
-- Fluxo: insere rascunho → values → publica (a guarda só deixa escrever value em set rascunho). checksum =
-- md5 do conteúdo canônico (self-consistente, computado das próprias linhas inseridas).


do $$
declare v_sid uuid;
begin
  select id into v_sid from precificacao.parameter_sets
   where code = 'PRESUMIDO-LEI-9249' and version = 2;

  if v_sid is null then
    insert into precificacao.parameter_sets
      (code, titulo, categoria, version, status, valid_from, fonte_legal)
    values
      ('PRESUMIDO-LEI-9249', 'Lucro Presumido — presunção/alíquotas federais + majoração LC 224/25',
       'lucro_presumido', 2, 'rascunho', date '2026-01-01',
       'Lei 9.249/1995 art. 15/20; Lei 9.430/1996; LC 224/2025 art. 4º')
    returning id into v_sid;

    insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values
      (v_sid, 'parametros', 0, $j${"irpjAliquota": "0.15", "irpjAdicionalAliquota": "0.10", "irpjAdicionalLimiteMensal": "20000.00", "csllAliquota": "0.09", "pisAliquota": "0.0065", "cofinsAliquota": "0.03", "lc224MajoracaoFrac": "0.10", "lc224LimiteAnual": "5000000.00"}$j$::jsonb),
      (v_sid, 'presuncao', 1, $j${"revenda_combustivel": {"irpj": "0.016", "csll": "0.12"}, "comercio_industria": {"irpj": "0.08", "csll": "0.12"}, "transporte_carga": {"irpj": "0.08", "csll": "0.12"}, "transporte_passageiros": {"irpj": "0.16", "csll": "0.12"}, "servico_hospitalar": {"irpj": "0.08", "csll": "0.12"}, "servico_pequeno_porte": {"irpj": "0.16", "csll": "0.32"}, "servico_geral": {"irpj": "0.32", "csll": "0.32"}, "profissao_regulamentada": {"irpj": "0.32", "csll": "0.32"}}$j$::jsonb);

    update precificacao.parameter_sets
       set status = 'publicado',
           checksum = md5((select string_agg(value_json::text, '' order by ordem)
                             from precificacao.parameter_values where parameter_set_id = v_sid)),
           published_at = now()
     where id = v_sid;
  end if;
end $$;


