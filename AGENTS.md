# AGENTS.md — contrato de trabalho para agentes (Claude Code e afins)

Leia antes de mexer no código. Vale para toda sessão.

## O projeto

Precificação tributária por operação (hoje × Reforma), módulo independente com Postgres próprio. Decisões
desta versão: `docs/decisoes.md`.
Specs de domínio (históricas, com termos do sistema de origem): `docs/spec-origem/` — comece por `20-v2-precificacao-por-operacao.md`.

## Regras fiscais (invioláveis)

- **Cálculo é determinístico**; nada de IA no número.
- **Nenhuma alíquota no código** (REQ-010): toda alíquota vem do catálogo versionado (`parameter_sets`), da
  Calculadora oficial ou do input do usuário. Catálogo publicado é imutável: correção = nova versão (migration).
- **Ausência ≠ zero**: dado não informado nunca vira 0 calado.
- **Dinheiro e taxa em decimal** (`Money`/`Rate` do motor, bigint) — nunca `float` no cálculo.
- Imposto do vendedor e crédito do comprador são **grandezas diferentes**.
- Não invente classificação ou crédito fiscal; não altere regra histórica retroativamente.
- Snapshot de resultado é **append-only**: recalcular grava linha nova.

## Segurança

- Toda server action/rota chama `requirePermission(...)` (ou `getUsuario()` para a própria conta) **antes**
  de qualquer coisa. Esconder botão não é controle de acesso. Há teste estático que verifica.
- Banco só no servidor: `lib/db/server.ts`, queries e `lib/auth` são `server-only`; componente `'use client'`
  nunca importa banco.
- Validação `zod` na borda; SQL sempre parametrizado (`$1`), nunca string concatenada com input.
- Sem segredo no repositório; `.env` nunca é versionado.
- **Sem dado de cliente real** em código, teste, fixture ou doc (o repositório é de terceiros).
- Ação sensível vai para `precificacao.audit_log` (append-only).

## Banco

- Toda mudança é **migration nova** em `db/migrations/NNNN_nome.sql` (idempotente). Nunca edite migration
  aplicada — o runner recusa pelo checksum.
- Teste de banco usa `criarDbTeste()` (`__tests__/helpers/db.ts`): Postgres real em memória (PGlite) com as
  mesmas migrations. Não use fake de banco para regra que mora em SQL.

## Nada afirma sucesso sem prova de trabalho

- Rode de verdade (`npm run dev` + navegador, ou o container) antes de dizer que funciona — o primeiro uso
  real deste port achou um defeito que 1.100 testes não pegavam (parser de data na recarga do Next).
- `catch` que devolve resultado "degradado" é suspeito: erro de configuração falha alto.
- Guard que não pode falhar pelo motivo certo é decoração: prove por mutação.

## Fluxo

- Antes de commitar: `npm run verificar` (lint + typecheck + testes + build) verde.
- Commits em Conventional Commits, em português (`feat(precificacao): …`, `fix(auth): …`).
- Mudou a marca do relatório? `npm run relatorio:amostra` e olhe o PDF.
- Mudou a interface? Confira claro E escuro, e a 390 px de largura. Design system: `DESIGN.md`.
