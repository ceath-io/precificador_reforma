# Review Checklist

## Produto
- [ ] Preço econômico está separado do tributo.
- [ ] Total da operação está separado do custo líquido.
- [ ] Perspectivas vendedor/comprador estão explícitas.

## Regras
- [ ] Modo legado preservado.
- [ ] IVA por fora não entra no divisor.
- [ ] Crédito não é inferido pelo percentual de imposto do vendedor.
- [ ] Regra usa data/vigência.
- [ ] Transição aceita múltiplos componentes.

## Dados
- [ ] Nenhuma alíquota de produção está hard-coded.
- [ ] Valores monetários usam Decimal.
- [ ] Histórico informa versão da regra.
- [ ] Migration, se houver, é não destrutiva ou tem aprovação.

## Testes
- [ ] 145,45 no legado.
- [ ] 123,08 de preço econômico.
- [ ] 12,31 de tributo.
- [ ] 135,38 de total.
- [ ] 123,08 de custo com crédito integral.
- [ ] 135,38 de custo sem crédito.
- [ ] 4,31 de débito líquido no exemplo da cadeia.
- [ ] Regressão existente passa.

## UI
- [ ] Usuário entende desembolso x custo.
- [ ] Crédito estimado/condicional não aparece como definitivo.
- [ ] Memória de cálculo acessível.

## Segurança/operacional
- [ ] Nenhum secret novo.
- [ ] Nenhuma operação destrutiva sem aprovação.
- [ ] Nenhum dado fiscal é inventado quando o contexto está incompleto.

## Executabilidade
- [ ] Claude sabe quais arquivos foram localizados.
- [ ] Claude documentou comandos executados.
- [ ] Claude reportou testes.
- [ ] Claude listou riscos restantes.
