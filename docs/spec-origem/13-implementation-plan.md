# Implementation Plan

## Estratégia
Implementar em vertical slices, preservando o cálculo atual até os novos testes estarem estáveis.

## TASK-001 — Explorar cálculo atual
Objetivo:
Localizar onde o sistema calcula:
- custo;
- markup;
- margem;
- impostos;
- preço final.

Validação:
- listar arquivos e funções;
- registrar fórmula atual;
- identificar testes existentes.

Não editar ainda.

## TASK-002 — Criar testes de caracterização do legado
Cobrir o exemplo:
- custo 80;
- comissão 5%;
- cartão 2%;
- fixas 8%;
- margem 20%;
- tributo 10%;
- resultado 145,45.

Objetivo:
Congelar comportamento antes da refatoração.

## TASK-003 — Introduzir modelo de resultado de precificação
Criar estrutura que separe:
- economicPrice;
- taxComponents;
- totalTax;
- invoiceTotal;
- buyer credit/cost;
- breakdown.

Manter adaptador para consumidores legados.

## TASK-004 — Extrair estratégia LEGACY_INCLUDED_TAX
Mover a fórmula atual para estratégia isolada.
Resultado esperado:
nenhuma alteração funcional.

## TASK-005 — Implementar estratégia IVA_OUTSIDE
Fórmula:
```text
economicPrice = cost / (1 - commercialRates - margin)
tax = economicPrice × configuredRate
invoiceTotal = economicPrice + tax
```

Validar exemplo:
- 123,08;
- 12,31;
- 135,38.

## TASK-006 — Implementar cálculo do comprador
Receber componentes tributários e elegibilidade.
Retornar:
- recoverableTax;
- nonRecoverableTax;
- netAcquisitionCost.

Validar:
- com crédito integral: 123,08;
- sem crédito: 135,38.

## TASK-007 — Versionar regras por vigência
Antes de criar banco:
- localizar configuração tributária existente;
- reutilizar modelo atual se adequado;
- só propor migration se necessário.

## TASK-008 — Suportar múltiplos componentes tributários
Trocar “taxRate único” por coleção de componentes onde aplicável.

## TASK-009 — Memória de cálculo
Gerar estrutura auditável independente de UI.

## TASK-010 — Adaptar UI
Exibir preço econômico, tributo, total, crédito e custo líquido.

## TASK-011 — Transição
Adicionar teste com mistura de componentes legados e novos.

## TASK-012 — Revisão
Rodar:
- testes;
- lint;
- typecheck;
- build;
- testes de regressão.

## Paralelização
- TASK-001 e análise da UI podem ocorrer em paralelo.
- TASK-002 deve preceder refatoração.
- TASK-003 precede TASK-005/TASK-006.
- TASK-007 depende da inspeção do modelo existente.
- TASK-010 deve ocorrer após contrato do resultado estabilizar.

## Critérios de parada
Parar e pedir decisão humana se:
- a fórmula atual não corresponder ao comportamento documentado;
- houver duas fontes de verdade para regras tributárias;
- for necessária migration destrutiva;
- a mudança quebrar contrato público;
- o sistema já possuir motor fiscal com regras conflitantes;
- não houver forma segura de determinar vigência.
