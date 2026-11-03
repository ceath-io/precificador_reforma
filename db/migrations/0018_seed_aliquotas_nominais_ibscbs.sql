-- 0018_seed_aliquotas_nominais_ibscbs.sql
-- Portado do sistema de origem, com a transformação
-- mecânica: schema de origem → precificacao; RPCs public.* → precificacao.*;
-- sem RLS/grants/IAM do Supabase (o acesso é controlado pela aplicação: lib/auth); sem begin/commit (o runner
-- envolve cada arquivo numa transação). O texto original segue abaixo.

-- 0330_planejamento_tributario_seed_aliquotas_nominais_ibscbs.sql
-- Precificação por OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20) · fatia 5b — SEED das
-- ALÍQUOTAS NOMINAIS de IBS/CBS que a Calculadora oficial passou a EXIGIR no request (§17).
-- Molde: 0323/0325/0327 (rascunho → values → publica com checksum; idempotente por (code, version)).
--
-- ── POR QUE ESTE SET EXISTE (§17.0/§17.1) ────────────────────────────────────────────────────────────
-- Em 15-set-2026 a Calculadora oficial (ambiente piloto da Receita) passou a devolver HTTP 422
-- `aliquotas-nominais-nao-informadas` para TODO fato gerador a partir de 01/01/2027: os três campos
-- (cbs, ibsEstadual, ibsMunicipal) viraram OBRIGATÓRIOS, juntos, dentro de cada item de `itens[]`.
-- Não é bug nosso nem capricho dela: NÃO EXISTE alíquota de IBS/CBS fixada em lei para 2027. Quem fixa
-- é o Senado Federal, por resolução (ADCT art. 130; LC 214/2025 art. 18), e a resolução não saiu — o
-- prazo legal (LC 214/2025 art. 349 §1º/§5º, prorrogado 45 dias em 2026 pelo art. 353 §2º) vai até
-- 15/12/2026. A API parou de adivinhar: ela agora APLICA a alíquota que o chamador mandar e carimba a
-- própria resposta com `objetos[].calculoSimulado = true` de 2027 em diante.
-- ⇒ De 2027 em diante a alíquota deixou de ser "selo oficial" e virou PREMISSA DO ESCRITÓRIO. Premissa é DADO
--   (REQ-010): mora aqui, versionada por vigência e com fonte declarada, nunca no código. Trocar o
--   número é mudança de DADO — nova migration de seed, sem tocar em motor nem em deploy de app.
--
-- ── DELTA DE MOLDE (o que este seed faz que os irmãos não fazem) ─────────────────────────────────────
-- 0323 (comércio) / 0325 (indústria) / 0327 (serviço) guardam só a ESTRUTURA da regra e declaram de
-- ONDE vem a alíquota (`fonteAliquota`: 'input' | 'calculadora') — jamais um percentual: fonte única.
-- ESTE set guarda a ALÍQUOTA em si, porque a fonte única do outro lado (a Calculadora) deixou de
-- existir para 2027+. O formato é o do REQUEST: PERCENTUAL em string decimal com ponto, onde
-- "9.11" = 9,11% — e NÃO fração: mandar "0.0911" divide o tributo por 100 na chamada.
--
-- ── LEI × CENÁRIO (§17.3) — a `natureza` de cada linha diz qual é qual ───────────────────────────────
--   • IBS_ESTADUAL = 0.05 e IBS_MUNICIPAL = 0.05 → natureza "lei". Está na Constituição: o ADCT art. 127
--     (EC 132/2023) manda cobrar o IBS a 0,1%, repartido em 0,05% estadual + 0,05% municipal, e a
--     LC 214/2025 art. 344 mantém esse mesmo percentual em 2027 E 2028. Não é estimativa de ninguém —
--     é o número que a lei manda aplicar, e por isso as duas vigências trazem valores idênticos.
--   • CBS = 9.11 → natureza "cenario". É PREMISSA, não lei. Origem: Resolução CGIBS nº 14, de 29/07/2026
--     (DOU 31/07/2026), Quadro 2 — "nova alíquota total estimada" de 27,91% com IBS de 18,70%, logo CBS
--     implícita de aproximadamente 9,21%; menos os 0,1 p.p. que a LC 214/2025 art. 347 reduz da CBS em
--     2027-2028 = 9,11%. É o mais recente dos dois cenários oficiais e o que NÃO subestima o tributo do
--     cliente. Na tela e no papel isso tem de ler diferente de "lei" (§17.5).
--
-- ⚠ ARMADILHA REGISTRADA PARA NÃO VOLTAR (§17.3): circula que o IBS de 2027 seria 18,7%. NÃO É. A
--   própria Resolução CGIBS nº 14 usa 18,7% apenas como DIVISOR, para reconstruir a base tributável, e
--   aplica 0,10% quando calcula o IBS de 2027, citando a Constituição. Gravar 18,7 aqui inflaria o IBS
--   em 187 VEZES — e, como a Calculadora hoje só ecoa o que recebe, ninguém do outro lado avisaria.
--
-- ⚠ TROCAR O CENÁRIO DE CBS = NOVA VERSION, NUNCA UPDATE DO VALUE. Se o dono decidir adotar o cenário
--   da SERT (alíquota total de 26,50% → CBS de 8,70%) ou o número que o Senado fixar, a correção é
--   ADITIVA: novo seed com version 3+ e a vigência correspondente. Set publicado é IMUTÁVEL (RN-004;
--   os guards da 0254 abortam tanto o update do cabeçalho quanto a escrita em value de set publicado).
--
-- ── O BLOQUEIO DE 2029-2033 É A AUSÊNCIA (§17.4) ─────────────────────────────────────────────────────
-- Este seed grava 2027 e 2028 e MAIS NADA. Não existe linha para 2029+ e não existe versão com
-- `valid_to` nulo — DE PROPÓSITO, e isso é contrato, não esquecimento. Ano >= 2027 sem linha no
-- catálogo ⇒ a coluna NÃO chama a API e sai com motivo próprio, determinístico, em português:
-- "A alíquota de IBS/CBS deste ano ainda não foi fixada pelo Senado Federal (prazo legal: 15/12/2026).
--  Este ano não pode ser calculado até lá." Um set aberto (sem valid_to) vazaria para 2029-2033 e
-- devolveria número inventado com cara de oficial — exatamente o que a fatia 5b existe para impedir.
--
-- Fonte: ADCT art. 127 (EC 132/2023); LC 214/2025 arts. 14, 18, 344, 347 e 349; Resolução CGIBS nº 14/2026.
-- IDEMPOTENTE por (code, version). ADDITIVE ONLY. Sem CREATE TYPE (convenção da casa: text + CHECK).
-- Fluxo por versão: insere rascunho → values → publica com checksum (a guarda só deixa escrever value
-- em set rascunho). O checksum é md5 do conteúdo dos value_json: mexer na alíquota muda o checksum.


do $$
declare
  v_code  text := 'PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS';
  v_fonte text := 'ADCT art. 127 (EC 132/2023); LC 214/2025 arts. 14, 18, 344, 347 e 349; Resolução CGIBS nº 14/2026';
  v_ver   record;
  v_sid   uuid;
  v_line  jsonb;
  v_ordem int;
  -- As TRÊS linhas do `aliquotasNominais` do item, na ordem do payload (cbs, ibsEstadual, ibsMunicipal).
  -- `aliquotaPct` = PERCENTUAL em string decimal com ponto, no formato que a API recebe (9.11 = 9,11%).
  L_CBS     jsonb := $j${"aliquotaPct":"9.11","natureza":"cenario","fonte":"Resolução CGIBS nº 14, de 29/07/2026 (DOU 31/07/2026), Quadro 2 — total estimado 27,91% com IBS 18,70%, logo CBS ≈ 9,21%; menos 0,1 p.p. da LC 214/2025 art. 347"}$j$::jsonb;
  L_IBS_EST jsonb := $j${"aliquotaPct":"0.05","natureza":"lei","fonte":"ADCT art. 127 (EC 132/2023); LC 214/2025 art. 344"}$j$::jsonb;
  L_IBS_MUN jsonb := $j${"aliquotaPct":"0.05","natureza":"lei","fonte":"ADCT art. 127 (EC 132/2023); LC 214/2025 art. 344"}$j$::jsonb;
  v_linhas  jsonb;
begin
  v_linhas := jsonb_build_array(jsonb_build_object('key','CBS','value',L_CBS),
                                jsonb_build_object('key','IBS_ESTADUAL','value',L_IBS_EST),
                                jsonb_build_object('key','IBS_MUNICIPAL','value',L_IBS_MUN));

  for v_ver in
    select * from (values
      -- 2027 e 2028 — e SÓ (ADCT art. 127 e LC 214 arts. 344/347 cobrem os DOIS anos com os MESMOS
      -- números). Nada de 2029+ e nada de valid_to nulo: a ausência É o bloqueio do §17.4.
      (1, date '2027-01-01', date '2027-12-31',
          'Alíquotas nominais de IBS/CBS para o request da Calculadora oficial — vigência 2027'),
      (2, date '2028-01-01', date '2028-12-31',
          'Alíquotas nominais de IBS/CBS para o request da Calculadora oficial — vigência 2028')
    ) as t(version, valid_from, valid_to, titulo)
  loop
    if not exists (
      select 1 from precificacao.parameter_sets where code = v_code and version = v_ver.version
    ) then
      insert into precificacao.parameter_sets
        (code, titulo, categoria, version, status, valid_from, valid_to, fonte_legal)
      values
        (v_code, v_ver.titulo, 'precificacao', v_ver.version, 'rascunho',
         v_ver.valid_from, v_ver.valid_to, v_fonte)
      returning id into v_sid;

      v_ordem := 0;
      for v_line in select * from jsonb_array_elements(v_linhas) loop
        insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json)
        values (v_sid, v_line->>'key', v_ordem, v_line->'value');
        v_ordem := v_ordem + 1;
      end loop;

      -- checksum do conteúdo (auditabilidade NFR-002; convenção dos seeds 0266/0268/0270/0276/0287/0323/0325/0327)
      update precificacao.parameter_sets
         set status = 'publicado',
             checksum = md5((select string_agg(value_json::text, '' order by ordem)
                               from precificacao.parameter_values where parameter_set_id = v_sid)),
             published_at = now()
       where id = v_sid;
    end if;
  end loop;
end $$;


