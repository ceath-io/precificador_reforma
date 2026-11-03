# Claude Code Execution Prompt

Leia primeiro:
1. `CLAUDE.md`
2. `00-index.md`
3. `01-intake.md`
4. `02-prd.md`
5. `03-acceptance-criteria.md`
6. `04-system-design.md`
7. `13-implementation-plan.md`

## Objetivo
Adaptar o sistema para separar:
- preço econômico;
- tributos da operação;
- total financeiro;
- créditos recuperáveis;
- custo líquido do comprador;

preservando a lógica atual e adicionando suporte a um modelo de IVA por fora e período de transição.

## Antes de editar
1. Explore o repositório.
2. Localize cálculo de markup/margem/preço.
3. Localize regras tributárias existentes.
4. Localize tipos monetários e política de arredondamento.
5. Localize testes de pricing.
6. Localize telas que exibem preço/custo.
7. Produza um plano curto referenciando arquivos reais.

## Restrições
- Não hard-code alíquotas legais de IBS/CBS.
- Os 10% da especificação são SOMENTE exemplo didático/teste.
- Não usar `float` para moeda.
- Não remover cálculo legado antes de criar testes de caracterização.
- Não criar migration antes de inspecionar schema/modelo existente.
- Não executar migration destrutiva.
- Não mudar contrato público sem documentar impacto.
- Não inventar crédito tributário quando faltarem dados fiscais.
- Não acoplar split payment ao cálculo de custo.

## Implementação
Trabalhe por vertical slices conforme `13-implementation-plan.md`.

Prioridade:
1. caracterizar legado;
2. separar resultado do cálculo;
3. isolar estratégia atual;
4. adicionar `IVA_OUTSIDE`;
5. adicionar ótica do comprador;
6. adicionar memória de cálculo;
7. adaptar UI;
8. preparar transição.

## Valores de teste obrigatórios
Legado:
- `145.45`

IVA didático:
- economic price: `123.08`
- tax: `12.31`
- invoice total: `135.38`

Comprador:
- crédito integral -> `123.08`
- sem crédito -> `135.38`

Cadeia:
- input credit: `8.00`
- output tax: `12.31`
- net tax: `4.31`

## Pare e peça decisão se
- houver conflito com motor fiscal existente;
- a nova abstração exigir mudança irreversível de schema;
- o comportamento legado não bater com os testes;
- a origem das regras fiscais não estiver clara;
- a política de arredondamento for incompatível.

## Ao final
Informe:
1. arquivos alterados;
2. decisões tomadas;
3. testes criados;
4. comandos executados;
5. resultados;
6. pendências;
7. riscos restantes;
8. qualquer ponto que dependa de validação contábil/fiscal.
