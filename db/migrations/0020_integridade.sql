-- 0020_integridade.sql
-- No sistema de origem empresa_id e os "quem" (created_by, calculated_by, override_by) eram FK LÓGICAS: as
-- tabelas de destino moravam em outros schemas (public.empresas, iam.profiles). Aqui tudo está no mesmo
-- schema, então viram FKs físicas — o banco passa a recusar caso de empresa inexistente.
-- ON DELETE RESTRICT (padrão): empresa e usuário não se apagam, se inativam.

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'precificacao_casos_empresa_fk') then
    alter table precificacao.precificacao_casos
      add constraint precificacao_casos_empresa_fk foreign key (empresa_id) references precificacao.empresas(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'precificacao_casos_created_by_fk') then
    alter table precificacao.precificacao_casos
      add constraint precificacao_casos_created_by_fk foreign key (created_by) references precificacao.usuarios(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'precificacao_componentes_override_by_fk') then
    alter table precificacao.precificacao_componentes
      add constraint precificacao_componentes_override_by_fk foreign key (override_by) references precificacao.usuarios(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'precificacao_resultados_calculated_by_fk') then
    alter table precificacao.precificacao_resultados
      add constraint precificacao_resultados_calculated_by_fk foreign key (calculated_by) references precificacao.usuarios(id);
  end if;
end $$;

create index if not exists precificacao_casos_updated_idx on precificacao.precificacao_casos (updated_at desc);
