# Acceptance Criteria

## AC-001 — Cálculo legado
Dado custo `80`, comissão `5%`, cartão `2%`, despesas fixas `8%`, margem `20%` e tributos no preço `10%`,
quando a estratégia for `LEGACY`,
então o preço deve ser `145,45` após arredondamento monetário.

## AC-002 — Preço econômico IVA
Dadas as mesmas despesas e margem, mas sem incluir o IVA no divisor,
quando a estratégia for `IVA_OUTSIDE`,
então o preço econômico deve ser `123,08`.

## AC-003 — Tributo por fora
Dado preço econômico calculado com precisão interna de `123,076923...` e alíquota didática de `10%`,
então o tributo deve apresentar `12,31`.

## AC-004 — Total da operação
O total deve apresentar `135,38`.

## AC-005 — Comprador com crédito integral
Dado total `135,38` e crédito recuperável `12,31`,
o custo líquido deve ser `123,08`.

## AC-006 — Comprador sem crédito
Dado total `135,38` e crédito recuperável `0`,
o custo líquido deve ser `135,38`.

## AC-007 — Não duplicar tributo
No modo `IVA_OUTSIDE`, o percentual de IBS/CBS não pode participar do divisor de margem e ser somado novamente por fora.

## AC-008 — Regime do comprador
Alterar apenas o regime/eligibilidade do comprador não pode mudar o preço econômico do vendedor para o mesmo cenário.

## AC-009 — Crédito limitado
O crédito apropriável nunca pode exceder o montante elegível calculado pela regra tributária da aquisição.

## AC-010 — Vigência
Para a mesma operação com datas em períodos de regras diferentes, o motor deve selecionar a versão tributária correta.

## AC-011 — Transição
O cálculo deve aceitar mais de um componente tributário simultaneamente, cada um com:
- base;
- alíquota;
- modo de cálculo;
- valor;
- recuperabilidade.

## AC-012 — Memória de cálculo
A resposta do motor deve permitir explicar:
1. como chegou ao preço econômico;
2. quais tributos foram somados;
3. quais créditos foram considerados;
4. como chegou ao custo líquido.

## AC-013 — Decimal
Testes devem provar que moeda e percentuais não dependem de `float` binário.

## AC-014 — Regressão
Antes da ativação da nova estratégia, os casos existentes devem produzir os mesmos resultados que a implementação anterior.

## TEST-001 — Legado
Expected: `145.45`.

## TEST-002 — IVA por fora
Expected:
```json
{
  "economicPrice": "123.08",
  "taxAmount": "12.31",
  "invoiceTotal": "135.38"
}
```

## TEST-003 — Comprador regime regular com crédito integral
Expected:
```json
{
  "invoiceTotal": "135.38",
  "recoverableTax": "12.31",
  "netAcquisitionCost": "123.08"
}
```

## TEST-004 — Comprador sem crédito
Expected:
```json
{
  "invoiceTotal": "135.38",
  "recoverableTax": "0.00",
  "netAcquisitionCost": "135.38"
}
```

## TEST-005 — Cadeia
Expected:
```json
{
  "inputCredit": "8.00",
  "outputTax": "12.31",
  "netTaxAfterCredit": "4.31",
  "valueAdded": "43.08"
}
```

## Casos de borda
- Percentuais cuja soma torna divisor <= 0 devem gerar erro de domínio.
- Alíquota negativa deve ser rejeitada salvo regra específica documentada.
- Crédito maior que tributo elegível deve ser rejeitado/capado conforme política de domínio.
- Vigência inexistente deve gerar erro explícito; não usar regra “mais próxima” silenciosamente.
- Operação com dados fiscais incompletos deve retornar status `PENDING_TAX_CLASSIFICATION` em vez de inventar crédito.

## Definition of Done
- [ ] Todos os ACs atendidos.
- [ ] Testes unitários do motor passam.
- [ ] Regressão do cálculo atual passa.
- [ ] Typecheck/lint/build passam, se existirem.
- [ ] Nenhuma alíquota legal de produção foi hard-coded no domínio.
- [ ] Memória de cálculo disponível.
- [ ] Documentação atualizada com os arquivos reais alterados.
