# Data Model

## Estado
[ASSUMPTION] O schema atual ainda não foi inspecionado. O Claude Code deve mapear o modelo existente antes de criar tabelas.

## Entidades conceituais

### TaxProfile
Representa enquadramento relevante de vendedor/comprador.

Campos conceituais:
- `id`
- `code`
- `label`
- `validFrom`
- `validTo`
- `metadata`

### TaxRuleSet
Conjunto de regras versionado.

Campos:
- `id`
- `version`
- `validFrom`
- `validTo`
- `status`
- `sourceReference`
- `notes`

### TaxRule
Campos:
- `id`
- `ruleSetId`
- `taxCode`
- `sellerProfile`
- `buyerProfile`
- `operationType`
- `itemTaxTreatment`
- `calculationMode`
- `rate`
- `creditPolicy`
- `priority`

### PricingCalculationSnapshot
[ASSUMPTION] Persistir apenas se o sistema precisar auditar/reproduzir cálculos históricos.

Campos:
- `id`
- `operationDate`
- `inputJson`
- `resultJson`
- `ruleSetVersion`
- `createdAt`

## Regras
- Regras nunca devem ser sobrescritas retroativamente; criar nova versão.
- Um cálculo histórico deve conseguir informar qual versão de regra utilizou.
- Taxas monetárias/percentuais devem usar decimal.
- Evitar armazenar apenas `taxRateTotal`; preservar componentes.

## Índices sugeridos
Se persistido:
- `TaxRuleSet(validFrom, validTo, status)`
- `TaxRule(ruleSetId, taxCode, sellerProfile, buyerProfile, operationType)`
- `PricingCalculationSnapshot(operationDate, ruleSetVersion)`

## Migração
[PENDING] Só criar migration depois de o Claude inspecionar:
- schema atual;
- entidades tributárias existentes;
- audit trail;
- multitenancy.

[SECURITY][BLOCKER] Não executar migration destrutiva sem aprovação humana explícita.
