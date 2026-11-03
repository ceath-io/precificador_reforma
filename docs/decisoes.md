# Decisões da versão independente

Registro das decisões tomadas ao tornar o módulo de precificação independente (03/11/2026). As de
produto foram do Mauro; as técnicas, propostas aqui e abertas a revisão.

| # | Decisão | Quem | Por quê |
|---|---|---|---|
| D1 | **Banco PostgreSQL próprio**, acessado pelo driver `pg`; schema único `precificacao` | Mauro | Pedido explícito. Sem Supabase, sem PostgREST. |
| D2 | **Login próprio**: e-mail + senha (scrypt), sessões no banco (só o hash do token), papéis **admin** e **usuário** | Mauro | Sem Supabase Auth/IAM. Dois papéis bastam para uma organização. |
| D3 | **Uma organização por instalação** — todos os usuários veem todas as empresas | Mauro | Mais simples e seguro que multi-inquilino. |
| D4 | **Cadastro de empresas dentro do módulo** (`precificacao.empresas`) | Mauro | Pedido explícito; no sistema de origem vinha de `public.empresas`. |
| D5 | **Interface no design system InovaSala**, claro + escuro + "seguir o sistema" | Mauro | Pedido explícito. Tokens em `app/globals.css`; ver `DESIGN.md`. |
| D6 | **PDF na marca da Contabilidade Ramos** (manual enviado em 03/11/2026) | Mauro | Pedido explícito. Paleta, fontes e logos em `lib/relatorio/marca.ts`. A planilha segue a mesma paleta. |
| D7 | **Controle de acesso na aplicação**, sem RLS | técnica | Só o servidor fala com o banco, com um usuário de banco. O RLS do sistema de origem dependia do `iam` do Supabase. Toda action/rota exige permissão no servidor (há teste estático que garante). |
| D8 | **Funções SQL do sistema de origem mantidas** (`salvar_caso`, `registrar_resultado`, `arquivar_caso`) | técnica | Preservam a regra (validação, transação, trilha) sem reescrever. Viraram `precificacao.*`, sem `security definer`/grants. |
| D9 | **NF-e de compra pertence à empresa** (`notas_fiscais` → `operacoes_fiscais`), sem "análises" | técnica | O picker do sistema de origem lia as análises do Planejamento Tributário, que não vem junto. A ótica da empresa (destinatária → crédito) foi preservada na função SQL `ingerir_nfe_compra`. |
| D10 | **CNPJ alfanumérico** (IN RFB 2.229/2024) aceito no cadastro, no parser de NF-e e na titularidade | técnica | O sistema de origem comparava só dígitos — uma empresa com CNPJ novo teria a NF recusada. |
| D11 | **Município padrão da Calculadora configurável** (`MUNICIPIO_PADRAO_IBGE`/`_NOME`) e caso novo nasce com o IBGE do cadastro da empresa | técnica | No sistema de origem era fixo em Chapecó/SC. Premissa explícita > padrão silencioso. |
| D12 | **FKs físicas** para empresa e usuários (antes lógicas) | técnica | Tudo no mesmo schema; o banco passa a recusar caso de empresa inexistente. |
| D13 | **Senha provisória gerada pelo sistema**; admin nunca escolhe senha alheia | técnica | Troca obrigatória no 1º acesso; redefinir derruba as sessões. |
| D14 | **Testes de banco em PGlite** (Postgres em memória), com as MESMAS migrations e o MESMO runner | técnica | Testes reais de SQL sem Docker. Os fakes do Supabase do sistema de origem foram substituídos. |
| D15 | **Goldens do motor sem identificação de contribuinte** | técnica | Sigilo profissional / LGPD: razão social, CNPJ e nº de declaração removidos; ficaram só os valores. |

## O que ficou de fora (e por quê)

- **Planejamento Tributário** (comparação de regimes, análises, documentos, N8N): é outro módulo do sistema de origem. Só
  o que a precificação usa do motor veio junto.
- **Modo demonstração** e **tarefas/alertas/robôs** do shell do sistema de origem: específicos dele.
- **Storage de arquivos**: o XML da NF-e fica no próprio banco (auditável, deduplicado por sha256).

## Pendências conhecidas

- **Catálogo de ICMS é de SC** (`ICMS-ALIQUOTAS-SC`): a SUGESTÃO de ICMS de saída assume origem SC. É só
  sugestão (o usuário confirma), mas para empresas de outros estados vale publicar o catálogo da UF.
- **Alíquotas de IBS/CBS de 2029+** dependem de resolução do Senado — essas colunas ficam bloqueadas, com o
  motivo na tela e no PDF (comportamento herdado, correto).
- **Recuperação de senha por e-mail** não existe: o administrador gera uma nova senha provisória.
