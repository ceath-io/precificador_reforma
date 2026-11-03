# Intake

## Solicitação
[CONFIRMED] Especificar para o Claude Code como o sistema deve incorporar a mudança de lógica de precificação e custo decorrente da Reforma Tributária do Consumo, mantendo o exemplo usado na conversa.

## Resumo interpretado
[CONFIRMED] O sistema precisa deixar de representar preço, imposto e custo como uma única grandeza. Deve haver uma camada de preço econômico do vendedor, uma camada tributária da operação e uma camada de custo líquido do comprador.

## Problema atual
Em modelos tradicionais de markup, tributos sobre a venda costumam aparecer dentro da equação de formação do preço. Na aquisição, o comprador posteriormente identifica créditos recuperáveis e reduz o custo contábil/econômico.

Com IBS/CBS, a modelagem desejada deve representar explicitamente:
1. preço econômico da operação;
2. tributo calculado “por fora”, quando aplicável;
3. total financeiro da operação;
4. créditos tributários potenciais/efetivamente apropriáveis do comprador;
5. custo líquido do comprador;
6. efeitos financeiros de recolhimento/compensação/split payment sem confundi-los com custo.

## Escopo
- Cálculo pela ótica do vendedor.
- Cálculo pela ótica do comprador.
- Compatibilidade com modelo legado.
- Compatibilidade com período de transição.
- Regras por regime/enquadramento e vigência.
- Memória de cálculo auditável.
- Exemplos e testes determinísticos.

## Fora de escopo
- [OUT-OF-SCOPE] Implementar legislação tributária inteira.
- [OUT-OF-SCOPE] Determinar automaticamente enquadramento fiscal sem dados suficientes.
- [OUT-OF-SCOPE] Hard-code de alíquotas legais futuras.
- [OUT-OF-SCOPE] Substituir motor fiscal/NF-e existente, se houver.
- [OUT-OF-SCOPE] Decidir juridicamente se uma operação gera crédito; a regra deve vir de configuração/regra fiscal vigente.

## Fatos confirmados do exemplo
- Custo-base do vendedor: R$ 80,00.
- Comissão: 5%.
- Taxa financeira/cartão: 2%.
- Rateio de despesas fixas: 8%.
- Margem-alvo: 20%.
- Hipótese didática de tributo: 10%.

## Valores de referência
- Modelo atual com tributo dentro do divisor: R$ 145,45.
- Modelo IVA didático:
  - preço econômico: R$ 123,08;
  - tributo 10%: R$ 12,31;
  - total da operação: R$ 135,38.
- Comprador com crédito integral: custo líquido R$ 123,08.
- Comprador sem crédito: custo R$ 135,38.
- Cadeia didática:
  - compra anterior: base R$ 80,00 + tributo R$ 8,00;
  - venda: base R$ 123,08 + tributo R$ 12,31;
  - débito líquido após crédito: R$ 4,31;
  - valor agregado: R$ 43,08;
  - 10% sobre valor agregado: R$ 4,31.

## Suposições
- [ASSUMPTION] Já existe algum cálculo de preço no sistema.
- [ASSUMPTION] O sistema possui ou poderá receber regime tributário do vendedor, regime do comprador, data da operação e regras tributárias.
- [ASSUMPTION] A UI atual pode ser estendida sem reconstrução completa.
- [ASSUMPTION] A primeira implementação deve preservar resultados legados.

## Pendências
- [PENDING] Mapear stack, estrutura e arquivos do repositório.
- [PENDING] Identificar onde está o cálculo atual de markup/margem.
- [PENDING] Identificar fonte atual de regras tributárias.
- [PENDING] Confirmar persistência ou cálculo apenas em memória.
- [PENDING] Confirmar política de arredondamento fiscal já utilizada.
- [PENDING] Confirmar como o sistema modela Simples Nacional e regimes específicos.

## Riscos
| ID | Risco | Mitigação |
|---|---|---|
| RISK-001 | Duplicar tributo no divisor e também por fora | Separar estratégias de cálculo por regime/regra |
| RISK-002 | Crédito presumido incorretamente | Motor de elegibilidade explícito |
| RISK-003 | Quebra do cálculo atual | Testes de regressão antes da refatoração |
| RISK-004 | Regras legais obsoletas | Configuração versionada por vigência |
| RISK-005 | Erros de centavos | Decimal e política de arredondamento explícita |
