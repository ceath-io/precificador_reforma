# Índice — Precificação e Custo Tributário na Reforma do Consumo

## Projeto
Módulo de Precificação — separação entre preço econômico, tributos, desembolso e custo líquido.

## Objetivo
Especificar uma feature que permita ao sistema calcular e exibir preços pela ótica do vendedor e custos pela ótica do comprador, preservando o comportamento atual e preparando a aplicação para IBS/CBS, transição tributária e regras de crédito versionadas por data.

## Status
**v2 em validação (07-set-2026)** — leia `20-v2-precificacao-por-operacao.md` PRIMEIRO. A v2 realinha a direção de produto (arquétipos indústria/comércio/serviço + operações mistas, custo vindo de documentos, comparativo hoje × reforma, porta de entrada `/precificacao`). Os documentos v1 abaixo continuam válidos como referência do **modelo de cálculo** (já implementado em `motor/preco-engine.ts`, `preco-catalogo.ts`, `precificacao.ts`, `reforma-transicao.ts`).

## Classificação
- Tipo principal: Feature nova
- Tipos secundários: Regra de negócio, módulo de cálculo, dados/configuração tributária e UI.

## Ordem de leitura
0. **`20-v2-precificacao-por-operacao.md`** ← direção de produto vigente, Sprint 1 (comércio) e decisões pendentes
1. `01-intake.md`
2. `02-prd.md`
3. `03-acceptance-criteria.md`
4. `07-flows.md`
5. `04-system-design.md`
6. `05-data-model.md`
7. `08-ui-ux-spec.md`
8. `13-implementation-plan.md`
9. `14-review-checklist.md`
10. `15-agent-execution-prompt.md`
11. `CLAUDE.md`

## Documentos incluídos
| Arquivo | Finalidade |
|---|---|
| `01-intake.md` | Contexto, escopo, fatos, suposições e riscos |
| `02-prd.md` | Requisitos e regras de negócio |
| `03-acceptance-criteria.md` | Critérios testáveis |
| `04-system-design.md` | Arquitetura lógica do motor de cálculo |
| `05-data-model.md` | Dados/configurações necessárias |
| `07-flows.md` | Fluxos vendedor/comprador |
| `08-ui-ux-spec.md` | Informações mínimas que a interface deve exibir |
| `13-implementation-plan.md` | Ordem de implementação |
| `14-review-checklist.md` | Revisão final |
| `15-agent-execution-prompt.md` | Prompt operacional para Claude Code |
| `CLAUDE.md` | Contexto persistente da feature |

## Documentos omitidos
| Documento | Motivo |
|---|---|
| `06-api-contract.md` | [PENDING] Não foi confirmado se o cálculo é exposto por API pública/interna. |
| `09-security-privacy.md` | Não há requisito novo de autenticação ou dado sensível nesta especificação. |
| `10-env-and-secrets.md` | Não há secret novo previsto. |
| `11-observability.md` | Pode usar padrões atuais do repositório; logs de cálculo aparecem como requisito técnico. |
| `12-rollout.md` | Deve ser definido após o Claude mapear persistência, telas e uso do cálculo atual. |
| `AGENTS.md` | O alvo informado é Claude Code. |

## Decisões principais
- [DECISION] Separar preço econômico, tributo, preço total, desembolso, crédito e custo líquido.
- [DECISION] Não codificar alíquotas ou enquadramentos tributários de forma fixa.
- [DECISION] Regras tributárias devem ser versionadas por vigência.
- [DECISION] Cálculos monetários devem usar decimal de precisão exata; nunca `float`.
- [DECISION] O regime do comprador altera o crédito/custo, não o preço econômico do vendedor.
- [DECISION] Durante a transição, o sistema deve suportar tributos legados e IBS/CBS simultaneamente.

## Riscos principais
- [RISK] Tratar IBS/CBS apenas como “mais um percentual de markup” reproduz a lógica errada.
- [RISK] Presumir que todo tributo destacado gera crédito.
- [RISK] Presumir que fornecedor do Simples nunca gera crédito ao adquirente.
- [RISK] Hard-code de datas, alíquotas ou regras legais.
- [RISK] Arredondar prematuramente e gerar divergência fiscal/contábil.

## Como usar com Claude Code
Comece por `15-agent-execution-prompt.md`. O agente deve primeiro explorar o repositório e localizar o cálculo atual antes de editar.
