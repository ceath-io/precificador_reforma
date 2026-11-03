# Precificação · InovaSala

Precificação tributária por operação: o **custo líquido** de um produto ou serviço (com os créditos da
compra), o **preço de venda por regime** (Simples, Presumido, Real) e a **transição da Reforma Tributária**
ano a ano (IBS/CBS, 2026 → 2033), com a memória de cada número e o histórico de cada cálculo.

Este repositório é um **módulo de precificação independente**: banco PostgreSQL
próprio, login próprio, cadastro de empresas próprio, interface no design system **InovaSala** (modo claro e
escuro) e relatório PDF na marca da organização que usa o sistema (hoje, **Contabilidade Ramos**).

> As decisões desta versão: [`docs/decisoes.md`](docs/decisoes.md). Produção: [`docs/deploy.md`](docs/deploy.md).

---

## Rodar na sua máquina (5 minutos)

Pré-requisitos: **Node.js 20.9+** e **Docker Desktop** (só para o banco).

```bash
cd C:\Desenvolvimento\precificacao-inovasala
copy .env.example .env
npm install
npm run setup        # sobe o Postgres (Docker), aplica as migrations e cria os dados de teste
npm run dev          # abre em http://localhost:3000
```

Entre com um dos usuários de teste criados pelo `setup`:

| Papel | E-mail | Senha |
|---|---|---|
| Administrador | `admin@exemplo.com.br` | `Admin12345` |
| Usuário | `contador@exemplo.com.br` | `Contador12345` |

O `setup` também cadastra três empresas fictícias (uma por regime, uma com CNPJ alfanumérico). Para
criar o primeiro caso: **Casos → Novo caso**.

> As colunas da Reforma consultam a **Calculadora oficial de IBS/CBS da Receita Federal** (ambiente
> piloto público). Sem internet, o caso é salvo e as colunas da Reforma ficam marcadas como
> indisponíveis — nada é inventado. Recalcule depois.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run verificar` | Lint + typecheck + testes + build (rode antes de todo commit) |
| `npm test` | Testes (1.180+; os de banco rodam num Postgres em memória, sem Docker) |
| `npm run db:up` / `db:down` | Sobe/para o Postgres local (Docker) |
| `npm run db:migrate` | Aplica as migrations pendentes |
| `npm run db:seed` | Dados de teste (só desenvolvimento) |
| `npm run usuario:criar -- --email x@y.com --nome "Nome" [--admin]` | Cria usuário com senha provisória |
| `npm run relatorio:amostra [pasta]` | Gera PDF/XLSX de exemplo (revisar a marca do relatório) |
| `npm run relatorio:ativos` | Regenera o módulo de fontes/logos do PDF a partir de `assets/relatorio` |

## O que tem dentro

- **Casos de precificação**: comércio, indústria, serviço e operações mistas (itens do orçamento), regimes
  Simples/Presumido/Real, objetivos "manter margem", "manter preço" e "manter lucro", cliente B2B/B2C.
- **Custo pela NF-e**: envie o XML da nota de compra; os itens viram linhas de custo com os créditos.
- **Resultado hoje × Reforma**, ano a ano, com memória de cálculo e premissas explícitas.
- **Histórico**: cada recálculo é uma linha nova; dá para ver por que o número mudou.
- **Exportação**: PDF para o cliente (marca da organização) e planilha para o contador.
- **Empresas**: cadastro próprio (CNPJ numérico e alfanumérico), regime, município IBGE.
- **Usuários**: administrador e usuário; senha provisória com troca obrigatória; bloqueio por força bruta.
- **Trilha de auditoria** append-only: login, cadastros, cálculos, exportações.

## Estrutura

```
app/                 telas (Next.js 16, App Router) e server actions
  (app)/precificacao   o módulo de precificação
  (app)/empresas       cadastro de empresas (novo)
  (app)/usuarios       gestão de usuários (novo)
  login/               login próprio (novo)
lib/
  fiscal/motor         motor de cálculo PURO (sem banco, sem rede)
  fiscal/fontes        leitura do catálogo de alíquotas + Calculadora oficial
  fiscal/parsers       leitura segura de XML de NF-e/NFC-e
  db/                  Postgres (`pg`), runner de migrations
  auth/                senha (scrypt), sessões, permissões
  relatorio/           marca do PDF (cores, fontes, logos)
db/migrations/       schema + catálogo normativo (alíquotas versionadas) — SQL puro
__tests__/           testes (motor, módulo, banco real em memória, segurança)
docs/                decisões, deploy, origem, specs históricas
```

## Licenças de terceiros

Fontes do relatório (Forum, Lora, Montserrat): SIL Open Font License 1.1 — ver `assets/relatorio/fontes/`.
Logos: InovaSala (interface) e da organização do relatório (manual de marca dela).
