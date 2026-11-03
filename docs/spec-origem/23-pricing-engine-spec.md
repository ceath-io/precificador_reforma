# Pricing Engine Spec

## 1. Objetivo

Calcular o preço necessário para um produto/serviço sob um regime/cenário tributário selecionado, considerando custo econômico líquido, créditos, despesas, rateios, tributos de saída, margem e tipo de cliente.

## 2. Fontes de custo

`cost_basis_mode`:

1. `last_purchase`
2. `average_period`
3. `manual`
4. `composition`

### Produto
Pode usar aquisição/item XML.

### Serviço
Pode usar custo direto e composição.

## 3. Custo econômico

Conceitualmente:

```text
custo_liquido =
  custo_bruto
+ tributos_nao_recuperaveis
+ custos_diretos_adicionais
- creditos_recuperaveis
+ custos_indiretos_rateados
```

O pricing engine não decide se crédito é recuperável; consome `creditos` do TaxEngine/cenário.

## 4. Rateios

Drivers:
- faturamento;
- quantidade;
- horas;
- custo direto;
- percentual manual;
- custom strategy cadastrada em código.

Toda regra de rateio possui memória.

## 5. Objetivos

### `keep_price`
Preço bruto atual fixo; calcular margem resultante.

### `keep_margin_percent`
Resolver preço para margem-alvo.

### `keep_unit_profit`
Resolver preço para lucro unitário em R$.

### `partial_pass_through`
Aplicar percentual de repasse do delta tributário e mostrar margem resultante.

### `keep_contribution`
Opcional consolidado: preservar contribuição/resultado definido.

## 6. Tax calculation as function

PricingEngine não reproduz fórmulas fiscais.

Ele chama:
```ts
taxesForPrice({
  grossPrice,
  item,
  customerType,
  regime,
  scenario,
  year
})
```

Retorno:
- tax debits;
- credits attributable;
- customer credit;
- net revenue;
- memory.

## 7. Solver

Como regimes atuais podem ter relações diferentes entre preço/base/tributo, usar solver determinístico genérico quando não houver forma fechada segura.

Recomendação:
- bisection/bracketing;
- tolerância de preço = R$ 0,01;
- max iterations;
- erro se função não convergir;
- persistir iterations/range.

Não usar otimização estocástica.

## 8. B2B/B2C

### B2C
Custo do cliente = preço financeiro; não presumir crédito.

### B2B
Exibir:
- preço financeiro;
- crédito potencial transferível/confirmável segundo cenário;
- custo econômico líquido estimado do cliente.

Não reduzir o preço financeiro automaticamente pelo crédito.

## 9. Lote

Processar em chunks.
UI deve permitir:
- todos;
- atividade;
- grupo;
- NCM/NBS;
- fornecedor;
- itens com impacto > X%;
- itens com margem abaixo de X.

## 10. Resultados

Por item:
- preço atual;
- novo preço;
- delta R$/%;
- custo bruto;
- créditos;
- custo líquido;
- tributos;
- receita líquida;
- margem;
- lucro;
- customer credit B2B;
- warnings;
- memory.

Agregados:
- receita simulada;
- margem total;
- número de SKUs a aumentar/reduzir;
- impacto por atividade.

## 11. Cenário e imutabilidade

Precificação referencia:
- análise versão;
- cenário;
- run tributário;
- regime;
- ano;
- input hash.

Se input muda, gerar nova simulação/run.

## 12. Testes

- custo zero;
- crédito zero;
- crédito parcial;
- B2B/B2C;
- margin target;
- price fixed;
- partial pass-through 0/100%;
- solver boundary;
- não-convergência;
- lote 10k itens sintéticos;
- round cents.
