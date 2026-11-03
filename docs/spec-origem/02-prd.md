# PRD — Precificação e Custo Tributário

## 1. Contexto
A aplicação deve representar separadamente as perspectivas do vendedor e do comprador.

### Perspectiva do vendedor
O vendedor precisa saber:
- custo econômico;
- despesas/percentuais comerciais;
- margem desejada;
- preço econômico;
- tributos incidentes;
- total cobrado do comprador;
- valor efetivamente recebido, quando houver mecanismos financeiros de segregação.

### Perspectiva do comprador
O comprador precisa saber:
- total desembolsado;
- tributos recuperáveis;
- tributos não recuperáveis;
- custo líquido de aquisição;
- créditos potenciais, disponíveis e utilizados, quando o sistema possuir controle fiscal/financeiro.

## 2. Objetivo
Criar um motor de cálculo que não confunda:
`preço econômico` ≠ `tributo` ≠ `total da nota` ≠ `crédito` ≠ `custo líquido`.

## 3. Não objetivos
- [OUT-OF-SCOPE] Definir alíquota legal correta sem regra fiscal configurada.
- [OUT-OF-SCOPE] Inferir automaticamente crédito apenas pelo nome do regime.
- [OUT-OF-SCOPE] Usar percentuais deste documento como alíquotas de produção.

## 4. Requisitos funcionais

### REQ-001 — Suportar estratégia LEGACY
O sistema deve preservar a fórmula atual quando a regra vigente exigir tributos dentro da formação do preço.

Fórmula didática:
`preco_venda = custo / (1 - despesas_percentuais - margem - tributos_no_preco)`

Exemplo:
`80 / (1 - 0,05 - 0,02 - 0,08 - 0,20 - 0,10) = 145,45`

### REQ-002 — Suportar estratégia IVA_OUTSIDE
Quando a regra tributária determinar tributo “por fora”, o sistema deve calcular primeiro o preço econômico sem incluir IBS/CBS no divisor.

`preco_economico = custo / (1 - comissao - taxas_comerciais - despesas_fixadas_percentuais - margem)`

Exemplo:
`80 / (1 - 0,05 - 0,02 - 0,08 - 0,20) = 123,076923...`

Apresentação:
`R$ 123,08`

### REQ-003 — Calcular tributo por fora
`tributo = base_tributavel * aliquota`

Exemplo didático:
`123,076923... × 10% = 12,307692...`

Apresentação:
`R$ 12,31`

### REQ-004 — Calcular total financeiro
`total_operacao = preco_economico + tributos_por_fora + despesas_adicionais - descontos`

No exemplo:
`123,08 + 12,31 = 135,38`

Observação:
O cálculo interno deve manter precisão suficiente e aplicar arredondamento conforme política fiscal/monetária definida.

### REQ-005 — Calcular custo líquido do comprador
A regra geral conceitual deve ser:

`custo_liquido = desembolso_economicamente_atribuivel - creditos_tributarios_recuperaveis`

Forma mais detalhada:
`custo_aquisicao = preco_economico + despesas_acessorias_liquidas + tributos_nao_recuperaveis`

O sistema NÃO deve simplesmente subtrair “o percentual de imposto do vendedor”.

### REQ-006 — Elegibilidade de crédito
O crédito deve ser determinado por regra explícita considerando, no mínimo:
- tributo;
- item/operação;
- regime/enquadramento do vendedor;
- regime/enquadramento do comprador;
- finalidade da aquisição;
- data/vigência;
- tratamento tributário do item;
- condições de apropriação;
- eventuais eventos financeiros/fiscais exigidos pela regra.

### REQ-007 — Estados de crédito
Quando o sistema controlar apropriação, representar ao menos:
- `NOT_ELIGIBLE`;
- `ESTIMATED`;
- `ELIGIBLE_PENDING_CONDITION`;
- `AVAILABLE`;
- `USED`;
- `REVERSED`.

[ASSUMPTION] Se o sistema atual não controla créditos, começar apenas por `recoverableAmount` calculado e deixar estados para etapa posterior.

### REQ-008 — Regime do comprador não altera preço econômico
Mudança do regime do comprador pode alterar:
- crédito;
- custo líquido;
- efeito financeiro.

Não deve alterar o preço econômico calculado pelo vendedor para a mesma operação comercial, salvo regra comercial explícita.

### REQ-009 — Suportar transição tributária
O motor deve poder calcular simultaneamente componentes de famílias diferentes:
- tributos legados;
- IBS;
- CBS;
- outros tributos/regras específicos.

Não assumir que existe apenas um percentual agregado.

### REQ-010 — Regras tributárias versionadas
Toda regra deve possuir vigência:
- `validFrom`;
- `validTo` opcional;
- versão/identificador;
- fonte/descrição.

Nenhuma alíquota de produção deve ser hard-coded no componente de precificação.

### REQ-011 — Memória de cálculo
Cada cálculo deve poder retornar uma decomposição legível:

```text
Custo-base
+/- ajustes
= custo econômico
→ preço econômico
+ tributos por fora
= total da operação
- créditos recuperáveis do comprador
= custo líquido do comprador
```

### REQ-012 — Separar impacto econômico e fluxo financeiro
Representar separadamente:
- `invoiceTotal` / total da operação;
- `sellerEconomicRevenue`;
- `taxAmount`;
- `buyerRecoverableCredit`;
- `buyerNetAcquisitionCost`;
- `sellerCashReceipt` quando aplicável;
- `taxCashSegregated` quando aplicável.

O sistema não deve pressupor que todo tributo transita integralmente pelo caixa do vendedor.

## 5. Regras de negócio críticas

### BR-001
Tributo recuperável não compõe custo do comprador.

### BR-002
Tributo não recuperável compõe custo.

### BR-003
Crédito do comprador não é igual ao “imposto estimado no markup” do vendedor.

### BR-004
O mesmo total de nota pode produzir custos líquidos diferentes para compradores diferentes.

### BR-005
No modo IVA por fora, IBS/CBS não deve ser incluído novamente no divisor de markup.

### BR-006
Regra fiscal vigente na data da operação deve controlar cálculo e elegibilidade.

### BR-007
As taxas didáticas deste documento são exemplos de teste, não regras legais de produção.

## 6. Cenários de referência

### Cenário A — Legado
Entradas:
- custo 80;
- comissão 5%;
- cartão 2%;
- despesas fixas 8%;
- margem 20%;
- tributos no preço 10%.

Saída:
- preço final: 145,45.

### Cenário B — IVA por fora
Entradas:
- custo 80;
- comissão 5%;
- cartão 2%;
- despesas fixas 8%;
- margem 20%;
- IVA didático 10%.

Saídas:
- preço econômico: 123,08;
- tributo: 12,31;
- total: 135,38.

### Cenário C — Comprador com crédito integral
Entrada:
- total: 135,38;
- tributo elegível: 12,31.

Saída:
- crédito: 12,31;
- custo líquido: 123,08.

### Cenário D — Comprador sem crédito
Entrada:
- total: 135,38;
- crédito: 0.

Saída:
- custo líquido: 135,38.

### Cenário E — Valor agregado na cadeia
Compra anterior:
- base 80;
- tributo 8.

Venda:
- base 123,08;
- tributo 12,31.

Resultado:
- débito líquido: 4,31;
- valor agregado: 43,08;
- 10% do valor agregado: 4,31.

## 7. Requisitos não funcionais

### NFR-001 — Precisão
Usar tipo decimal exato. Não usar `float`/IEEE-754 diretamente para moeda.

### NFR-002 — Auditabilidade
Toda saída deve informar regra, versão, vigência, bases e componentes utilizados.

### NFR-003 — Configurabilidade
Novas regras/alíquotas devem ser adicionadas sem reescrever a fórmula central.

### NFR-004 — Regressão
Cenários legados existentes devem manter resultado.

### NFR-005 — Testabilidade
Motor deve ser testável isoladamente, sem UI e sem banco quando possível.

## 8. Métrica de sucesso
- 100% dos cenários deste documento reproduzidos nos testes automatizados.
- Nenhum cálculo legado alterado sem regra de migração explícita.
- Memória de cálculo explica diferenças entre total da nota e custo líquido.
