# Flows

## Fluxo 1 — Formação de preço pelo vendedor

```mermaid
flowchart TD
  A[Receber custo e parâmetros comerciais] --> B[Resolver regra vigente pela data]
  B --> C{Estratégia tributária}
  C -->|LEGACY| D[Calcular preço com tributos incluídos no divisor]
  C -->|IVA_OUTSIDE| E[Calcular preço econômico sem IVA no divisor]
  E --> F[Calcular tributos por fora]
  D --> G[Montar memória de cálculo]
  F --> G
  G --> H[Retornar preço econômico, tributos e total]
```

## Fluxo 2 — Custo pela ótica do comprador

```mermaid
flowchart TD
  A[Receber operação de compra] --> B[Identificar contexto fiscal do comprador]
  B --> C[Resolver componentes tributários]
  C --> D{Crédito elegível?}
  D -->|Não| E[Tributo compõe custo]
  D -->|Sim| F[Calcular crédito recuperável]
  E --> G[Calcular custo líquido]
  F --> G
  G --> H[Exibir desembolso, crédito e custo líquido]
```

## Fluxo 3 — Regra incompleta

```mermaid
flowchart TD
  A[Receber operação] --> B{Há regra vigente e contexto suficiente?}
  B -->|Sim| C[Calcular]
  B -->|Não| D[Retornar PENDING_TAX_CLASSIFICATION]
  D --> E[Não inventar crédito ou alíquota]
```

## Fluxo 4 — Transição
1. Resolver todos os componentes vigentes para a data.
2. Calcular componentes `INCLUDED`.
3. Calcular componentes `OUTSIDE`.
4. Calcular total.
5. Avaliar crédito por componente.
6. Produzir memória de cálculo.

## Regras de transição
- A presença de IBS/CBS não elimina automaticamente tributos legados.
- A data da operação é obrigatória.
- Cada componente deve declarar sua origem/regra.
