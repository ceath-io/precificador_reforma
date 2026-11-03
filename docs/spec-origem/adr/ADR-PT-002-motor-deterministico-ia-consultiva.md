# ADR-PT-002 — Motor tributário determinístico; IA somente consultiva/extrativa

Status: Accepted

## Contexto

O produto calcula dinheiro, elegibilidade e recomendações tributárias. Modelos generativos não fornecem determinismo ou auditabilidade matemática suficientes para serem a autoridade do cálculo.

## Decisão

- Cálculos tributários, elegibilidade, créditos, trajetória e precificação usam código determinístico + parâmetros/regras versionados.
- IA pode extrair documentos não estruturados em workflow controlado.
- IA pode explicar/diagnosticar resultados já estruturados.
- IA não cria débito, crédito, alíquota ou direito fiscal autoritativo.
- Saída da IA não altera cálculo fechado.

## Consequências

- Testes golden e memórias de cálculo tornam-se obrigatórios.
- Prompts/modelos podem mudar sem mudar o motor.
- Diagnóstico pode ter fallback/abstenção sem bloquear cálculo.
- Resultado é reproduzível por engine/rules/input hash.
