# UI/UX Spec

## Objetivo
A interface deve tornar visível a diferença entre preço, imposto, desembolso e custo.

## Bloco — Ótica do vendedor
Exibir:
- Custo econômico/base.
- Comissão.
- Taxas comerciais.
- Rateio de despesas.
- Margem-alvo.
- Preço econômico.
- Tributos por componente.
- Total da operação.

## Bloco — Ótica do comprador
Exibir:
- Total da operação / desembolso.
- Tributos destacados.
- Créditos recuperáveis.
- Tributos não recuperáveis.
- Custo líquido de aquisição.

## Exemplo visual de valores
```text
VENDEDOR
Custo-base:                         R$ 80,00
Preço econômico:                  R$ 123,08
IBS/CBS didático (10%):            R$ 12,31
Total da operação:                R$ 135,38

COMPRADOR COM CRÉDITO INTEGRAL
Desembolso:                       R$ 135,38
(-) Crédito recuperável:           R$ 12,31
Custo líquido:                    R$ 123,08

COMPRADOR SEM CRÉDITO
Desembolso:                       R$ 135,38
(-) Crédito recuperável:            R$ 0,00
Custo líquido:                    R$ 135,38
```

## Memória de cálculo
Deve haver ação do tipo “Ver memória de cálculo” mostrando:
- fórmula;
- percentuais;
- regra/versão;
- vigência;
- bases;
- valores antes/depois do arredondamento, se útil.

## Alertas
Se faltarem dados:
> Não foi possível determinar o crédito tributário com segurança. Complete a classificação fiscal da operação.

Nunca exibir crédito estimado como definitivo sem sinalização.

## [ASSUMPTION]
Adaptar estes blocos às telas existentes; não criar tela nova sem necessidade.
