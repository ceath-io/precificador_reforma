# System Design

## 1. Objetivo técnico
Isolar a formação de preço e custo tributário em um domínio explícito, com estratégias configuráveis.

## 2. Arquitetura proposta

```mermaid
flowchart LR
  UI[UI / Use case] --> PE[Pricing Engine]
  PE --> PS[Pricing Strategy]
  PE --> TE[Tax Engine / Tax Rules]
  TE --> TV[Tax Rules by Validity]
  PE --> CE[Credit Eligibility]
  PE --> MR[Calculation Breakdown]
  MR --> UI
```

## 3. Componentes

### PricingEngine
Responsável por orquestrar:
- custo;
- markup/margem;
- estratégia tributária;
- preço econômico;
- total;
- perspectiva do comprador.

### PricingStrategy
Estratégias mínimas:
- `LEGACY_INCLUDED_TAX`;
- `IVA_OUTSIDE`.

Evitar `if` espalhado por telas/controllers.

### TaxEngine
Deve receber contexto da operação e retornar componentes tributários calculados.

Interface conceitual:

```ts
type TaxComponent = {
  code: string;
  baseAmount: Decimal;
  rate: Decimal;
  amount: Decimal;
  calculationMode: "INCLUDED" | "OUTSIDE" | "OTHER";
  recoverability?: "RECOVERABLE" | "NON_RECOVERABLE" | "CONDITIONAL";
  ruleVersion: string;
}
```

### CreditEligibility
Responsável por transformar tributo da aquisição em:
- não elegível;
- potencial;
- apropriável;
- disponível, se essa granularidade existir no sistema.

### CalculationBreakdown
Objeto de saída auditável, sem depender da UI.

## 4. Contrato conceitual do cálculo

### Entrada

```ts
type PricingInput = {
  operationDate: LocalDate;
  sellerTaxProfileId: string;
  buyerTaxProfileId?: string;
  acquisitionPurpose?: string;

  cost: Decimal;
  commissionRate: Decimal;
  paymentFeeRate: Decimal;
  fixedExpenseRate: Decimal;
  targetMarginRate: Decimal;

  taxRuleSetId?: string;
}
```

### Saída

```ts
type PricingResult = {
  economicPrice: Decimal;
  taxComponents: TaxComponent[];
  totalTax: Decimal;
  invoiceTotal: Decimal;

  buyer?: {
    recoverableTax: Decimal;
    nonRecoverableTax: Decimal;
    netAcquisitionCost: Decimal;
  };

  financial?: {
    sellerCashReceipt?: Decimal;
    taxCashSegregated?: Decimal;
  };

  breakdown: CalculationStep[];
  ruleVersion: string;
}
```

## 5. Fórmulas

### LEGACY_INCLUDED_TAX
```text
denominator =
  1
  - commissionRate
  - paymentFeeRate
  - fixedExpenseRate
  - targetMarginRate
  - includedTaxRate

price = cost / denominator
```

### IVA_OUTSIDE
```text
economicDenominator =
  1
  - commissionRate
  - paymentFeeRate
  - fixedExpenseRate
  - targetMarginRate

economicPrice = cost / economicDenominator

tax = taxableBase × taxRate

invoiceTotal = economicPrice + tax + additions - discounts
```

### Comprador
```text
recoverableTax = sum(eligible recoverable components)

netAcquisitionCost =
  invoiceTotal
  + buyerAdditionalAcquisitionCosts
  - recoverableTax
  - economicDiscounts
```

A fórmula final deve ser ajustada ao modelo de dados real para não descontar duas vezes descontos já refletidos no `invoiceTotal`.

## 6. Transição tributária
Modelar tributos como coleção, não como campo único:

```ts
taxComponents: [
  { code: "LEGACY_X", ... },
  { code: "CBS", ... },
  { code: "IBS", ... }
]
```

Cada componente decide:
- base;
- modo `INCLUDED`/`OUTSIDE`;
- recuperabilidade;
- vigência.

## 7. Split payment / fluxo financeiro
Não acoplar split payment à fórmula de custo.

Representar como etapa financeira posterior:
```text
invoiceTotal
→ payment settlement
→ sellerCashReceipt
→ taxCashSegregated
```

[RISK] A forma concreta de segregação pode variar por fase/regulamentação. Implementar por regra/configuração, não por suposição.

## 8. Precisão e arredondamento
- Usar Decimal.
- Manter precisão interna maior que 2 casas.
- Arredondar para exibição apenas na borda, salvo exigência fiscal por item/documento.
- [PENDING] Mapear política de arredondamento do sistema fiscal atual.

## 9. Erros de domínio
- `INVALID_MARGIN_DENOMINATOR`;
- `NO_TAX_RULE_FOR_DATE`;
- `INCOMPLETE_TAX_CONTEXT`;
- `INVALID_TAX_RATE`;
- `CREDIT_EXCEEDS_ELIGIBLE_AMOUNT`.

## 10. Decisão arquitetural
[DECISION] A lógica fiscal deve ser dependency/configuração do motor de preço, e não uma constante interna do componente de UI.
