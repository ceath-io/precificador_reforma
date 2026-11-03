# Fixtures de precificação — `colunas_json` reais do motor

Estes dois arquivos são o `colunas_json` de dois resultados gravados pelo motor de precificação no
sistema de origem, com dados de TESTE (produto "Mercadoria (edite)", sem cliente real).
Servem de fixture de **caracterização**: travam o formato e o conteúdo do snapshot que o motor de
fato produz (colunas hoje + 2026→2033, custo, preço, comprador, regras, avisos) contra regressões.

| Arquivo | Regime | Operação | Motor |
|---|---|---|---|
| `colunas-presumido-revenda.json` | Presumido | revenda (comércio) | `preco-operacao-1a` |
| `colunas-simples-revenda.json` | Simples | revenda (comércio) | `preco-operacao-1a` |

Não editar à mão: se o formato do `colunas_json` mudar, gere de novo a partir de um cálculo real.
