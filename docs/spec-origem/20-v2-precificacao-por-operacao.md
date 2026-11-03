# Spec v2 — Precificação por Operação na Reforma (realinhamento)

Status: **RASCUNHO PARA VALIDAÇÃO DO MAURO** (07-set-2026). Substitui a *direção de produto* da v1; **não** substitui o modelo de cálculo da v1 (que está certo e implementado).
Ordem de leitura: este documento primeiro; `02-prd.md` (v1) só como referência do motor.

---

## 0. Por que existe uma v2

**O que a v1 acertou e fica:** o modelo *preço econômico ≠ tributo ≠ total da nota ≠ crédito ≠ custo líquido* (REQ-001..012, BR-001..007) e a implementação dele:

| Peça | Arquivo | O que faz |
|---|---|---|
| Motor em camadas | `lib/planejamento-tributario/motor/preco-engine.ts` | `formarPreco` (divisor = 1 − comissão − taxa − rateio − margem − Σ tributos NO PREÇO; tributos POR FORA em cima), `custoComprador`, `debitoValorAgregado`. Reproduz os cenários A–E da matriz (145,45 / 123,08 + 12,31 = 135,38). |
| Regras por vigência | `motor/preco-catalogo.ts` + seed `0287` | `parameter_sets` versionados: quais tributos incidem por data, `modo` (INCLUDED/OUTSIDE), `recuperabilidade`, `fonteAliquota` (catálogo/calculadora/input), `fatorVigencia` (ADCT 128). |
| Solver por objetivo | `motor/precificacao.ts` | manter preço / manter margem % / manter lucro R$ (bisseção determinística, tol R$ 0,01). |
| Transição ano a ano | `motor/reforma-transicao.ts` | 2026→2033: PIS/COFINS até 2026, ISS ×0,9…0,6 em 2029–32, IBS/CBS da Calculadora por ano, 2026 compensável. **Hoje só para SERVIÇO.** |
| IBS/CBS oficial | `(app)/planejamento-tributario/_lib/precificacao.ts` → `calculadora-rtc` | alíquota efetiva do ano lida da Calculadora oficial (conector #187). |
| Motor de regimes | `motor/regimes/{simples,presumido-*,real-*,icms-*}.ts` | o lado **HOJE** (DAS por anexo/faixa com repartição por tributo; Presumido; Real; ICMS). |
| Ingestão de documentos | `operacoes_fiscais` + `operacao_tributos_origem` (0247…0320) | NF-e de compra vira operação de ENTRADA com os tributos destacados e `natureza='credito'` (ótica da empresa, 0317) + gate humano (0318/0319). |
| Créditos de entrada | PR **#214** (`motor/creditos-entrada.ts`, aberto) | soma os créditos recuperáveis das entradas ingeridas (dedup XML×SPED). **Parado esperando dados.** |

**O que a v1 NÃO cobre — e é o produto que o Mauro precisa:**
1. Só o arquétipo **serviço** foi ligado numa tela (`PrecificacaoSection.tsx`), com custo 100% **manual** e sem créditos de entrada.
2. **Documento nunca alimenta o preço.** A ingestão existe, o PR #214 existe, mas nada liga NF-e → custo líquido → preço.
3. Não existem **indústria**, **comércio** nem **operações mistas** (fabricação + instalação + revenda numa venda só).
4. A precificação está enterrada em *análise → versão → documentos → run → seção*. Precificar deveria ser a porta de entrada.

**v2 =** precificar **uma operação real** (revenda / fabricação / serviço, ou mista), com custo vindo de **documentos ou entrada manual**, respeitando o **regime** do vendedor, e comparar **hoje × reforma**.

---

## 1. Objetivo do produto (palavras do Mauro, 06/07-set-2026)

> Um sistema para me ajudar na **PRECIFICAÇÃO com a reforma tributária**, capaz de receber documentos (notas fiscais, SPEDs) e dados imputados manualmente, e a partir disso montar a precificação de um produto **já existente hoje** dentro da reforma. Tem que servir para **indústria** (muitos créditos), **comércio** (compra e revenda) e **prestação de serviços** (insumos + mão de obra), considerando o custo de hoje e a matriz de precificação. Estimar o custo de uma operação a partir dos documentos para entender como precificá-la, e **comparar com a tributação de hoje**. Teremos **situações mistas** (fabricação + instalação, até as três de uma vez) — tudo isso tem que ser **marcável pelo usuário**. E **validando o regime tributário**, onde outros tributos não são afetados pela reforma. Na reforma, **mão de obra não credita**; hoje mão de obra entra por **custo por absorção**.

---

## 2. Decisões da v2 (o que muda)

- **[DECISION] D1 — Naturezas marcáveis e múltiplas.** Um caso de precificação declara quais operações compõe: `revenda`, `fabricacao`, `servico` — uma ou várias. O sistema não infere natureza.
- **[DECISION] D2 — Componentes de custo marcados pelo usuário.** Cada linha de custo tem *tipo* (mercadoria de revenda / insumo / mão de obra / serviço tomado / despesa direta / rateio indireto / tributo não reformado), *origem* (NF-e ou manual), *regime do fornecedor* e *regime especial do item* (normal / ST / monofásico). A elegibilidade de crédito é **derivada** dessas marcas + regime do vendedor e é **sobrescrevível**. O sistema nunca "adivinha" crédito (BR-003 da v1, RISK-002).
- **[DECISION] D3 — Documento é a fonte primária do custo; manual existe desde o dia 1; SPED depois.** NF-e de compra → componentes com tributos preenchidos. Linha manual sempre disponível. SPED entra numa sprint posterior como confirmação/média de período (`cost_basis_mode` da spec 23).
- **[DECISION] D4 — O regime valida tudo.** O lado *hoje* sai do motor de regimes existente (Simples por anexo/faixa/repartição; Presumido; Real; ICMS). Tributos **não reformados** (IRPJ/CSLL) aparecem **idênticos** nas duas colunas ou ficam fora das duas — nunca "reformados".
- **[DECISION] D5 — Porta de entrada própria e persistente.** Rota `/precificacao` no header (categoria Planejamento). Casos são salvos. A seção atual dentro da análise permanece até a Sprint 3 migrar o serviço.
- **[DECISION] D6 — Uma tela, quatro blocos.** Não é wizard de N páginas: (1) operação, (2) componentes de custo, (3) matriz comercial + cliente, (4) resultado hoje × reforma. Recalcula ao salvar.

---

## 3. Modelo de domínio

### 3.1 Caso de precificação (`precificacao_casos`)
| Campo | Tipo | Regra |
|---|---|---|
| `empresa_id` | uuid → `public.empresas` | obrigatório; traz regime, UF, município, IE |
| `regime_vendedor` | `SIMPLES` \| `PRESUMIDO` \| `REAL` | snapshot do cadastro; **sobrescrevível** (simular outro regime) |
| `simples_anexo`, `simples_rbt12` | text, numeric | só SIMPLES: anexo (I comércio, II indústria, III/IV/V serviço) e RBT12 → faixa/alíquota efetiva pelo motor `simples.ts` |
| `simples_modo_reforma` | `por_dentro` \| `por_fora` | só SIMPLES (LC 214 art. 41): define crédito de entrada e forma do IBS/CBS |
| `nome`, `descricao`, `unidade` | text | o produto/serviço "já existente hoje" |
| `naturezas` | text[] ⊆ {revenda, fabricacao, servico} | ≥ 1 (D1) |
| `ncm` / `nbs`, `cclasstrib`, `cst_ibscbs`, `municipio_ibge` | text | insumos da Calculadora oficial (IBS/CBS por ano). NCM p/ mercadoria, NBS p/ serviço |
| `comissao_rate`, `taxa_financeira_rate`, `rateio_fixas_rate`, `margem_alvo_rate` | Rate | **a matriz** (percentuais sobre o preço) |
| `objetivo` | `keep_margin_percent` (default) \| `keep_price` \| `keep_unit_profit` | solver da v1 |
| `preco_hoje` | Money | obrigatório em `keep_price`; opcional nos demais (chute/margem de hoje) |
| `cliente_tipo` | `b2b` \| `b2c` | B2C nunca credita |
| `cliente_regime` | `REGULAR` \| `SIMPLES` | B2B: define o crédito do comprador hoje (ICMS/PIS-COFINS) e na reforma (cheio/limitado) |
| `credito_comprador_frac` | Rate, default 1 | fração de IBS/CBS creditável em operação com **Simples por dentro** (vale nas duas direções: nossa compra de fornecedor Simples por dentro e nossa venda, quando o vendedor é Simples por dentro; CGSN pendente → entrada, não hard-code) |
| `cliente_credita_pis_cofins` | bool, default false | B2B regular no Lucro Real credita PIS/COFINS hoje (§5.5) |
| `cliente_uf` | text (nullable) | UF de destino p/ sugerir ICMS interestadual; vazio = mesma UF da empresa |
| `icms_saida_rate` | Rate | alíquota de ICMS da saída HOJE (fonte `input`, pré-sugerida pelo motor de ICMS — tabela `ICMS-ALIQUOTAS-SC`); ignorada no SIMPLES (dentro do DAS) |
| `repasse_fornecedor_frac` | Rate, default 1 | fração da desoneração que o fornecedor repassa no preço (§4.4) |
| `anos_ref` | int[] default {2027, 2033} | colunas do comparativo além de HOJE |
| `status`, `created_by/at`, `updated_at`, `input_hash` | — | auditoria |

### 3.2 Componentes de custo (`precificacao_componentes`)
| Campo | Tipo | Regra |
|---|---|---|
| `caso_id`, `ordem`, `descricao` | — | — |
| `tipo` | `mercadoria_revenda` \| `insumo` \| `mao_de_obra` \| `servico_tomado` \| `despesa_direta` \| `rateio_indireto` \| `tributo_nao_reformado` | **marcado pelo usuário** (D2) |
| `natureza_destino` | ⊆ naturezas do caso | a qual operação a linha pertence (mistas) |
| `origem` | `nfe` \| `manual` | — |
| `operacao_fiscal_id` | uuid → `operacoes_fiscais` (nullable) | quando `origem='nfe'`: item de ENTRADA já ingerido e **confirmado** (gate 0318) |
| `fornecedor_regime` | `REGULAR` \| `SIMPLES_POR_DENTRO` \| `SIMPLES_POR_FORA` | afeta o crédito do vendedor na compra (hoje e reforma). Default REGULAR; da NF-e quando dedutível (CRT) |
| `regime_item` | `normal` \| `st` \| `monofasico` \| `isento` | ST: ICMS retido é custo e a saída não destaca ICMS; monofásico: PIS/COFINS da saída = 0 |
| `quantidade`, `valor_bruto` | numeric, Money | valor da linha (total do item da NF ou digitado). Para `tributo_nao_reformado` o valor é 0 e a carga vem de `aliquota_rate` |
| `aliquota_rate` | Rate (nullable) | só `tributo_nao_reformado`: % sobre o preço, INCLUDED, idêntico em todas as colunas (BR-103) |
| `com_ibscbs` | bool, default false | só `despesa_direta`: a despesa vem com IBS/CBS destacado → creditável na reforma (§4.2) |
| `tributos_json` | jsonb `{icms, icms_st, pis, cofins, ipi}` | destacados na NF-e (auto) ou digitados (manual, opcionais) |
| `creditavel_hoje_override`, `creditavel_reforma_override` | bool nullable | sobrescrevem a derivação (§4) — gravam quem/quando |
| `observacao` | text | — |

### 3.3 Invariantes
- BR-101 **Mão de obra nunca gera crédito** — nem hoje (folha não é operação com tributo recuperável), nem na reforma (IBS/CBS não incide sobre folha; LC 214). Hoje ela entra no custo **por absorção**: valor integral no custo líquido.
- BR-102 **Regime do comprador não altera o preço econômico** do vendedor (REQ-008 v1); altera crédito e custo líquido do comprador.
- BR-103 **Tributo não reformado é constante entre colunas.** IRPJ/CSLL (e qualquer `tributo_nao_reformado`) entra com o **mesmo** valor/percentual em hoje e em cada ano da reforma — ou não entra em nenhuma.
- BR-104 **Crédito só por regra explícita** (§4) ou override humano registrado; nunca por inferência.
- BR-105 **Margem-alvo = lucro ÷ preço econômico** (o preço que o vendedor "fica", líquido de tributos POR FORA). Hoje, como os tributos são por dentro, preço econômico = preço da nota (convenção atual da matriz). A tela mostra também *margem sobre o total da nota* como informação.

---

## 4. Regras — custo líquido do vendedor

### 4.1 Crédito do vendedor na compra — HOJE (por regime × tributo × tipo)
Vale para `mercadoria_revenda`, `insumo`, `servico_tomado`. `mao_de_obra`, `despesa_direta`, `rateio_indireto` = **sem crédito** (custo integral). *[Conhecimento fiscal — validar com o Mauro, DP-1]*

| Regime do vendedor | ICMS | PIS/COFINS | IPI | ICMS-ST |
|---|---|---|---|---|
| **SIMPLES** | não | não | não | não (custo) |
| **PRESUMIDO** (cumulativo) | **sim**, se contribuinte e CST/CFOP permitem | não | comércio: **não** (custo); indústria: sim (Sprint 2) | não (custo; saída sem ICMS) |
| **REAL** (não cumulativo) | **sim** | **sim** (9,25%) sobre insumo/revenda/serviço tomado | comércio: não; indústria: sim | não |

- Fornecedor `SIMPLES_*` hoje: NF sem PIS/COFINS/IPI destacados; ICMS creditável só a parcela informada (LC 123 art. 23) → usa `tributos_json.icms` quando informado, senão 0.
- Custo líquido HOJE = Σ `valor_bruto` − Σ créditos elegíveis (regra acima ou override) + IPI/ST não recuperáveis (já dentro do `valor_bruto`).

### 4.2 Crédito do vendedor na compra — REFORMA (IBS/CBS)
| Regime do vendedor | Crédito IBS/CBS na compra |
|---|---|
| **REGULAR** (Presumido/Real deixam de existir p/ consumo → regime regular) | **cheio** sobre mercadoria, insumo, serviço tomado, despesa direta *com IBS/CBS* (vedação: uso pessoal — LC 214 art. 57); **mão de obra: 0** |
| **SIMPLES por dentro** | **nenhum** (crédito fica dentro do DAS) — igual a hoje |
| **SIMPLES por fora** | cheio, como regular |
| Fornecedor `SIMPLES_POR_DENTRO` | comprador credita só a fração embutida (`credito_comprador_frac`, entrada) |

- `despesa_direta`: hoje sem crédito; reforma **creditável** se marcada `com_ibscbs` (default: não) — a reforma alarga o crédito para despesas com tributo destacado. **É este alargamento (insumo credita mais, mão de obra continua sem) que muda o jogo.**

### 4.3 IPI e IS
- Hoje: IPI da compra é custo para comércio (não contribuinte); crédito para indústria (Sprint 2).
- Reforma: IPI **zerado a partir de 2027** (exceto ZFM) → sai do custo. Produtos sujeitos ao **IS** (Imposto Seletivo): flag no caso (`sujeito_is`, Sprint 2+) — fora da Sprint 1.

### 4.4 Desoneração da base de compra — [ASSUMPTION] DP-2
Para projetar o custo **na reforma** a partir de uma compra feita **hoje**:
```
base_economica_compra = valor_bruto − tributos_por_dentro_hoje_que_saem (ICMS + PIS + COFINS destacados)
compra_reforma        = base_economica_compra × (1 + IBS/CBS_efetiva_do_ano)     ← IBS/CBS por fora, Calculadora
credito_reforma       = base_economica_compra × IBS/CBS_efetiva × elegibilidade(§4.2)
custo_liquido_reforma = compra_reforma − credito_reforma (+ mão de obra, despesas, rateios)
```
- Pressupõe que o fornecedor **repassa a desoneração** no preço. `repasse_fornecedor_frac` (default **1,0** = repasse integral; 0 = fornecedor mantém o preço cheio e ainda cobra IBS/CBS por fora). Parâmetro do caso, exibido na memória.
- Para fornecedor `SIMPLES_*`: sem tributos por dentro a retirar (base = `valor_bruto`).

### 4.5 Fórmulas
```
custo_bruto            = Σ valor_bruto (todas as linhas)
creditos_hoje          = Σ créditos §4.1 (ou override)
custo_liquido_hoje     = custo_bruto − creditos_hoje

creditos_reforma(ano)  = Σ créditos §4.2 sobre base_economica × IBS/CBS(ano) (ou override)
                       + creditos_velhos_remanescentes(ano)                  (abaixo)
custo_liquido_ref(ano) = Σ [linhas com crédito: base_economica × (1+IBS/CBS) − créditos]
                       + Σ [mão de obra + despesas sem IBS/CBS + rateios]   (integral)
                       + Σ [tributo_nao_reformado] (idêntico a hoje, BR-103)
```
**Créditos velhos remanescentes na transição (2026–2032).** Enquanto o sistema velho existir no ano, as linhas com crédito potencial (§4.1) mantêm, ALÉM do IBS/CBS, os créditos velhos sobre os destacados que **não** saíram da base:
```
icms_remanescente       = icms_destacado × fracaoIcmsVigente(ano)   (1 até 2028; 0,9…0,6 em 2029–32; 0 em 2033)
pis/cofins_remanescentes = destacados enquanto vigentes (2026); 0 de 2027
creditos_velhos(ano)    = matriz §4.1 sobre os remanescentes — IPI/ICMS-ST nunca; fornecedor SIMPLES_* só o
                          ICMS informado × fração; governança: creditavel_hoje_override (BR-104)
```
Consequências: **2026 ≡ HOJE** (custo, preço e crédito do comprador idênticos — ano-teste); **2033 sem nada remanescente** (fórmula original intocada). Ex.: AC-101 Presumido 2027 = base 907,50 − crédito velho ICMS 180 → custo líquido **727,50** (quem credita ICMS mantém 727,50 na transição inteira).

Tudo em `Money` (centavos bigint, half-up, uma divisão por grandeza — ADR-PT-006). Sem float.

---

## 5. Regras — formação do preço

### 5.1 HOJE — tributos NO PREÇO (INCLUDED) por regime e natureza
| Regime | revenda (comércio) | fabricação (indústria) | serviço |
|---|---|---|---|
| **SIMPLES** | DAS efetivo Anexo I (motor `simples.ts`: faixa por RBT12) | Anexo II | Anexo III/V (Fator R) / IV |
| **PRESUMIDO** | ICMS (alíquota interna/interestadual conforme UF destino) + PIS/COFINS **3,65%** | ICMS + PIS/COFINS 3,65% + **IPI por fora** (Sprint 2) | ISS + PIS/COFINS 3,65% |
| **REAL** | ICMS + PIS/COFINS **9,25%** | ICMS + 9,25% + IPI por fora | ISS + 9,25% |

- `regime_item = st` → ICMS de saída = 0 para essa natureza (retido na compra). `monofasico` → PIS/COFINS de saída = 0.
- `tributo_nao_reformado` (ex.: IRPJ/CSLL presumido ≈ 2,28% da receita) é **opcional, marcado pelo usuário**, INCLUDED com o mesmo % nas duas colunas (BR-103). Default: **fora** (DP-4).
- Alíquotas de ICMS/ISS: `fonteAliquota='input'` (por cliente/município/UF) com sugestão do motor de ICMS existente; PIS/COFINS por regime: `catalogo`.

### 5.2 REFORMA — por ano
- Divisor **sem** ICMS/ISS/PIS/COFINS (na medida da extinção do ano) — só percentuais comerciais + margem + INCLUDED não reformados.
- **IBS/CBS POR FORA**, alíquota efetiva do ano lida da **Calculadora oficial** (NCM/NBS + cClassTrib + CST + município + data) — nunca hard-code (REQ-010 v1). Calculadora indisponível → a coluna do ano vira *erro com motivo*, nunca estimativa silenciosa.
- **SIMPLES por dentro:** carga total do DAS **preservada** (LC 214 art. 41; tabelas do CGSN pendentes → [ASSUMPTION] DP-5): tributo de saída = DAS efetivo de hoje; **sem** crédito de entrada; comprador B2B credita só a fração embutida. *Resultado esperado: o preço do Simples por dentro praticamente não muda — o que muda é a competitividade frente ao cliente B2B.*
- **SIMPLES por fora:** DAS efetivo − parcela dos tributos que saem do DAS — PIS+COFINS (a partir de 2027) e ICMS × (1 − `fracaoIcmsVigente(ano)`) (2029→2033), frações da repartição da faixa (motor `simples.ts` já expõe) — + IBS/CBS POR FORA (Calculadora) + crédito de entrada cheio. [ASSUMPTION] a repartição futura do CGSN seguirá o cronograma do ADCT 128; parametrizável.
- **Crédito de ICMS ao comprador de vendedor Simples (hoje, LC 123 art. 23):** cliente B2B regular credita `preço × parcela ICMS da faixa` (já segregada — 0 quando ST) — modelado em §5.5.
- **Sublimite excedido na transição (LC 123 art. 13-A):** o ICMS fora do DAS segue o tributo velho — linha sintética ICMS INCLUDED também em **2027–2032**, com alíquota `icms_saida × fracaoIcmsVigente(ano)` (plena 2027–28; ×0,9…0,6 depois; `ruleVersion sublimite@lc123-art13a`) + aviso; **2033 nada**. HOJE/2026 já a têm.
- **Segregação de receitas do Simples (LC 123 art. 18 §4-A):** item prevalente `st` → a **parcela de ICMS** sai do DAS efetivo; `monofasico` → as **parcelas de PIS/COFINS** saem — em TODAS as colunas (inclusive HOJE), derivadas ANTES de qualquer conta: `dasPorFora` e o crédito do comprador usam as parcelas já segregadas (nunca subtrair a mesma parcela 2×). Aviso quando ativa.
- **Regime especial do item na SAÍDA (1a, natureza única):** se as linhas `mercadoria_revenda` do caso estão marcadas `st` → ICMS de saída = 0 (retido na compra); `monofasico` → PIS/COFINS de saída = 0. Linhas mistas (parte ST, parte normal) → aviso e prevalece a regra da maior soma de `valor_bruto`.

### 5.3 Transição (generaliza `reforma-transicao.ts`, hoje só serviço/ISS)
| Ano | PIS/COFINS | IPI | ICMS / ISS | IBS/CBS |
|---|---|---|---|---|
| 2026 | plenos | pleno | plenos | ano-teste **compensável** (não é custo) |
| 2027–2028 | **extintos** (CBS plena) | **zerado** (exc. ZFM) / IS | plenos | Calculadora |
| 2029–2032 | — | — | **×0,9 / 0,8 / 0,7 / 0,6** (ADCT 128) | Calculadora (rampa) |
| 2033+ | — | — | **extintos** | plenos |
Implementação: `fracaoIcmsVigente(ano)` = mesma tabela do ISS; `pisCofinsVigente`, `novoCompensavel` já existem. Catálogo `0287` ganha os sets de **comércio** (ICMS INCLUDED `input` com `fatorVigencia`; PISCOFINS `catalogo` por regime até 2026; IBS/CBS OUTSIDE `calculadora`) por regime.

### 5.4 Objetivo e solver
- Reusa `precificarServico` (renomear para `precificarOperacao`, sem mudança de lógica): `keep_margin_percent` (default: **manter a margem de hoje**, BR-105), `keep_price`, `keep_unit_profit`.
- Tributo de saída como função do preço (`DepsPrecificacao`): composição do ano (§5.1–5.3) por natureza; para casos mistos, Σ por natureza ponderada pela parcela de cada natureza no preço (Sprint 4).

### 5.5 Comprador B2B
- Hoje, cliente REGULAR: crédito = **ICMS destacado no preço** (vendedor regular) ou `preço × parcela ICMS da faixa` segregada (vendedor Simples, LC 123 art. 23). *Estende `custoComprador` da v1, que hoje só credita tributo POR FORA.*
- **[DP-8 aplicado — validar com Mauro]** `cliente_credita_pis_cofins`: crédito **NÃO-CUMULATIVO do ADQUIRENTE** no Lucro Real = `preço econômico × (pis+cofins de REAL-LEI-9430)` (Lei 10.833 art. 3º §1º — **independe do regime do vendedor**; vale até na compra de optante do Simples, ADI RFB 15/2007). Fonte única = parameter_set `REAL-LEI-9430`, nunca hard-code; substitui o uso do PISCOFINS embutido do vendedor. Só enquanto PIS/COFINS vige na coluna (hoje e 2026); de 2027 em diante = 0.
- Reforma: **ICMS INCLUDED remanescente credita como hoje** (pleno 2026–2028; reduzido 2029–2032 pelo catálogo; inclui o ICMS-sublimite do Simples) **+** IBS/CBS por fora × fração (`custoComprador` da v1: cheia p/ regular; `credito_comprador_frac` se o vendedor é Simples por dentro; 0 p/ B2C).

---

## 6. Saída (o que a tela mostra)

Colunas: **HOJE | 2027 | 2033** (default; `anos_ref` configurável) + **Δ** entre HOJE e cada ano. Linhas:

```
Custo bruto                       (Σ componentes)
− Créditos na compra              (por tributo: ICMS, PIS/COFINS, IPI | IBS, CBS)
= Custo líquido do vendedor
→ Preço econômico                 (solver/objetivo)
+ Tributos por fora               (IBS, CBS | —)
= Total da nota
  Tributos no preço               (ICMS, PIS/COFINS, ISS, DAS, não reformados)
  Receita líquida                 (total − tributos de saída)
  Lucro unitário  ·  Margem s/ preço econômico  ·  Margem s/ total da nota
  Comissão / taxa / rateio        (valores)
─ Comprador B2B ─
  Crédito do comprador  ·  Custo líquido do comprador
```
+ **Memória de cálculo** por coluna (REQ-011 v1, `PassoMemoria[]` — regra, versão, vigência, base, fator).
+ **Transição 2026→2033** expandível (uma linha por ano; ano com Calculadora indisponível = erro com motivo).
+ **Avisos**: overrides de crédito em uso; repasse ≠ 100%; Simples por dentro (preço não muda); tabelas CGSN pendentes.

---

## 7. UX — `/precificacao`

- Header (categoria Planejamento): **Precificação**. `/precificacao` = lista de casos (empresa, produto, naturezas, regime, último resultado, atualizado em). Botão *Novo caso*.
- `/precificacao/[casoId]` = **uma tela, 4 blocos** (D6), padrão do módulo (markup cru + tokens, cantos retos, Modal local, sem toast):
  1. **Operação** — empresa (regime/UF/município preenchem), produto, naturezas (checkboxes), NCM/NBS + cClassTrib/CST, Simples: anexo/RBT12/modo na reforma.
  2. **Componentes de custo** — tabela editável inline. Ações: **Linha manual** · **Adicionar da NF-e** (picker das operações de ENTRADA já ingeridas e **confirmadas** da empresa: chave, item, fornecedor, valor, tributos → multi-select → viram componentes com `tributos_json` preenchido e `tipo` sugerido = `mercadoria_revenda`, editável) · **Enviar XML** (usa a ingestão existente — parser local, nasce confirmado — e abre o picker). Por linha: tipo, natureza-destino, fornecedor, regime do item, valor, tributos, **crédito hoje / reforma** (derivado, com chip de override).
  3. **Matriz comercial + cliente** — comissão, taxa, rateio fixas, margem-alvo, objetivo, preço de hoje, B2B/B2C + regime do cliente, repasse do fornecedor (avançado).
  4. **Resultado** (§6). Recalcula ao **Salvar** (server action → motor → snapshot).
- Permissão v1: reusa `planejamento_tributario:analise.read/edit` (DP-6). A seção atual dentro da análise **fica** até a Sprint 3.

---

## 8. Persistência e infra

- Migration **A** (`precificacao_casos`, `precificacao_componentes`, `precificacao_resultados` [caso_id, ano, lado, input_hash, resultado_json, memoria_json, calculated_at]); RLS/grants no padrão do schema `planejamento_tributario` (0237); `updated_at` trigger; FK `operacao_fiscal_id` → `operacoes_fiscais` (ON DELETE SET NULL + `origem` vira manual com aviso).
- Migration **B** (seed do catálogo, molde da 0287): `PRECIFICACAO-TRIBUTOS-COMERCIO-{SIMPLES,PRESUMIDO,REAL}` por vigência.
- Numeração: **A = 0322, B = 0323** (o maior hoje é `0321_seguranca_revoga_truncate_authenticated`, já no ledger; **prefixo não é único** entre sessões — reconferir `ls migrations | tail` ao abrir o PR). Aplicar no Supabase + ledger ANTES do deploy (protocolo).
- **Menu/IAM:** não existe categoria "Planejamento" no header — `Precificação` entra na categoria **Operação**, logo após "Planejamento Tributário". O header só mostra rotas de `iam.modules` acessíveis (`<code>:_access`) → a Migration A também faz o upsert de `iam.modules` (code `precificacao`, route `/precificacao`, category `operacao`, is_active) + permissão `precificacao:_access` concedida aos mesmos 4 papéis do 0237. Gate de escrita das actions = `planejamento_tributario:analise.edit` (DP-6); gate de rota/RLS = `planejamento_tributario:read`.
- **`precificacao_resultados` = 1 linha por CÁLCULO** (caso_id, input_hash, engine_version, `colunas_json` = [{lado, ano, erro, motivo?, custo, preco, comprador, memoria}], calculated_at); a tela lê a mais recente. Recalcular = nova linha (convenção do motor, 0256), nunca sobrescrever.
- **PIS/COFINS hoje = fonte única** nos parameter_sets dos regimes (`PRESUMIDO-LEI-9249` pis 0,0065 + cofins 0,03; `REAL-LEI-9430` 0,0165 + 0,076): a linha `PISCOFINS` do catálogo de comércio é `fonteAliquota:'input'` e a camada de run injeta a soma — sem duplicar alíquota no seed (v1 §12: duas fontes de verdade = parar).
- **HOJE = estrutura do set vigente em 2026** (ICMS + PIS/COFINS plenos, sem IBS/CBS) — o catálogo é a autoridade da estrutura (REQ-010); `fracaoIcmsVigente` só é usada para a parcela do Simples por fora, nunca em cima do `fatorVigencia` do catálogo (não aplicar as duas reduções).
- Server actions em `(app)/precificacao/actions.ts`: `requirePermission → zod → motor puro → snapshot → revalidatePath`. Nada de cálculo no cliente; bigint não cruza a fronteira (DTO de strings, como `precificacao-actions.ts` já faz).

---

## 9. Sprint 1 — COMÉRCIO (revenda)

### 9.1 Escopo
- `naturezas = {revenda}`; regimes **SIMPLES (Anexo I), PRESUMIDO, REAL**.
- Componentes: `mercadoria_revenda`, `mao_de_obra`, `despesa_direta`, `rateio_indireto`, `tributo_nao_reformado`. Origem **manual + NF-e**. `regime_item` normal/ST/monofásico. `fornecedor_regime` (3 valores).
- Cliente B2B (regular/Simples) e B2C. Colunas HOJE | 2027 | 2033 + transição. Objetivos: os 3.
- **Fora:** fabricação, serviço, mistas, IS, SPED, lote.

### 9.2 Fatias (cada uma entregável e demonstrável)
- **1a — Manual, ponta a ponta (3–4 dias):** migrations A+B · motor `custo-liquido.ts` (matriz §4) · `fracaoIcmsVigente` + sets de comércio no catálogo · generalização de `reforma-transicao` p/ operação · `custoComprador` hoje (§5.5) · `/precificacao` (lista + tela 4 blocos, linha manual) · resultado + memória + transição · testes dourados (§9.4).
- **1b — NF-e como fonte (2–3 dias):** picker de entradas confirmadas · "Enviar XML" reusando a ingestão · adapter `operacao_fiscal → componente` (`tributos_json` dos `operacao_tributos_origem`; `fornecedor_regime` do CRT quando presente) · reaproveita/fecha o PR **#214** (dedup XML×SPED) · testes com XML real (fixtures da ingestão).

### 9.3 Novo × reusado
| Novo | Reusado sem mudar | Reusado com extensão |
|---|---|---|
| tabelas + seed comércio; `motor/custo-liquido.ts` (matriz de crédito §4, pura); `fracaoIcmsVigente`; rota/tela `/precificacao`; actions; adapter NF-e→componente; testes | `preco-engine.ts`, `preco-catalogo.ts`, `precificacao.ts` (solver), `money.ts`, Calculadora (`aliqEfetivaIbsCbs`), `simples.ts` (DAS + repartição), ingestão + gate | `reforma-transicao.ts` (ISS→ICMS/ISS/PIS-COFINS por natureza), `custoComprador` (crédito INCLUDED hoje), `aliqEfetivaIbsCbs` (aceitar NCM p/ mercadoria — conferir contrato do `calculadora-rtc`) |

### 9.4 Critérios de aceite (testes automatizados; alíquota IBS/CBS **injetada** = 26,5% nos dourados — produção lê da Calculadora)
- **AC-101 Dourado Presumido (comércio).** Compra NF R$ 1.000,00 (ICMS 18% = 180,00; PIS/COFINS 9,25% = 92,50; IPI 0), fornecedor regular; matriz 5% / 2% / 8% / margem 20%; sem tributo não reformado. **HOJE:** crédito ICMS 180 → custo líquido **820,00**; INCLUDED = 18% + 3,65% = 21,65% → preço **1.891,58**; tributos de saída **409,52** (ICMS 340,48 + PIS/COFINS 69,04 — arredondamento POR COMPONENTE, G04; nunca re-arredondar a soma); lucro 378,32. **2033:** base econômica 727,50 → IBS/CBS compra 192,79, crédito cheio → custo líquido **727,50**; preço econômico **1.119,23**; IBS/CBS por fora em **duas linhas** (IBS e CBS separados, como a Calculadora devolve e o catálogo registra; partição do teste 17,7% + 8,8%) = 198,10 + 98,49 = **296,59** (numa linha combinada de 26,5% daria 296,60 — G04, arredondamento por componente); total da nota **1.415,83** (uma divisão exata `custo×(1+Σfora)÷denom`, ADR-PT-006 — por isso a soma das partes exibidas pode diferir R$0,01 do total, exatamente como no Cenário B da v1: 123,08 + 12,31 ≠ 135,38); lucro 223,85; comprador B2B regular: crédito 296,59 → custo líquido **1.119,24**. `keep_unit_profit` (378,32): preço econômico **1.300,96**, total **1.645,72**; lucro exibido 378,31 (comissão/taxa/rateio arredondam por linha — o alvo é atingido na divisão exata). *Conferido ao vivo contra `formarPreco` (07-set): todos os valores acima batem; os dois que a v2 original trazia diferentes (409,53 / 1.645,71) eram erro de arredondamento da spec, não do motor.*
- **AC-102 Dourado Real.** Mesma compra: HOJE crédito 272,50 → custo 727,50; INCLUDED 27,25% → preço 1.927,15. 2033 = idêntico ao AC-101 (custo neutro p/ quem já credita).
- **AC-103 Dourado Simples Anexo I** (fixture de tabela do motor): HOJE sem crédito (custo 1.000,00), INCLUDED = DAS efetivo da faixa. **Por dentro:** 2027/2033 = mesmos números de HOJE (BR/§5.2) + aviso. **Por fora:** DAS − parcela(ICMS+PIS+COFINS) da repartição + IBS/CBS por fora + crédito cheio na compra.
- **AC-104** `regime_item=st`: ICMS-ST é custo e ICMS de saída = 0 hoje; 2033 sem ST. `monofasico`: PIS/COFINS de saída = 0 hoje.
- **AC-105** `mao_de_obra` R$ 300 nunca credita: entra integral em todas as colunas; a memória diz "sem crédito (BR-101)".
- **AC-106** `tributo_nao_reformado` (IRPJ/CSLL 2,28%): valor idêntico em HOJE, 2027, 2033 (BR-103).
- **AC-107** B2C: crédito do comprador 0 em todas as colunas. B2B Simples comprando de vendedor Simples por dentro: crédito × `credito_comprador_frac`.
- **AC-108** `repasse_fornecedor_frac = 0`: compra na reforma = 1.000 × (1+IBS/CBS); memória registra o repasse.
- **AC-109** Override de crédito (hoje ou reforma) vence a derivação e aparece nos avisos + memória.
- **AC-110** Calculadora indisponível num ano → coluna daquele ano em erro com motivo; as outras calculam.
- **AC-111** (1b) NF-e real de compra da ingestão (fixture) vira componentes com `tributos_json` = destacados; dedup XML×SPED do #214 mantido (por tributo, valor MÁXIMO entre fontes); `valor_bruto` da linha = `valor_operacao` + IPI + ICMS-ST destacados (valorBruto inclui os não recuperáveis por fora); `ICMSST` (código da ingestão, sem hífen) mapeia p/ `tributos_json.icms_st`; retenções (IRRF/INSS/CSLL) e `informativo` ficam FORA de tributos_json; ICMS-ST destacado > 0 ⇒ sugestão `regime_item='st'` (cadeia de substituição → revenda sem ICMS próprio, AC-104; editável).
- **AC-112** Caso **real de comércio do Mauro** (DP-7) reproduzido na tela e conferido à mão.
- **AC-113** (1b) Round-trip do snapshot: componente `origem='nfe'` salvo e re-salvo mantém `origem_ref_json` e `operacao_fiscal_id` intactos (a RPC 0322 faz delete+reinsert → o payload DEVE carregar `origem_ref_json`; hoje o TS o descarta e a RPC grava `'{}'`). `origem_ref_json` NÃO entra no `input_hash` (proveniência ≠ input de cálculo).
- **AC-114** (1b) Enviar XML: aceita só NF-e/NFC-e da empresa do caso — empresa DESTINATÁRIA (compra) ou EMITENTE com `tpNF=0` (entrada própria); recusa com mensagem clara NF de venda da empresa e NF de terceiros. Ingestão via RPC determinística (`planejamento_tributario_ingerir_operacoes`): nasce `confirmado`, flip de ótica e dedupe (chave+item) idempotente na RPC, lock B3 respeitado; sem análise editável da empresa → cria via `planejamento_tributario_criar_analise`. XML persistido no bucket + `registrar_documento` (auditável). Parser local (`parseNfeNfce`), anti-XXE, sem N8N/worker.
- Portões: `tsc` 0 · `eslint` 0 · `jest` suíte **completa** · `build` · revisão adversarial (2 lentes) antes do merge.

---

## 10. Sprints seguintes (1 linha cada — detalhar quando chegar)
- **S2 Indústria:** detalhada no **§13** (insumo com crédito IPI; IPI por fora na saída hoje; IS; composição fica p/ a fatia 2b).
- **S3 Serviço:** detalhada no **§14** (ISS INCLUDED gradual; prestador não credita ICMS; Anexos III/IV/V; remove a PrecificacaoSection antiga).
- **S4 Mistas:** detalhada no **§15** (decomposição em parcelas puras; a repartição vem do orçamento, item a item).
- **S5 O número sai da tela:** detalhada no **§16** (export PDF/XLSX do caso + preço hoje/2033/Δ na lista). **Reordenada em 10-set** — o recon provou que o módulo já calcula certo em produção e que SPED e Lote estão travadas por dado inexistente (§16.0).
- **S6 SPED:** custo por `average_period`/`last_purchase` da EFD; confirmação dos créditos. **BLOQUEADA:** o parser lê `COD_ITEM` e descarta, `itens_economicos` tem 0 linhas e nenhuma EFD foi jamais ingerida (§16.0).
- **S7 Lote:** vários produtos por empresa (spec 23 §9–10). **BLOQUEADA:** nenhuma empresa tem 2+ produtos precificados e faltam colunas para 5 dos 7 filtros (§16.0).

---

## 11. Decisões pendentes — validar com o Mauro antes da 1a
| # | Pergunta | Proposta |
|---|---|---|
| **DP-1** | A matriz de crédito **hoje** (§4.1) está certa? (Presumido credita ICMS mas não PIS/COFINS; Real credita ambos; IPI é custo no comércio; ST é custo) | como está |
| **DP-2** | Desoneração da compra com **repasse 100%** como padrão (§4.4)? | sim, parâmetro por caso |
| **DP-3** | **Margem = lucro ÷ preço econômico** (BR-105) e objetivo padrão = manter a margem de hoje? | sim; mostrar também margem s/ total |
| **DP-4** | IRPJ/CSLL **fora** do divisor por padrão, opcional como "tributo não reformado"? | sim |
| **DP-5** | Simples **por dentro** na reforma: carga do DAS preservada (preço não muda)? | sim, parametrizável quando o CGSN publicar |
| **DP-6** | Reusar a permissão `analise.edit` na v1? | sim |
| **DP-7** | **Caso real de comércio** (compra + preço de hoje + matriz) para o AC-112 | Mauro envia |

---

## 12. Critérios de parada (v1 §13 mantidos + novos)
Parar e pedir decisão se: a elegibilidade de crédito não estiver coberta por §4 nem por override · a Calculadora falhar em **todos** os anos (não estimar) · o motor de regimes divergir do §5.1 para o mesmo regime · for preciso hard-code de alíquota de produção · migration destrutiva · o dourado AC-101 não fechar ao centavo.

---

## 13. Sprint 2 — INDÚSTRIA (fabricação) — detalhamento (08-set)

### 13.1 Escopo
- `naturezas = {fabricacao}` (pura; **mistas = S4**). Regimes SIMPLES (**Anexo II**), PRESUMIDO, REAL.
- Componentes ativos: os da 1a **+ `insumo`** (MP/PI/ME consumidos na industrialização). Origem manual + NF-e (picker/Enviar XML da 1b, sugerindo `tipo='insumo'` quando o caso é fabricação).
- **Fora da 2a:** composição/rendimento (`quantidade usada × custo unitário → valorBruto` — fatia 2b; spec 23 §2 só nomeia o modo, o projeto é nosso), cliente industrial creditando IPI (limitação v1 com aviso), ZFM (aviso), IS na base do IBS/CBS (simplificação v1 com aviso quando IS>0).

### 13.2 Matriz do industrial (delta sobre o §4 — o resto é idêntico)
- **Eixo novo:** `ContextoVendedor.naturezas` (do caso). `industrial = naturezas ∋ fabricacao`. O motor passa a **exigir** natureza suportada (fabricacao pura OU revenda pura na v2) — hoje ele calcularia fabricação silenciosamente como comércio (armadilha do recon).
- **Crédito HOJE do industrial, POR TIPO:**
  - `insumo`: ICMS destacado credita (PRESUMIDO e REAL); **IPI destacado credita (PRESUMIDO e REAL — crédito de IPI independe do regime de IR, RIPI art. 226)**; PIS/COFINS destacados creditam SÓ no REAL. SIMPLES: nada (art. 23 LC 123 como na 1a).
  - `mercadoria_revenda` num caso fabricação: **IPI NÃO credita** (IPI só credita sobre insumos da industrialização) — regra conservadora, override humano disponível (BR-104).
  - Demais tipos: exatamente como §4 (mão de obra nunca; BR-101).
- **Reforma/transição do insumo:** compra no ano da coluna (modelo 1a). 2026 ≡ hoje (invariante A1). 2027+: IPI não existe destacado (`ipiVigente`; a base econômica já o remove — §4.4/`pisCofinsIpiSaem`); IBS/CBS creditam pleno; créditos velhos remanescentes (§4.5) seguem {ICMS, PIS/COFINS} — IPI não tem remanescente (zera de uma vez em 2027, LC 214; exceção ZFM = aviso, não modelada).

### 13.3 Saída do industrial
- **HOJE/2026: IPI POR FORA** — linha `IPI` nos sets INDUSTRIA (`OUTSIDE`/`CONDICIONAL`/`fonteAliquota:'input'`), alíquota = `ipi_saida_rate` do caso (input; TIPI por NCM é referência do usuário, não tabela do sistema). Só nas vigências ≤2026 — **o catálogo é a autoridade da estrutura**: a linha some nas vigências 2027+ (não precisa consultar `ipiVigente` na saída). ICMS/PIS-COFINS INCLUDED como no comércio. `CONDICIONAL` porque o crédito do comprador depende de ele ser industrial — **v1 NÃO credita IPI ao comprador** (o ramo hoje do comprador ignora por-fora; aviso na memória).
- **IS (2027+):** linha `IS` nos sets INDUSTRIA vigências ≥2027 (`OUTSIDE`/`NAO_RECUPERAVEL`/`'input'`), alíquota = `is_rate` do caso (0 = não sujeito — a flag `sujeito_is` prometida no §5 foi absorvida pela alíquota). O engine já trata OUTSIDE/NAO_RECUPERAVEL (nunca credita — testado). **Linha OUTSIDE `'input'` com alíquota efetiva 0 é FILTRADA antes do formarPreco** (não incide; sem componente 0,00 de ruído). Simplificação v1: IS não compõe a base do IBS/CBS (aviso quando IS>0).
- **Simples Anexo II:** por dentro = DP-5 (preço não muda + aviso). **Por fora: a segregação ganha a parcela IPI da repartição** (IPI sai do DAS a partir de 2027, padrão PIS/COFINS — corte seco, sem fração gradual), além de ICMS×(1−fracaoIcmsVigente)+PIS+COFINS da 1a. Sem IPI por fora na saída do Simples (não destaca).
- `regimeItemPrevalente` passa a considerar `insumo` além de `mercadoria_revenda` (recon #8).

### 13.4 Persistência e app (recon S2 — pontos exatos)
- **Migration A2 (DDL+RPC):** `precificacao_casos` += `ipi_saida_rate numeric(18,10) not null default 0`, `is_rate numeric(18,10) not null default 0` + CHECK de frações estendido + **recriar `salvar_caso`** (INSERT/UPDATE são listas literais — campo extra no jsonb é descartado em silêncio). **Migration B2 (seed):** família `PRECIFICACAO-TRIBUTOS-INDUSTRIA-{SIMPLES|PRESUMIDO|REAL}` no molde da 0323 (7 vigências; + linha IPI ≤2026 no PRESUMIDO/REAL; + linha IS ≥2027 nos três; DAS no SIMPLES). Numeração provável 0324/0325 — **reconferir o ledger ao abrir o PR** (prefixo não é único).
- **Seleção do set:** `codigoCatalogoIndustria(regime)` ao lado de `codigoCatalogoComercio` e o ponto de decisão por natureza em `precificacao-run.ts` (~:569). `colunas.ts` injeta `dinamicas.IPI`/`dinamicas.IS`.
- **Propagação:** SELECT_CASO, CasoRow/DTO, row→motor, **input_hash (allowlist — os 2 campos novos ENTRAM)**, zod (`percentualStr`), payload, form (bloco do ICMS de saída).
- **Destravar fabricação:** remover o refine da validation (~:178-185), o `bloqueada` da UI (CasoEditor ~:449), mover `insumo` de TIPOS_FUTUROS p/ ativo, NovoCasoForm com escolha de natureza; **atualizar o teste-guarda** `s-precificacao-1a-app` (~:133-135) — ele quebra de propósito.

### 13.5 Fatias
- **2a — Indústria manual + NF-e (3-4 dias):** tudo acima; picker sugere `insumo`; dourados AC-201.. derivados do motor real (molde 1a) e selados pela lente fiscal.
- **2b — Composição/rendimento:** `quantidade usada por unidade × custo unitário` → valorBruto (projeto próprio; muda a semântica de `quantidade` e o input_hash — hoje informativa).

### 13.6 Critérios de aceite (2a)
- **AC-201 Dourado Presumido industrial.** Insumo NF R$ 1.000,00 (ICMS 18% = 180,00; IPI 10% por fora = 100,00 → pago 1.100,00; PIS/COFINS destacados do fornecedor), matriz 5/2/8/margem 20%, `ipi_saida_rate` 10%. HOJE: credita ICMS 180 **+ IPI 100** → custo líquido **820,00** (mesmo 820 do AC-101 — o IPI pago volta como crédito); INCLUDED 21,65% igual comércio; **IPI de saída por fora** = 10% × preço econômico, total da nota = preço + IPI; memória mostra o crédito de IPI com a regra. 2033: idêntico ao AC-101 (custo neutro p/ quem credita; sem IPI, sem IS quando is_rate=0). *(valores exatos de preço/nota conferidos ao vivo contra `formarPreco` na implementação, como na 1a.)*
- **AC-202 Real industrial.** Mesmo insumo: credita ICMS + IPI + PIS/COFINS destacados; custo < 820; 2033 = AC-101 2033.
- **AC-203 Simples Anexo II.** Por dentro: colunas ≡ hoje + aviso. Por fora: DAS − parcela(ICMS gradual + PIS + COFINS **+ IPI a partir de 2027**) + IBS/CBS por fora + crédito pleno na compra.
- **AC-204 IS.** `is_rate` 8%: colunas 2027+ ganham linha IS por fora não creditável + aviso de base simplificada; comprador não credita IS; `is_rate` 0 → nenhuma linha IS (filtro efetiva-0).
- **AC-205 mercadoria_revenda em caso fabricação NÃO credita IPI** (memória explica; override disponível).
- **AC-206 Natureza não suportada** (mistas/serviço) → erro claro do motor, não cálculo silencioso de comércio.
- **AC-207 Picker da 1b em caso fabricação sugere `tipo='insumo'`** (chip/select editável).
- **AC-208 Round-trip + hash:** campos novos entram no input_hash; caso da 1a re-salvo sem mexer em nada mantém hash (defaults 0 não mudam resultado de comércio).
- **AC-209 Caso real de indústria do Mauro** (DP-S2 — ele envia) reproduzido na tela.
- Portões: os mesmos do §9.4 (suíte completa, tsc, eslint, build, revisão adversarial 2 lentes).

---

## 14. Sprint 3 — SERVIÇO (prestação) — detalhamento (08-set, pós-recon)

### 14.1 Escopo e o que o recon selou
- `naturezas = {servico}` (pura; mistas = S4). Regimes SIMPLES (**Anexos III/IV/V** — anexo é INPUT do usuário; ligação com a RPC do Fator R 0189 = fatia futura), PRESUMIDO, REAL. Componentes ativos: todos da 2a **+ `servico_tomado`** (destravado na UI — o motor já o tem em TIPOS_COM_CREDITO_POTENCIAL).
- **A S3 NÃO usa `precificarServico`** (solver v1 sem matriz comercial/catálogo/Simples): ISS vira mais uma linha `INCLUDED/'input'` no `formarPreco`, exatamente como o ICMS — e **`fracaoIcmsVigente` delega em `fracaoIssVigente`** (uma tabela só; a rampa 2029-32 já está testada no caminho quente). Calculadora RTC: ZERO mudança (`OperacaoServico` já é o tipo; `nbs`/`municipio_ibge`/`cclasstrib`/`cst_ibscbs` já existem no caso e fora do hash o `nbs`).
- **Fora da v1:** ISS retido pelo tomador (retenção = fluxo de caixa, não custo); CPP do Anexo IV por fora do DAS no preço (aviso quando anexo IV); Fator R automático.

### 14.2 Matriz do prestador (delta sobre §4/§13.2)
- **Eixo vira TRI-ESTADO** (`revenda | fabricacao | servico` puras; resto = NATUREZA_NAO_SUPORTADA, AC-206 mantido).
- **Prestador puro NÃO credita ICMS nem IPI em NENHUM tipo** (não é contribuinte de ICMS/IPI — sem saída tributada por eles, não há débito a compensar); o destacado fica no custo com memória explicando + **override BR-104 disponível** (simétrico ao AC-205). **[DP-S3 — validar com Mauro: proposta conservadora]**
- **PIS/COFINS destacados creditam SÓ no REAL** (Lei 10.833 art. 3º — insumos e serviços tomados da prestação), como já é. SIMPLES: nada (LC 123 art. 23). `mao_de_obra` (BR-101) e reforma (§4.2, elegibilidade neutra a natureza) **já estão certos — zero mudança**. ISS destacado em compra NUNCA credita (cumulativo) — `TributosDestacados` corretamente não tem `iss`; fica no valorBruto.
- Transição A1: herda automático (remanescente ICMS = 0 p/ servico porque a matriz não o credita; PIS/COFINS 2026 no REAL).

### 14.3 Saída do prestador
- **ISS INCLUDED** (`iss_saida_rate` do caso — alíquota municipal 2-5%, input como o ICMS) na estrutura dos sets SERVICO: v1 2026 = ISS + PISCOFINS; 2027-28 = ISS + IS + IBS/CBS; 2029-32 = ISS com `fatorVigencia` 0.9/0.8/0.7/0.6 (conteúdo da 0287, que já era serviço PRESUMIDO/REAL) + IS + IBS/CBS; 2033 = IS + IBS/CBS. A linha **IS ≥2027 fica TAMBÉM nos sets SERVICO** (o Seletivo alcança serviços específicos, ex.: apostas/prognósticos — `is_rate` 0 = não sujeito, linha filtrada; simetria com a 0325, custo zero). SIMPLES: DAS em todas as vigências + IS ≥2027 + IBS/CBS ≥2027 (molde 0325).
- **Simples por fora**: a segregação ganha `parcelaIss × (1 − fracaoIssVigente(ano))` — **fração ADCT gradual** (≠ corte seco do IPI; molde estrutural do `parcelaIpi`). Teto ISS 5%/rateio da 5ª faixa e sublimite (ICMS **e ISS** fora do DAS) já vivem no motor de regimes. Anexo IV: aviso "CPP fora do DAS não entra no preço (v1)".
- Comprador §5.5: **zero mudança** — ISS não credita por construção (sem linha ICMS ⇒ crédito hoje 0; IBS/CBS reforma já cobre).

### 14.4 Migração da seção antiga (paridade)
`PrecificacaoSection` é **efêmera** (nada persistido; só keep_margin; sem créditos de entrada; sem Simples). A S3 **REMOVE** `PrecificacaoSection.tsx` + `precificacao-actions.ts` + uso em `[analiseId]/page.tsx` e deixa no lugar um aviso-link de uma linha ("Precificação agora em /precificacao"). Paridade coberta: custo/preço de hoje/ISS%/PIS-COFINS (fonte única, melhor)/b2b-b2c/crédito %/município-cClassTrib-CST/margem preservada (keep_margin_percent)/ano-teste 2026/ano indisponível com motivo/8 anos (transição expandível). Ganhos automáticos: créditos de entrada, matriz comercial, 3 objetivos, memória, persistência+hash, NF-e como fonte, Simples serviço.

### 14.5 Infra e app
- **Migration A3 (0326 provável — reconferir prefixo):** `iss_saida_rate numeric(18,10) not null default 0` + CHECK de frações + **recriar `salvar_caso`** (3ª recriação, molde 0324 com teste-jóia de igualdade). **Seed B3 (0327):** família `PRECIFICACAO-TRIBUTOS-SERVICO-{SIMPLES,PRESUMIDO,REAL}` no molde 0323/0325 (PRESUMIDO/REAL = conteúdo da 0287 + IS ≥2027; SIMPLES novo). A 0287 fica como está (sets publicados imutáveis; a seção antiga que a usava sai).
- App: `issSaida` nos 5 pontos do molde `ipi_saida_rate` (**entra no input_hash**); `codigoCatalogoServico` + seleção **3 vias** por natureza (quebra de propósito o teste-guarda da 2a-app:123); destravar `servico` (zod refine tri-puro, checkbox, NovoCasoForm 3ª opção sugerindo Anexo III com nota de Fator R, `servico_tomado` ativo, linha inicial `mao_de_obra`); bloco "ISS de saída (%)" só com servico marcado; `dinamicas.ISS` nos 2 pontos de colunas; `parcelaIss` na repartição; engine `preco-operacao-3a`.

### 14.6 Critérios de aceite (3a)
- **AC-301 Dourado Presumido serviço.** mão de obra 300 + insumo 200 (ICMS 36 destacado) + serviço tomado 100; ISS 5%; matriz 5/2/8/margem 20. HOJE: **nada credita** (custo 600 — ICMS 36 no custo com memória "prestador não credita ICMS" + override disponível); INCLUDED = ISS 5% + PIS/COFINS 3,65%. 2029-2032: ISS × 0,9/0,8/0,7/0,6 (linha do catálogo, rampa automática). 2033: só IBS/CBS + crédito pleno das entradas. *(valores exatos derivados do motor na implementação, molde 1a/2a.)*
- **AC-302 Real serviço.** Credita SÓ PIS/COFINS destacados (insumo + serviço tomado); ICMS segue custo; override BR-104 força ICMS quando o humano decidir.
- **AC-303 Simples Anexo III por fora.** DAS − parcela ISS × (1−fracaoIssVigente) gradual 2029-32 − PIS/COFINS (2027) + IBS/CBS por fora; por dentro = DP-5. Anexo V idem com repartição própria; **Anexo IV → aviso CPP**.
- **AC-304 Teto ISS 5ª faixa** (III/IV): guarda do motor de regimes respeitada na precificação (fixture da 5ª faixa).
- **AC-305 Natureza servico destrava e o resto continua:** comércio/indústria intactos (regressão); mistas seguem AC-206.
- **AC-306 Seção antiga removida** com aviso-link; nenhuma referência morta (grep PrecificacaoSection = 0 fora de docs/históricos).
- **AC-307 Round-trip/hash:** `iss_saida_rate` no hash; casos 1a/2a re-salvos mantêm comportamento (default 0).
- **AC-308 Caso real de serviço do Mauro** (ele envia) na tela.
- **AC-309 Sublimite no SERVIÇO** (LC 123 art. 13-A): acima do sublimite quem sai do DAS e volta ao preço é o **ISS** (linha sintética INCLUDED com `iss_saida_rate`, × `fracaoIssVigente(ano)` na transição, nada em 2033) — **não** o ICMS; aviso próprio. Comércio/indústria seguem com a linha de ICMS e o aviso antigo (regressão selada).
- **AC-310 Regime do item da COMPRA não contamina a RECEITA de serviço:** insumo marcado `st`/`monofasico` num caso de serviço NÃO zera ICMS/PIS/COFINS de saída nem segrega o DAS (a segregação da LC 123 art. 18 §4-A e o monofásico setorial são de receita de MERCADORIA) — a marcação segue valendo no crédito da compra, e um aviso informa que não alcançou a receita.
- **AC-311 IS não mata o crédito embutido:** vendedor Simples **por dentro** com `is_rate` > 0 → comprador B2B credita a fração embutida de IBS/CBS (LC 214 art. 41) igual ao caso sem IS. Vale p/ indústria e serviço.
- **AC-312 Campos de saída por natureza na tela:** ICMS só fora de serviço (e não viaja no payload em caso de serviço — nem para o `input_hash`); IS disponível em fabricação **e** serviço (o seed 0327 semeia a linha p/ os 3 regimes de serviço); IPI só em fabricação.

### 14.7 Revisão adversarial (09-set) — o que ela mudou
Cinco lentes independentes + refutação tripla: **26 achados brutos → 15 confirmados** (7 ALTA, 6 MÉDIA, 2 BAIXA), 11 mortos. As 7 ALTA convergiram em **dois defeitos reais**, corrigidos antes do PR e virados AC-309/AC-310 acima:
1. **Sublimite devolvia ICMS num caso de serviço** — o ISS saía do DAS (a 6ª faixa zera `parcelaIss`) e não voltava ao preço: preço ~10% abaixo, ISS saindo do lucro. Agravante: o campo "ICMS de saída" ficava visível/ativo em serviço, podendo virar ICMS fantasma (+54%).
2. **Insumo `monofasico` zerava o PIS/COFINS da receita de serviço** — efeito colateral de a S3 ter destravado `insumo` para serviço enquanto `regimeItemPrevalente` derivava o regime da SAÍDA das linhas de entrada.

Também corrigidos: **IS por fora matava o crédito embutido** do comprador no Simples por dentro (`else if` que o ramo do por-fora roubava — AC-311; muda o número da 2a nessa combinação, com **zero casos afetados em produção**, verificado por consulta); IS indisponível na tela para serviço; dica do ISS no Simples; um teste-guarda que virara dupla negativa; e duas asserções dos checks SQL que passavam com a chave ausente (`NULL <> 'x'` é NULL, não `true`).

**DP-S3 (decisão do Mauro, pendente):** o Lucro Real é calculado como **não-cumulativo** (9,25% na saída, crédito nas entradas), mas o **art. 10 da Lei 10.833** mantém cumulativas (3,65%, sem crédito) várias receitas de serviço — telecom, saúde, educação, TI, call center, hotelaria, construção por empreitada. O enquadramento não é dedutível do que o caso informa; a v1 **declara a premissa num aviso** em todo caso serviço+REAL. Se o Mauro quiser precificar esses setores corretamente, entra um campo `pis_cofins_cumulativo` (com o crédito de entrada desligado junto) numa fatia própria.
- Portões: os mesmos do §9.4.

---

## 15. Sprint 4 — OPERAÇÕES MISTAS — detalhamento (09-set; síntese de 3 desenhos concorrentes + painel de 3 juízes)

### 15.0 A tese (convergência independente das 3 propostas)
**Uma operação mista não é um caso "de natureza mista": são N operações PURAS vendidas na mesma nota.** O motor profundo não muda — nem `formarPreco`, nem `custo-liquido.ts`, nem `colunas.ts`, nem as 3 famílias de catálogo. A S4 acrescenta **um decompositor antes** e **um somador depois**: cada parcela vira um `CasoPrecificacao` de natureza PURA e roda o pipeline que já está em produção. `resolverEixo` deixa de ser o limite do produto e passa a ser a **guarda que prova que a decomposição aconteceu** (natureza mista chegando ao motor = bug, não caso de uso).

**A contraprova que fecha a questão** (Presumido, {revenda, servico}, custos líquidos 10.000 + 2.000, ICMS 18%, ISS 5%, PIS/COFINS 3,65%, matriz 5/2/8 + margem 20%, objetivo keep_margin_percent):

| | repartido (correto) | divisor único (achatado) |
|---|---|---|
| Preço econômico | 23.068,05 + 3.549,25 = **26.617,30** | **31.290,74** |
| Erro | — | **+4.673,44 = +17,56%** |
| Patologia | — | ICMS 5.632,33 incidindo sobre a parcela de SERVIÇO e ISS 1.564,54 sobre a MERCADORIA (bitributação), com a margem exibindo "20%" sobre uma carga que não existe |

Margem consolidada do repartido = 5.323,47 ÷ 26.617,30 = **20,0000%** — a mesma margem em cada parcela é, por definição, a do agregado; a soma fecha sem conta extra. Denominadores: mercadoria 1 − 0,35 − (0,18 + 0,0365) = **0,4335**; serviço 1 − 0,35 − (0,05 + 0,0365) = **0,5635**.

### 15.1 O que a definição do Mauro sela
> *"São itens separados lançados no orçamento, na proposta e na execução. Então não é só uma escolha fiscal. Isso ocorre de verdade. Dentro das compras acontece o mesmo processo, existe a definição do que será adquirido para cada atividade. Isso vai no contábil principalmente."*

| Ele disse | Impõe | Mata |
|---|---|---|
| itens separados no orçamento/proposta | o caso ganha **linhas de RECEITA** (parcelas), em R$ | pedir "% de serviço" |
| "não é só escolha fiscal — ocorre de verdade" | a repartição é **dado**, não derivação | ratear receita pelo custo |
| definição do que se adquire por atividade | `natureza_destino` é **dado de negócio** | inventar destinação na tela |
| "vai no contábil… outros documentos" | **origem/vínculo** por parcela, pronto p/ orçamento e contábil | fechar o modelo em NF-e |

**Correção eliminatória apontada pelo painel:** entregar só `keep_margin_percent` faria a repartição da RECEITA ser função determinística da repartição do CUSTO — exatamente o que a definição proíbe. Por isso **a fatia 4a já entrega `keep_price` com preço por parcela** (o contador transcreve os itens da proposta). `keep_margin_percent` continua como projeção.

### 15.2 Classificar ANTES de repartir (enxerto das outras duas propostas)
Mista **não implica** repartir. A separação de bases só é lícita quando a operação de fato tem duas: serviço da lista da LC 116 **com ressalva** ("exceto o fornecimento de mercadorias" — subitens 7.02, 7.05, 14.01, 14.03, 17.11 e afins). Fora disso: serviço da lista **sem** ressalva → ISS sobre o total (caso PURO de serviço); serviço **fora** da lista → ICMS sobre o total (caso PURO de mercadoria, com a instalação como despesa acessória — LC 87 art. 13 §1º II).

**O sistema não classifica: ele pergunta e avisa.** Campo `enquadramento_misto` no caso, **sem default**, obrigatório quando as naturezas misturam serviço com revenda/fabricacao, validado na RPC (`ENQUADRAMENTO_OBRIGATORIO`), com 4 desfechos: `bases_separadas_lc116_ressalva` · `contratos_autonomos` · `icms_total` · `iss_total`. Os dois últimos **colapsam o caso numa natureza pura** (o custo da outra parcela é absorvido) e a memória registra o enquadramento + o subitem informado — é a defesa em fiscalização.

### 15.3 Modelo de dados
- **`precificacao_componentes.natureza_destino`** (existe desde a 0322 e nunca chegou ao motor) vira a chave de partição, com 3 estados: cardinalidade 1 = **apropriação direta** (Lei 10.833 art. 3º §8º I); ≥2 = **custo comum**, rateado; ausente/vazia = a RPC já coalesce para as naturezas do caso ⇒ comum (default seguro: nunca atribui custo silenciosamente a uma parcela só). Falta **uma linha** em `precificacao-run.ts` (`mapearComponentes`) e o campo `naturezaDestino` no `Componente`.
- **`precificacao_parcelas` (migration nova):** a parcela é o **ITEM do orçamento**, não a natureza — `unique(caso_id, natureza)` foi **rejeitado** pelo painel (petrifica teto de 3, contradiz "teremos de tudo" e a LC 214 art. 7º, que exige especificação por *fornecimento*). Chave `(caso_id, ordem)`. Colunas: `natureza` (pura), `descricao`, `preco_hoje numeric(18,2)`, `lucro_alvo numeric(18,2)`, `icms_saida_rate`/`iss_saida_rate`/`ipi_saida_rate`/`is_rate` **por parcela** (duas mercadorias com NCM/ST diferentes são duas parcelas com alíquotas próprias — falha grave da vencedora, corrigida), `simples_anexo` (LC 123 art. 18 §4º), `lc116_subitem`, `origem` (`manual|orcamento|contabil`), `origem_ref_json` (gancho do nº da proposta / centro de custo — item 4 do Mauro), `observacao`.
- **`preco_hoje` e `lucro_alvo` do CASO viram derivados** (Σ das parcelas, na RPC, **sempre que há itens**): dissolve por construção o "e se não fechar 100%" — não há dois números a conciliar, logo não há tolerância nem regra de sobra. Derivam só quando TODO item tem o valor (`sum()` ignora NULL; total parcial não é total ⇒ NULL).
- **RPC `salvar_caso` recriada (4ª vez), assinatura INALTERADA**: parcelas viajam em `p_caso->'parcelas'`. Códigos novos: `PARCELA_INVALIDA`, `PARCELA_SEM_PRECO`, `PARCELA_SEM_LUCRO`, `ENQUADRAMENTO_OBRIGATORIO`, `NATUREZA_SEM_PARCELA`.

### 15.4 Motor: decompor, rodar puro, somar
- `casoDaParcela(caso, parcela)` normaliza a parcela num `CasoPrecificacao` de natureza pura (naturezas `[p.natureza]`, alíquotas e anexo da parcela) — com isso `ehServico`, `prevalenteDeSaida`, `segregarSimples`, `sublimiteDoEixo`, `dasPorFora`, `filtrarOutsideInputZero` e a escolha de família do catálogo funcionam **sem uma linha nova**.
- **Custos por parcela:** diretos por `natureza_destino`; comuns fatiados em **sub-linhas virtuais**, com a matriz de crédito rodando sob o eixo de cada fatia (insumo partido fabricação/serviço credita ICMS só na fatia de fabricação — LC 87 art. 20 §3º e art. 21). `ratearMoney(valor, pesos)` por **maior resto**, Σ das partes = valor exato, empate no menor índice; tributos destacados da linha (icms, icmsSt, pis, cofins, ipi) rateados pelos **mesmos pesos** — o crédito segue o custo. Critério: apropriação direta sempre que possível (§8º I); na impossibilidade, proporcional à **receita bruta** de cada parcela (§8º II — *a vencedora citava esse inciso para rateio por custo, o que é errado; corrigido aqui*).
- **Consolidação:** soma por grandeza, sem re-arredondar (G04). Ruído de ±R$ 0,01 entre "Σ das parcelas" e "rodada única" é **correto** e já é convenção do repo (IBS+CBS em duas linhas, Cenário B).
- **IRPJ/CSLL presumido por atividade** (8% mercadoria × 32% serviço — Lei 9.249 art. 15 §2º) sai **de graça**: duas linhas `tributo_nao_reformado` com `natureza_destino` diferente.

### 15.5 A reforma — a repartição vale R$ 4.673 hoje e R$ 0 em 2033
Em 2033 (alíquota uniforme, IBS/CBS por fora) repartir e achatar dão **o mesmo preço ao centavo** (18.461,54; total 23.353,84; crédito do comprador 4.892,30 integral). Mas a repartição **não some do direito**: LC 214 art. 7º exige especificar cada fornecimento quando os tratamentos diferem (§1º), sob pena de **arbitramento** (art. 13); o **local da operação** (art. 11 — bem móvel na entrega, serviço sobre imóvel no local do imóvel) decide **qual município arrecada**; classificações distintas trazem alíquotas efetivas distintas da Calculadora. Na transição 2029-2032 as **duas réguas rodam juntas de graça** — ADCT 128 no ICMS da parcela de mercadoria, ADCT 129 no ISS da de serviço, cada uma com o `fatorVigencia` da sua família e a sua `ruleVersion`. **Essa tabela é a tela que vende o produto.**

### 15.6 Simples misto
Segregação por anexo (LC 123 art. 18 §4º) sai natural: cada parcela roda com o seu `simples_anexo`. **Aviso obrigatório** (insight do painel, alto valor e custo zero): a **RBT12 é única** (§1º-A) — acrescentar receita de serviço a um comércio empurra a faixa e **encarece também o DAS da mercadoria**. Limitação declarada: `sublimiteDoEixo` devolve hoje um único tributo, então empresa que estoure o sublimite com receita de mercadoria **e** de serviço não é expressável — **aviso explícito**, correção em fatia própria.

### 15.7 Fatias
- **4a — mista manual ponta a ponta:** parcelas (item, natureza, preço, alíquotas próprias), `enquadramento_misto`, decompositor + somador, `natureza_destino` chegando ao motor com rateio dos comuns, `keep_price` **e** `keep_margin_percent`, memória por parcela + consolidada, tela com as colunas por parcela e o total.
- **4b — origem dos dados:** `origem`/`origem_ref_json` alimentados pelo orçamento/proposta e pela apropriação contábil (a fonte que o Mauro nomeou), reusando o padrão da 1b.

### 15.8 Critérios de aceite (4a)
- **AC-401 Dourado misto Presumido** (§15.0): 23.068,05 + 3.549,25 = **26.617,30**, margem consolidada 20,0000%, ICMS só na mercadoria e ISS só no serviço.
- **AC-402 Contraprova do divisor único:** teste provando que achatar daria 31.290,74 (+17,56%) — o erro que o desenho evita.
- **AC-403 `keep_price` com itens da proposta:** total fixo; mudar a repartição informada muda as colunas (mais ICMS / menos ISS / mais crédito ao cliente) sem mudar o total.
- **AC-404 2033 neutro:** repartido ≡ achatado ao centavo; crédito do comprador integral.
- **AC-405 Transição:** ICMS ×0,9..0,6 (ADCT 128) e ISS ×0,9..0,6 (ADCT 129) **na mesma coluna**, cada um na sua parcela e `ruleVersion`.
- **AC-406 Enquadramento:** sem `enquadramento_misto` a RPC recusa; `icms_total`/`iss_total` colapsam para caso puro com memória citando o subitem.
- **AC-407 Custo comum:** rateio por maior resto com Σ exata; crédito segue o custo; insumo comum credita ICMS só na fatia de mercadoria.
- **AC-408 IRPJ/CSLL por atividade:** 8%/32% em duas linhas `tributo_nao_reformado`, sem código novo no motor.
- **AC-409 Simples misto:** anexos distintos por parcela + aviso da RBT12 única.
- **AC-410 REGRESSÃO:** os 3 casos puros (comércio, indústria, serviço) em produção — números e memórias **idênticos**.
- **AC-411 Caso real misto do Mauro** (ele envia).

### 15.9 Fora da v1 — com aviso explícito, nunca silêncio
Retenções (ISS retido na fonte — LC 116 art. 6º; IRRF/CSRF — Lei 10.833 art. 30 / IN RFB 1234) **não são tratadas em lugar nenhum do módulo**, e a mista as torna frequentes → aviso + fatia futura. Sublimite duplo (§15.6). Parcela com múltiplos municípios. DP-S3 (PIS/COFINS cumulativo) segue pendente e agora alcança também a parcela de serviço da mista.

### 15.10 Bug latente encontrado pelo painel (corrigir na 4a)
`CasoEditor.tsx` zera `icms_saida` quando a natureza inclui serviço (`icms_saida: ehServico ? '0' : ...`, herdado da S3). Num caso `{revenda, servico}` isso **zeraria o ICMS da parcela de mercadoria**. O gate correto é `ehMercadoria = naturezas.includes('revenda') || naturezas.includes('fabricacao')`.

### 15.11 O CONTRATO ENTRE CAMADAS (09-set — o que duas rodadas de 3 agentes erraram)
As duas primeiras rodadas da 4a falharam do mesmo jeito: **cada camada correta contra o que ELA acreditava, e o contrato quebrado na costura** — portões verdes, produto errado. Estas 5 decisões valem **idênticas** em SQL (0328), motor (`mistas.ts`/`colunas.ts`) e app (`validation.ts`/`precificacao-run.ts`/`queries.ts`/`CasoEditor.tsx`). Mudar qualquer uma sem mudar as 5 camadas juntas é reabrir a família de bugs.

| # | Decisão | Como se lê em cada camada |
|---|---|---|
| **D1** | **Ausência ≠ zero.** Alíquota/anexo/lucro em branco na parcela **herda o do caso**; `0` é **isenção explícita**. | Colunas NULLABLE **sem default**; a RPC **não** coalesce; `mapearParcelas` devolve campo AUSENTE; a herança acontece **uma vez só**, em `casoDaParcela`. Dourado do §15.0 com itens nus = **26.617,30** (com `0` explícito = 19.559,90). |
| **D2** | **Enquadramento só quando serviço encontra mercadoria** — e medido pelas naturezas **DOS ITENS**. | Motor: exige, e **IGNORA com aviso** fora do domínio (nunca colapsa um `{revenda, fabricacao}`: 29.147,08, não 29.988,47). zod: **recusa** o valor órfão. RPC: **anula** (`v_enq := null`). Tela: nem oferece o campo. |
| **D3** | **Lucro-alvo é por ITEM**, simétrico ao preço. | RPC: `PARCELA_SEM_LUCRO` no molde do `PARCELA_SEM_PRECO` + `lucro_alvo` do caso derivado da Σ. zod: issue **no item** (o do caso só existe sem itens). Motor: `parcela.lucroAlvo ?? caso.lucroAlvo` vira só rede — sem ela, **cada item perseguia o total** (2× o alvo, preço ~N× inflado, sem erro). |
| **D4** | **Decompõe quando HÁ ITENS** — nunca "2+ naturezas". | Motor/run: `temItensDeOrcamento`. RPC: `jsonb_array_length(v_parcelas) > 0`. zod/tela: `parcelas.length > 0`, com a seção "Itens do orçamento" **sempre disponível** (lista vazia = caso puro, byte a byte). É o que torna alcançável o cenário da §15.3: duas mercadorias de NCM/ST diferentes, cada uma com a sua alíquota. |
| **D5** | **Falha de leitura das parcelas não degrada em silêncio.** | Cálculo (`carregarCaso`) e tela (`getCasoDetalhe`) **lançam**. Abrir o caso misto sem itens faria o `delete+insert` da RPC **apagar as parcelas** no primeiro "Salvar" — o caso voltaria ao preço achatado (+17,56%) sem erro na tela. |

Corolários: a RPC **responde** `{ok:false}` a payload podre (texto não numérico na parcela = `PARCELA_INVALIDA`, nunca 22P02 cru, e nunca depois do delete); os avisos da **mistura** (RBT12 única, retenções) seguem `ehMistoDeFato` (2+ naturezas entre os itens), não a mera existência de itens.

---

## 16. Sprint 5 — O NÚMERO SAI DA TELA (export + lista) — detalhamento (10-set; síntese de 3 desenhos concorrentes + painel de 3 juízes)

### 16.0 Por que esta sprint, e não a "S5 SPED" do §10
O recon de 10-set foi ao **conteúdo** do snapshot em produção, não às contagens. O caso Presumido/revenda tem **9 colunas `ok`, zero erro**: custo líquido 100,00 → preço econômico hoje 291,12 → 2027 263,16 → 2033 181,82, total da nota 291,12 → 285,53 → 230,91. Motor + catálogo + Calculadora oficial viva + snapshot funcionaram juntos, 4 vezes, em produção. **O gargalo não é fonte de custo, nem volume, nem parcela: é que esse número não tem por onde sair.** `grep jspdf|exceljs|Content-Disposition|window.print` no módulo = **zero**; `listarCasos` seleciona id/nome/naturezas/status — nenhum preço.

E as três candidatas do §10 estão travadas por **dado inexistente**, não por código:
- **S5 SPED:** `sped.ts:187/200` lê `COD_ITEM` e **descarta**; `DESCR_ITEM`/`UNID` nunca são lidos; `itens_economicos` = 0 linhas e nenhuma RPC a povoa; **zero** arquivo SPED jamais ingerido. Sem chave de produto não existe "média do período" — só NCM, que agrupa produtos distintos.
- **S6 Lote:** 2 casos em 2 empresas — nenhuma com 2+ produtos; faltam colunas para 5 dos 7 filtros do §9 da spec 23; 7 POSTs sem cache por caso.
- **4b Orçamento:** não existe **nenhuma** tabela de item de venda do cliente (o schema `orcamentos` é o gerador de honorários do próprio escritório).

⇒ §10 reordenado: **S5 passa a ser esta sprint**; SPED e Lote descem, cada uma com o seu bloqueio nomeado.

### 16.1 A tese
**O papel é o snapshot, byte a byte o que a tela mostra — nada é recalculado.** Recalcular dispararia 7 POSTs à Calculadora por caso (sem cache, contra um piloto cujo WAF responde 200 + `text/html`, e `calculadora-rtc.ts:26` só testa `r.ok`) e produziria um número que pode divergir da tela que o cliente está olhando.

**Dois públicos, um endpoint.** `?formato=pdf|xlsx` no molde da casa. O **PDF é peça de CLIENTE**: A4 retrato, sem jargão de repositório (nada de `BR-104`, `DP-8`, `§4.3`, `keep_margin_percent`, fração crua). O **XLSX é anexo do CONTADOR**: 9 anos, `regras[].ruleVersion`, `custo.componentes[]` crédito a crédito e a memória inteira — o rastro que a tela nunca mostrou.

### 16.2 A ESPINHA — o contrato único (`_lib/resultado-linhas.ts`)
A tabela de resultado vive hoje dentro de `CasoEditor.tsx` (client, 1975 linhas) como `LinhaResultado[]`, com `render: (c) => React.ReactNode`. Reimplementá-la no exportador é reproduzir **exatamente** o modo de falha do §15.11: contrato quebrado na costura, tela dizendo um número e o papel dizendo outro. Ela é extraída para um módulo **puro** (sem `'use client'`, sem `'server-only'`, sem JSX), consumido pelos três.

```ts
export type Glifo = 'menos' | 'seta' | 'delta'          // SÓ o que a WinAnsi não cobre: − → Δ
export const GLIFO_TELA  = { menos: '−', seta: '→', delta: 'Δ' }
export const GLIFO_ASCII = { menos: '-', seta: '>', delta: 'Delta' }
export interface CelulaResultado {
  valor: string             // já formatado pt-BR; '—' quando a grandeza não existe na coluna
  glifo?: Glifo             // símbolo que PRECEDE o valor
  sufixo?: string           // mesma linha do valor (ex.: '(17,00%)')
  detalhe?: string[]        // sublinhas (a quebra dos créditos por tributo)
}
export interface LinhaResultado {
  key: string
  rotulo: string            // TEXTO PURO — acento sim (WinAnsi cobre), símbolo fora do cp1252 NUNCA
  glifo?: Glifo
  enfase?: 'media' | 'forte' | 'total' | 'secundaria'
  separador?: boolean
  celula: (c: ColunaDTO) => CelulaResultado
}
export function montarLinhasResultado(colunas: ColunaDTO[]): LinhaResultado[]
```
`=` e `+` ficam **literais no rótulo** porque são cp1252; o `glifo` existe só para o que a fonte não cobre (`−` U+2212, `→` U+2192, `Δ` U+0394).

Cinco decisões que **valem idênticas** nas quatro camadas (tela · PDF · XLSX · testes):

| # | Decisão | Como se lê |
|---|---|---|
| **E1** | **A célula é `{valor, detalhe?}`, nunca uma string.** | A tela renderiza hoje a pilha de créditos por tributo (`CasoEditor.tsx:1649-1653`) e o `(17,00%)` em cinza ao lado de cada tributo (:1681, :1711). Um contrato de string **regride a tela em produção**. `detalhe` é `string[]` porque crédito são N tributos. |
| **E2** | **Símbolo fora do cp1252 morre na espinha, por campo semântico — não por `sed` no exportador.** | Os rótulos de hoje têm U+2212, U+2192 (13×), U+0394, U+03A3, U+2260; a helvetica embutida do jsPDF só cobre WinAnsi. O rótulo passa a existir em **um lugar só**, em texto puro, e o `glifo` é mapeado por consumidor. **A aparência da tela não muda.** |
| **E3** | **Colunas casadas por `ColunaDTO.ano`, nunca por índice do array.** | Acesso posicional a um snapshot é a fragilidade que esta frente já pagou duas vezes. |
| **E4** | **Coluna ausente ou com `erro:true` sai `—` + `motivo`, jamais R$ 0,00** (§15.11 D1). | O `rowSpan` do AC-110 (`CasoEditor.tsx:1791-1805`) é **layout** e fica em cada consumidor; a espinha só sinaliza a coluna em erro. |
| **E5** | **`deltaPct` e `unicos` sobem junto** (hoje em `CasoEditor.tsx:72` e :80). | Tela, PDF, XLSX e lista precisam do mesmo arredondamento — quatro implementações divergem no primeiro centavo. Os códigos de tributo são **dinâmicos** (`unicos(semErro.flatMap(...))`): o Simples devolve `DAS`, o Presumido devolve ICMS+PISCOFINS hoje e IBS+CBS em 2033. |

**A extração é protegida ANTES de acontecer.** O primeiro commit da fatia 1 é um **teste de caracterização** que congela `{key, rótulo, glifo, valor, detalhe}` de cada linha × cada coluna a partir do **jsonb REAL** do caso `405a2b70` (fixture extraída do banco, não objeto digitado à mão) — rodando antes e depois do refactor. Os 4 testes estáticos existentes (1a/1b/2a/3a) leem `CasoEditor.tsx` mas **nenhum toca as linhas 1620-1756**: sem esse teste, o refactor mais arriscado da sprint acontece justamente onde não há rede.

### 16.3 Quando há número, quando há tarja, quando o sistema recusa
O eixo do **hash** e o eixo do **motor** são problemas diferentes e recebem desfechos diferentes:

| estado | lista | export |
|---|---|---|
| sem snapshot e o caso nunca foi calculado | traço + chip **Rascunho** | **409** "Calcule antes de exportar" |
| **calculado, mas o snapshot não carregou** (`caso.input_hash != null` sem `ultimoResultado`) | traço + chip **Não carregado** | **409** "Não foi possível ler o cálculo" |
| **hash divergente** (`resultadoDesatualizado`) | traço + chip **Recalcular** | **409** "Recalcule antes de exportar" |
| **motor antigo** (`engineVersion !== ENGINE_VERSION_PRECO_OPERACAO`, NULL conta como antigo) | **número** + chip `motor 1a` | **200 com TARJA ÂMBAR** na página 1 e no rodapé de todas as páginas |
| em dia | número | 200 |

**Por que 409 no hash:** as premissas do documento (empresa, alíquotas de saída, matriz comercial, itens do orçamento) vêm das linhas **VIVAS** e o número vem do **snapshot**; com hash divergente o papel misturaria duas verdades — margem-alvo nova ao lado de preço antigo. Um carimbo não conserta isso; perde para o número em 18pt.

**Por que NÃO 409 no motor:** o snapshot é internamente coerente, só velho. E arquivar é **terminal** (a RPC devolve `CASO_ARQUIVADO`): um 409 por motor tornaria todo caso arquivado sob motor antigo **permanentemente não-exportável** — e arquivado é justamente o histórico que se imprime. Além disso os **2 únicos casos de produção** estão em `preco-operacao-1a` com o hash batendo: um gate por motor faria a sprint terminar sem número saindo, violando a regra durável "saída antes de infra". **Arquivado exporta**; o gate é `planejamento_tributario:export` + snapshot, nunca o status.

Corolário para a lista: **número esmaecido é lido como número** — onde não há número honesto, vai traço + chip com o motivo, nunca cinza claro.

**"Nunca calculado" ≠ "não consegui ler o cálculo".** A leitura de `precificacao_resultados` em `getCasoDetalhe` apenas loga o erro e segue (comportamento da 1a, mantido), e a lista tem teto de snapshots — nos dois casos o resultado pode faltar num caso que **foi** calculado. Tratar isso como rascunho faria a tela **afirmar** que o caso nunca rodou. É a mesma família de "ausência ≠ zero" do §15.11 D1, aplicada à leitura.

### 16.4 O PDF — peça de cliente (A4 retrato, 2 páginas)
1. **Faixa de marca** NAVY 70pt (molde `simulador-pj-clt/_lib/export-pdf.ts:32`), wordmark TEAL 9pt, título "Preço na Reforma Tributária"; abaixo, `caso.nome · unidade · naturezas`.
2. **A quem se destina:** `empresa.nome_empresa` + `fmtCnpj`, regime (+ Anexo quando SIMPLES), **data do CÁLCULO** (`calculatedAt`, não a da impressão).
3. **A frase** — faixa TEAL, 14pt, **escolhida por REGRA a partir de `caso.objetivo`**, nunca digitada. `keep_margin_percent` → "Mantendo a sua margem de {margem hoje}, o lucro deste produto cai de {lucro hoje} para {lucro 2033} por unidade." É a única linha que o empresário lê se ler uma só, e é o argumento inteiro: **manter a margem em percentual não mantém o lucro em reais**.
4. **Os três números** (três caixas, molde `simulador-salarial:104-142`): (a) **"O que o seu cliente paga" = `preco.totalNota`** hoje → 2033; (b) "O seu lucro por unidade" = `preco.lucroUnitario`; (c) "Custo do seu cliente B2B, já descontado o crédito" = `comprador.custoCompradorLiquido` — em `cliente_tipo='b2c'` a caixa (c) vira "Tributos na nota".
5. **A conta lado a lado — HOJE · 2027 · 2033**, alimentada pela espinha. Âncoras **fixas** (não seguem `anos_ref`, que o motor ignora): 2027 é quando CBS entra e PIS/COFINS saem; 2033 é o regime final.
6. **"Por que 2027 já dói"** — 3-4 linhas de prosa **gerada por regra**: o Δ% do total em 2027 explicado pelos `regras[]` do ano separados por `modo`, e o sinal do `comprador.custoCompradorLiquido` 2027 vs hoje, **nomeado quando SOBE**. No dourado: 214,70 → **218,42 (+1,73%)** antes de cair para 181,82. É a única frase que agenda a conversa seguinte.
7. **Ano a ano até 2033** — 8 linhas × 4 colunas (total da nota · Δ vs hoje · lucro · custo do comprador), com **selo `ano-teste` encostado na linha de 2026** (`AVISO_ANO_TESTE` é removido da união em `colunas.ts:592` e só sobrevive em `coluna.avisos`).
8. **Quebra por item** — só quando `ColunaDTO.porParcela` existe: descrição · natureza · total hoje · total 2033 · Δ%. Sem ela a 4a fica invisível no papel.
9. **Sobre estes números (premissas)** — §16.7.
10. **Rodapé em TODAS as páginas**, desenhado num **passe final** `getNumberOfPages()` + `setPage(p)` (molde `lib/nfce/export/pdf.ts:66-76`) com `margin:{bottom:40}` em todas as tabelas: disclaimer + `engine` + `resultado_id` + `hash8` + `calculated_at` + **"Emitido por {full_name} em {data}"** + "Página X de Y". Os 3 simuladores desenham o rodapé uma vez só — num documento de 2 páginas o disclaimer sumiria do meio, e um disclaimer que some é pior que nenhum.

**O número grande é o TOTAL DA NOTA, não o preço econômico.** No dourado o econômico cai −37,54% (291,12 → 181,82) e o total cai −20,68% (291,12 → 230,91), porque em 2033 IBS/CBS saem **por fora**. Anunciar −37% é vender uma queda que o comprador **não sente**, e o primeiro contador que conferir derruba a peça. Pela mesma razão, `comprador.custoCompradorLiquido` **não** pode ser rotulado "o que seu cliente paga" — é custo líquido **de crédito**.

**Override humano na página 1:** quando algum `custo.componentes[].override` é `true`, o PDF diz isso junto ao número, não numa lista de avisos no fim. No caso dourado o crédito é **decisão humana** (BR-104), não derivada pelo motor — quem lê o papel precisa saber.

### 16.5 O XLSX — anexo do contador (4 abas)
- **Comparativo:** 9 colunas (HOJE + 2026→2033) × a espinha inteira. **Moeda como NÚMERO** com `numFmt 'R$ #,##0.00'` (nunca string), `views: [{ state:'frozen', xSplit:1, ySplit:1 }]`.
- **Decisão:** a única **fórmula viva** da planilha — `volume × lucro/unidade`, uma célula de entrada para o cliente digitar o volume anual. Nenhuma célula recalcula tributo, base ou alíquota: um segundo motor no Excel diverge do primeiro no dia seguinte. É o que converte −R$ 27,32/un em −R$ 273.200/ano.
- **Itens do orçamento:** uma aba própria quando há `porParcela` (misto).
- **Regras e memória:** `regras[].{codigo, aliquotaPct, modo, ruleVersion}` por coluna + `custo.componentes[]` crédito a crédito com marcador `[OVERRIDE]` + a memória (`custo/preco/comprador.memoria`) inteira. É a única seção que responde "de onde saiu esse crédito?" item a item.

### 16.6 A lista `/precificacao`
Três colunas novas à direita de Naturezas: **Nota hoje · 2033 · Δ**, todas de `preco.totalNota` (o econômico contaria a história errada). O dado chega **sem migration e sem query inédita**: (1) acrescentar `input_hash, engine_version` ao select que já existe em `queries.ts:107`; (2) segunda leitura em `precificacao_resultados` com `.in('caso_id', ids)` ordenada por `caso_id, calculated_at desc`, primeira ocorrência por caso num `Map` — o molde exato de `listarAnalises` (`planejamento-tributario/_lib/queries.ts:102-128`).

**Nada de view** (seria a primeira do schema: sem `security_invoker` a policy para de filtrar; sem `grant` o PostgREST devolve **vazio sem erro** e a lista mostraria "não calculado" para todo mundo, parecendo bug de dado). **Nada de arrow-select** (`colunas_json->0->preco->>totalNota` não tem um precedente no repo, é posicional e falha calado).

Isso fecha de passagem um buraco real: **`engine_version` é gravado em `actions.ts:84` e nunca comparado com nada em lugar nenhum do código**. A lista passa a ser onde motor velho aparece — e cumpre o que o §7 pede desde a 1a.

**Fora:** busca, MultiFiltro e paginação — com 2 casos é infra sem saída (`limit(500)` é o padrão da casa).

### 16.7 Premissas efetivas, e o que é LEI × o que é ESTIMATIVA
**A premissa impressa é o valor EFETIVAMENTE usado, nunca "não informado".** Os 2 casos de produção têm `municipio_ibge`, `cclasstrib` e `cst_ibscbs` **todos NULL** — ou seja, hoje 100% dos documentos sairiam sobre premissa silenciosa. `cClassTrib='000001'` é o **seletor de benefício** da Calculadora: dizer "não informado" faz o leitor crer que nada foi assumido. O bloco imprime `4204202 — Chapecó/SC (assumido pelo sistema; não informado no caso)`, e os valores vêm de **`premissasEfetivas(caso)` exportada de `precificacao-run.ts`**, que reaplica as mesmas consts privadas de `:38-40` já usadas em `:861-863` — **o exportador nunca reimplementa o `??`**.

**A separação que nenhum dos três desenhos fez, e é a mais importante do documento:**
- É **LEI, versionada no catálogo**: a escada do ICMS (17,00 → 15,30 → 13,60 → 11,90 → 10,20 → 0, ADCT 128) e a extinção de PIS/COFINS em 2027 — cada uma com o seu `ruleVersion`.
- É **ESTIMATIVA**: a alíquota de referência de IBS/CBS (18,50/8,50), lida do **ambiente piloto** da Receita (`piloto-cbs.tributos.gov.br`) e **ainda não fixada em lei**.

Toda coluna de **2027 em diante** recebe marca própria remetendo a uma nota que nomeia a fonte, a **data da consulta** (`calculatedAt`) e a natureza de estimativa. Imprimir "R$ 230,91" com dois decimais faz qualquer leitor ler fato; a marca é o que separa o estudo do chute.

**REQ-010 vale para o papel:** nenhuma alíquota escrita no PDF/XLSX é literal — todas saem de `preco.tributosPorFora[].aliquotaPct`, `tributosNoPreco[].aliquotaPct` e `regras[].aliquotaPct/ruleVersion`.

### 16.8 O que esta sprint NÃO copia do molde dos simuladores
Armadilha ativa — os três desenhos independentes a evitaram, fica registrada:
- **Sem `registrarEvento`**: `planejamento_tributario` **não tem** tabela de eventos por caso (as 29 tabelas do schema foram conferidas); só `audit_log`, que nenhum arquivo do módulo escreve.
- **Sem flip de status para 'exportada'**: o CHECK `precificacao_casos_status_check` só aceita `rascunho|calculado|arquivado`, e a regra da casa proíbe a rota de dar `.from(...).update(...)`.
- **Sem `createAdminClient`**: `getCasoDetalhe` já usa o cliente RLS e as policies da 0322 exigem `planejamento_tributario:read`; cookies funcionam em Route Handler igual a Server Component.
- **Com `export const dynamic = 'force-dynamic'`**, que as 3 rotas dos simuladores esqueceram.
- **O `try/catch` envolve a CARGA**, não só a geração: `getCasoDetalhe` **lança** quando a leitura de `precificacao_parcelas` falha (`queries.ts:163`, de propósito, §15.11 D5) — o molde do pj-clt chama a carga fora do try e viraria **500 mudo em todo caso misto**.
- **Nome do arquivo translitera acento** (NFD + strip) antes do `replace(/[^\w-]/g,'_')`: o molde da casa produz `M_quina___instala__o`, e é o nome que o cliente vê no anexo.
- **`resultado.id` passa a existir no DTO:** `resultadoRowParaDTO` (`precificacao-run.ts:641-659`) hoje **descarta** `row.id` embora o select em `queries.ts:143` já o traga. Impresso no rodapé, ele fecha a cadeia papel → `precificacao_resultados` → `audit_log` (`precificacao_caso_calculado`, já gravado pela RPC com `actor_profile_id`) — auditoria de verdade, **zero migration**.

**ZERO MIGRATION nesta sprint.** O que se perde: não se sabe quem baixou. O que se mantém: dado um papel, o rodapé leva ao snapshot exato e a quem o calculou. Trilha de download fica nomeada como dívida.

### 16.9 Fatias
- **5a-0 — a §16** (este texto), antes de qualquer código.
- **5a-1 — a espinha e a lista:** teste de caracterização → `_lib/resultado-linhas.ts` → `ResultadoBloco` consumindo-a com a tela **idêntica** → 3 colunas na lista. **Saída:** o dono abre `/precificacao` e lê `R$ 291,12 · R$ 230,91 · −20,68%` na linha do caso, **sem abrir caso nenhum**.
- **5a-2 — o PDF:** `[casoId]/export/route.ts` + `_lib/export-pdf.ts` + `can('planejamento_tributario:export')` na page + os dois links no cabeçalho do Bloco 4.
- **5a-3 — o anexo:** `_lib/export-xlsx.ts` (4 abas) + as seções 6 e 8 do PDF.

### 16.10 Critérios de aceite (5a)
- **AC-501 Espinha única:** a lista de `key`s da espinha é a mesma consumida por tela, PDF e XLSX; o teste de caracterização congela `{key, rótulo, glifo, valor, detalhe}` por coluna a partir do jsonb **real**, e passa **antes e depois** da extração.
- **AC-502 cp1252:** os bytes do PDF lidos em `latin1` não contêm **nenhum** caractere fora do cp1252 (generaliza `__tests__/unit/simulador-rescisao/export.test.ts:66`, que hoje só proíbe U+2212).
- **AC-503 Número de capa = total da nota:** 291,12 → 230,91 (−20,68%); o preço econômico existe como linha, nunca em corpo grande.
- **AC-504 Desfechos do §16.3:** sem snapshot → 409; hash divergente → 409; motor antigo → 200 **com tarja**; em dia → 200.
- **AC-505 Arquivado exporta** (gate é permissão + snapshot, não status).
- **AC-506 Premissa efetiva impressa:** município/cClassTrib/CST saem com o valor **assumido** e a marca, vindos de `premissasEfetivas()`; nunca "não informado".
- **AC-507 União de avisos:** `resultado.avisos ∪ coluna.avisos ∪ custo.avisos`; selo `ano-teste` **na linha** de 2026.
- **AC-508 Lei × estimativa:** toda coluna ≥2027 marcada, com nota nomeando fonte (piloto da Receita), data da consulta e natureza de estimativa da alíquota de referência.
- **AC-509 Rodapé em todas as páginas** com engine + `resultado_id` + hash8 + `calculated_at` + emissor + "Página X de Y".
- **AC-510 Lista:** 3 colunas; número + chip quando motor antigo; traço + chip quando rascunho ou hash divergente; Δ só quando hoje e 2033 vêm do **mesmo** snapshot.
- **AC-511 Zero migration, zero `registrarEvento`, zero flip de status** (§16.8).
- **AC-512 Coluna em erro** sai `—` + `motivo` no papel e na tela, jamais R$ 0,00.
- **AC-513 Misto:** quebra por item no PDF e aba própria no XLSX quando `porParcela` existe.
- **AC-514 XLSX com moeda NUMÉRICA** (`numFmt`), congelamento de cabeçalho, e a **única fórmula viva** sendo `volume × lucro/unidade`.
- **AC-515 Override BR-104 visível** na página 1 quando algum componente tem override.
- **AC-516 REGRESSÃO:** os 3 casos puros + o misto seguem com números e memórias **idênticos**; a tela do Bloco 4 fica igual ao pixel (nenhum rótulo visível muda).
- **AC-517 Caso real do Mauro** (ele envia) — o dourado atual é um caso `nome='teste'` com a linha `'Mercadoria (edite)'` e crédito por **override humano**: o primeiro PDF da história do módulo não pode ser a prova final da sprint.
- **AC-518 Nenhuma CHAVE do motor no papel do cliente:** `IBSCBS`/`PISCOFINS` são chave de `creditosPorTributo`, não nome de tributo. Achado **lendo o PDF gerado** depois dos portões verdes — a quebra de créditos é sublinha de célula, e todos os testes olhavam para rótulo de linha e para texto do usuário. A célula inteira (valor + sufixo + detalhe) é texto do SISTEMA e vai pela limpeza, não pelo encoding puro.
- **AC-519 Prosa que não pode ser desmentida pelos próprios números:** a frase de capa do `keep_price` fala do preço **econômico** (é o que o motor mantém — `tipos.ts:171`) e diz para quanto vai o total da nota; a moral do `keep_margin_percent` ("margem em % não mantém o lucro em R$") só é impressa quando o lucro **de fato cai**; o título "Por que 2027 já dói" e o parágrafo "o que já é LEI" são derivados do snapshot, nunca fixos.

### 16.11 Fora da 5a — nomeado, nunca silencioso

**Costuras que a auditoria expôs e que ficam para a próxima** (nenhuma bloqueia; as três são contrato de 4 camadas):
- **`rotuloPapel?` na espinha.** Hoje o papel raspa o código da regra por regex (`'Margem s/ preço econômico (BR-105)'` → sem a sigla). Funciona e está testado, mas é frágil por construção: no dia em que um rótulo legítimo tiver `(G-100)` dentro, o papel o apaga. Um segundo campo mataria a família — ao custo de manter dois rótulos em par.
- **`'Comprador (B2B)'` é rótulo de espinha que só vale para um público.** Em caso B2C a linha permanece (AC-501 exige a mesma espinha) com uma frase explicando por quê. Um `publico?: 'b2b'` na linha resolveria de verdade.
- **`numeroPtBr` é a inversa única do `fmtBRL`/`fmtPct`** e agora mora em `format.ts`, ao lado delas. Foi a ausência dessa inversa que produziu o defeito ALTA do dinheiro negativo virando texto na planilha: o terceiro parser que alguém escrever repete o bug.

Auditoria de quem baixou (exige migration + RPC) · exportação em **lote** (nenhum molde da casa faz; todos são `[id]/export`) · busca/filtro/paginação na lista · de-para município→IBGE e `municipio_ibge` obrigatório (medido: o município não muda um centavo hoje na Calculadora, e herdar da **empresa** é conceitualmente errado — o município do IBS é o do destino/local da operação, LC 214 art. 11) · corrigir o `anos_ref` morto (o motor ignora a coluna e roda `ANOS_TRANSICAO` inteiro; a espinha apenas **deixa de depender** dele) · guard de content-type da Calculadora (`calculadora-rtc.ts:26` só testa `r.ok` e o WAF do piloto devolve 200 + `text/html`) e cache das 7 chamadas por recálculo · o furo cp1252 do `simulador-salarial/_lib/export-pdf.ts` (ainda tem U+26A0 na :62 e U+2212 na :90 — outro módulo, em produção, não se conserta de carona) · índice em `precificacao_casos(updated_at)` (o único índice é `(empresa_id, updated_at DESC)`; irrelevante com 2 linhas).

---

## 17. A Calculadora deixou de ser a autoridade da alíquota (15-set-2026) — detalhamento da fatia 5b

### 17.0 O fato
Em 15-set-2026 o módulo em produção passou a devolver erro em **todas** as colunas de 2027 a 2033. A Calculadora oficial (ambiente piloto da Receita) respondeu:

```
HTTP 422  aliquotas-nominais-nao-informadas
"As alíquotas nominais (os três campos cbs, ibsEstadual e ibsMunicipal) devem ser
 informadas para operações com fato gerador a partir de 01/01/2027"
```

Não é bug nosso e não é capricho dela: **não existe alíquota de IBS/CBS fixada em lei para 2027**. Quem fixa é o Senado, por resolução (ADCT art. 130; LC 214/2025 art. 18), e a resolução não saiu — a Receita entregou a proposta ao TCU em 14/09/2026, e os prazos legais (LC 214 art. 349 §1º/§5º, prorrogados 45 dias em 2026 pelo art. 353 §2º) dão ao Senado até **15/12/2026**. A API parou de adivinhar.

### 17.1 A consequência que muda o produto, e não é técnica
**De 2027 em diante a Calculadora virou calculadora de bolso.** Ela não devolve mais a alíquota — aplica a que o chamador mandar. Verificado por sensibilidade: enviados `cbs=1.11 / ibsEstadual=2.22 / ibsMunicipal=3.33`, ela respondeu 200 ecoando exatamente esses percentuais. E marca a própria resposta: **`objetos[].calculoSimulado = true`** em 2027+, `false` em 2026.

⇒ O "selo oficial" que sustentava as colunas de 2027-2033 **não existe mais**. O número desses anos passa a ser **premissa do escritório**. Ela ainda faz trabalho real (redutor do `cClassTrib`, CST, memória) — só a alíquota mudou de dono.

O comentário no topo de `reforma-rtc.ts` ("a Receita mantém regras e alíquotas atualizadas — não reimplementamos o motor") ficou **falso de 2027 em diante** e tem de ser corrigido junto.

### 17.2 O contrato do request
`aliquotasNominais` vai **DENTRO de cada item** de `itens[]` (não na raiz — foi o que custou a descoberta), com três percentuais **obrigatórios juntos** (`8.8` = 8,8%):

```json
{"versao":"1.0.0","municipio":4204202,"id":"op1","dataHoraEmissao":"2027-06-15T12:00:00-03:00",
 "itens":[{"numero":1,"cClassTrib":"000001","cst":"000","baseCalculo":10000.00,
           "aliquotasNominais":{"cbs":9.11,"ibsEstadual":0.05,"ibsMunicipal":0.05}}]}
```

**ARMADILHA — o campo é mutuamente exclusivo por ano.** Antes de 2027 ele é **proibido**: devolve `aliquotas-nominais-informadas-indevidamente`. Um conserto que passe a mandar sempre **derruba a coluna de 2026**, a única que hoje sobrevive. O gate é o mesmo do SPA oficial da Receita: `ano >= 2027`. A resposta mantém a estrutura de hoje — `parseRegimeGeral` não muda.

### 17.3 De onde vêm os números — e o que é LEI × o que é CENÁRIO

| ano | `ibsEstadual` | `ibsMunicipal` | `cbs` |
|---|---|---|---|
| **2027-2028** | **0,05 — LEI** (ADCT art. 127; LC 214 art. 344) | **0,05 — LEI** | **cenário** (LC 214 art. 347: referência − 0,1 p.p.) |
| 2029-2033 | não fixado | não fixado | não fixado |

**Decisão do dono (15-set):** 2027 e 2028 voltam a calcular; **2029-2033 ficam bloqueados** até o Senado fixar.

**O cenário de CBS adotado: 9,11%.** Origem: Resolução CGIBS nº 14/2026 (DOU 31/07/2026), Quadro 2 — "nova alíquota total estimada" **27,91%** com IBS **18,70%**, logo CBS implícita ≈ 9,21%; menos os 0,1 p.p. do art. 347 = **9,11%**. É o mais recente dos dois cenários oficiais e o que **não subestima** o tributo do cliente (a alternativa é o cenário SERT de 26,50% → CBS 8,70%).

**ERRO QUE QUASE ENTROU, registrado para não voltar:** circula que o IBS de 2027 seria **18,7%**. Não é — a própria Resolução CGIBS nº 14 usa 18,7% apenas como **divisor** para reconstruir base tributável e aplica **0,10%** quando calcula o IBS de 2027, citando a Constituição. Usar 18,7% em 2027 inflaria o IBS em **187 vezes**.

**REQ-010 vale aqui:** nenhum desses percentuais no código. Vão para um `parameter_set` versionado por vigência, com `fonte_legal` declarada, no molde de 0323/0325/0327 — trocar o cenário é mudança de DADO, não de código nem de deploy.

### 17.4 O bloqueio honesto de 2029-2033
Ano ≥ 2027 **sem** linha no catálogo ⇒ a coluna **não chama a API** e sai com motivo próprio, em português:
> *"A alíquota de IBS/CBS deste ano ainda não foi fixada pelo Senado Federal (prazo legal: 15/12/2026). Este ano não pode ser calculado até lá."*

É diferente de "a Calculadora caiu" e tem de ler diferente na tela e no papel. E é **determinístico**: não gasta chamada, não depende de rede, não varia entre recálculos.

### 17.4-bis A ÂNCORA FINAL passa a ser o último ano calculável
Consequência que só aparece ao juntar as peças, e que quase entregou a fatia pela metade: com 2029-2033 bloqueados, uma âncora **fixa** em 2033 faria a coluna "2033" da lista virar **traço em toda a carteira** e o número de capa do PDF virar **"—"**. O produto voltaria a não mostrar número — exatamente o que a 5a existiu para consertar.

Então `anoAncoraFinal(anos)` = o **último ano com número**. Hoje isso é **2028**; quando o Senado publicar e o catálogo ganhar 2029-2033, volta a ser 2033 **sozinho, sem deploy**. Consequências:
- a lista deixa de ter "2033" no cabeçalho (o ano **varia por caso**) e passa a mostrá-lo **na célula**: `R$ 285,53 · em 2028`;
- o PDF ancora capa, tabela lado a lado e quebra por item no mesmo ano, e só diz "não foi calculado neste estudo" quando **nenhum** ano da reforma tem número;
- a tabela **ano a ano** continua mostrando a transição inteira, com o motivo em cada ano bloqueado — é lá que o cliente vê o que falta ser fixado.

### 17.5 O que o documento passa a dizer
O bloco LEI × ESTIMATIVA do §16.7 ganha precisão para 2027-2028: o IBS é **lei** e a CBS é **cenário**, com a resolução citada e a data do prazo do Senado. E o `calculoSimulado` da resposta passa a ser lido e a alimentar a marca `(e)` — hoje ela é deduzida do ano; passa a vir carimbada pela própria API.

### 17.6 Critérios de aceite (5b)
- **AC-521** Payload: `aliquotasNominais` dentro do ITEM, só quando ano ≥ 2027; ausente em 2026 (teste dos dois lados da fronteira).
- **AC-522** 2027 e 2028 calculam com `ibsEstadual=0,05` e `ibsMunicipal=0,05` vindos do catálogo, nunca do código.
- **AC-523** 2029-2033 saem com o motivo do §17.4 **sem chamar a API** (o teste prova que o provedor não foi invocado).
- **AC-524** REQ-010: nenhuma alíquota literal no código (nem em comentário); trocar o cenário no seed muda o número.
- **AC-525** `calculoSimulado` é lido e distingue coluna oficial de coluna simulada.
- **AC-526** REGRESSÃO: HOJE e 2026 idênticos ao que são hoje — 2026 é o ano que não pode quebrar.
- **AC-527** O texto do §17.4 e o do cenário aparecem no PDF e no XLSX, e o comentário mentiroso de `reforma-rtc.ts` some.

### 17.7 Fora da 5b
Coletor automático do endpoint oficial de alíquotas por vigência (`/calculadora/dados-abertos/aliquota-uniao|-estado|-municipio?data=`), que existe e é a fonte de autoridade correta quando o Senado publicar — hoje bloqueado pelo WAF · cache/dedup das chamadas (7 por caso; 7×N no misto, com 7(N−1) idênticas) · "ver cálculo anterior" na tela (o snapshot antigo existe e nenhuma tela sabe lê-lo) · alíquota municipal por município (o caso já tem `municipio_ibge`, mas não há fonte consolidada).

### 17.8 A ETIQUETA DO MOTOR — o bump que a 5b deixou passar (correção pós-deploy)

A 5b subiu para produção em 15-set com `ENGINE_VERSION_PRECO_OPERACAO` ainda em `'preco-operacao-4a'`. Isso foi omissão, não decisão: os §17.0-17.7 não discutem a etiqueta em lugar nenhum.

**Por que passou despercebido.** Nos três bumps anteriores (1a→2a→3a→4a) o gatilho era sempre o mesmo: um campo novo entrava no registro do caso, o `input_hash` mudava para todo mundo e o próprio hash já separava os mundos — a tela pedia recálculo sozinha, pelo ramo `desatualizado` do `decidirSnapshot`. Quem procurasse o gatilho habitual na 5b não o encontraria, porque **a 5b não acrescenta campo nenhum ao caso**: o hash é idêntico antes e depois.

**Por que ainda assim precisa de bump.** O que mudou na 5b não foi a ENTRADA, foi a ORIGEM DO NÚMERO:

| | sob `4a` (até 15-set) | sob `5b` |
|---|---|---|
| 2027-2028 | alíquota que a Calculadora oficial arbitrava | **premissa do escritório** (catálogo `PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS`), com `calculoSimulado: true` |
| 2029-2033 | número da Calculadora | **sem número** — bloqueado até o Senado fixar (§17.4) |

Mesmo caso, mesmo hash, número com outra procedência. Sem o bump, `'4a'` gravado em `precificacao_resultados.engine_version` significa **duas coisas incompatíveis** e nada no registro diz qual. Num módulo cuja razão de existir é entregar número com premissa declarada e auditável (REQ-010, NFR-002), isso é perda de rastreio — o mesmo defeito de família do "ausência ≠ zero", só que no metadado em vez de no valor.

**A regra que fica, e que generaliza o §15:** o motor é bumpado quando muda o `input_hash` **ou** quando muda o SIGNIFICADO do resultado para uma entrada inalterada. A segunda metade é a que faltava escrita.

**Consequência, conferida no banco ANTES de mexer** (2 casos em produção, `input_hash` batendo nos dois):

| caso | snapshot mais recente | antes do bump | depois do bump |
|---|---|---|---|
| calculado 08-set | `preco-operacao-1a` | `motor_antigo` | `motor_antigo` — sem mudança |
| recalculado 15-set | `preco-operacao-4a` | **`em_dia`** | **`motor_antigo`**, chip `motor 4a` |

O segundo é justamente o snapshot que guarda os erros 422 do incidente e que hoje passa como cálculo de hoje. Nenhum caso deixa de mostrar número e nenhum deixa de exportar: `motor_antigo` é **200 com tarja**, não recusa (§16.6) — e isso é protegido por teste, para o bump não virar uma trava de export de carona.

**AC-528** Um snapshot gravado sob `'preco-operacao-4a'`, com o hash batendo, resolve para `motor_antigo` com chip `motor 4a` — e segue com `podeExportar: true`, `httpStatus: 200`, número visível e tarja nomeando as duas versões.
**AC-529** A run grava a etiqueta pela CONSTANTE; nenhum literal `'preco-operacao-N'` solto em `actions.ts` (um literal faria o próximo bump não alcançar o registro).

### 17.9 AS DUAS AUSÊNCIAS DE NÚMERO — a tela não pode desenhar as duas iguais

**De onde veio.** Primeiro uso real depois do deploy da 5b: o dono abriu a tela, viu o bloco âmbar em 2029-2033 e reportou como **erro**. Os números estavam certos — a coluna da reforma tinha voltado a calcular, com IBS 0,10% e CBS 9,11% do catálogo. O que estava errado era o que a tela **afirmava sobre si mesma**.

**O defeito.** A tabela usava UMA aparência só — âmbar, `role="alert"`, a palavra "Indisponível" — para duas coisas que não são a mesma:

| | o que é | o que pede |
|---|---|---|
| `falha` | a Calculadora caiu, natureza não suportada | é defeito: **tem de gritar** |
| `aguardando_lei` | o Senado não fixou a alíquota do ano (§17.4) | não é defeito: **não há o que fazer** |

E, com cinco anos bloqueados, repetia a mesma frase cinco vezes com o ano trocado. O resultado é um painel de alerta permanente para um estado que é normal — e alerta que está sempre aceso é alerta que ninguém lê. É o mesmo erro, com o sinal trocado, que o cabeçalho do `.gitleaks.toml` descreve sobre scanner que nunca fala.

**O princípio, que já era da casa.** No papel (§17.5) o documento separa o que é **LEI** do que é **ESTIMATIVA**. Na tela vale o irmão disso: separar o que **QUEBROU** do que **AINDA NÃO EXISTE**. Nos dois casos o produto está dizendo de onde vem — ou de onde não vem — o número.

**Onde a distinção nasce: no DADO.** `ColunaErro.causa` (motor) → `ColunaDTO.causa` (DTO) → tela. Classificada por `instanceof AliquotaNaoFixadaError` no `catch` por ano de `colunas.ts`, **nunca** por casar o texto do motivo: mensagem é redação, muda, e um casamento por texto passaria a classificar errado em silêncio no dia em que alguém reescrever a frase.

**A ausência é o lado que grita.** `causa` ausente ⇒ `falha`. Snapshot gravado antes da §17.9 não tem o campo, e classificá-lo como "aguardando lei" afirmaria, sem base, que não houve defeito — a mesma família de erro do "ausência ≠ zero", aqui no metadado.

**Agrupamento por CAUSA, não por "não tem número".** Anos VIZINHOS de MESMA causa viram uma célula só (`colSpan`): 2029-2033 mostram a frase uma vez. Um ano que FALHOU no meio de anos que apenas aguardam **quebra a sequência e aparece sozinho, em alerta** — era o risco de agrupar por aparência: esconder um defeito real dentro de um bloco "está tudo normal". Os cabeçalhos dos anos continuam todos na tabela; agrupar a mensagem não some com os anos.

**O texto do bloco neutro** diz três coisas, nessa ordem: de quem depende (resolução do Senado Federal), qual o prazo (15/12/2026), e que volta sozinho quando sair — sem atualização do sistema. A última frase é a que evita o chamado de suporte.

**Sem bump de motor.** O número não muda, o bloqueio não muda, o `input_hash` não muda: o que entrou é metadado de apresentação. Pela regra do §17.8, isso não é caso de bump.

**AC-530** Cinco anos bloqueados renderizam ZERO `role="alert"`, não usam a palavra "Indisponível", e a frase do Senado aparece UMA vez, em célula com `colSpan` 5 nomeando "2029 a 2033".
**AC-531** Ano com `causa: 'falha'` continua em alerta, com "Indisponível" e o motivo técnico visível.
**AC-532** Falha no MEIO de anos que aguardam não é absorvida pelo grupo: sai sozinha, em alerta.
**AC-533** Erro SEM `causa` (snapshot pré-§17.9) renderiza como falha.
**AC-534** REGRESSÃO: tabela com todos os anos calculados não muda — zero alerta, zero bloco de espera, todas as colunas desenhadas (os 2 snapshots de caracterização da 5a passam sem diferença).

---

## 18. Sprint 6 — "POR QUE O NÚMERO MUDOU" (histórico do caso)

### 18.0 O fato que a torna possível, e que já existia

Desde a 1a, `precificacao_resultados` é **append-only**: recalcular grava linha nova e **nunca sobrescreve** (convenção do motor, 0256). Em 16-set há **7 cálculos gravados** em produção — e **nenhuma tela do sistema jamais leu nenhum deles além do último** (`queries.ts`, `.limit(1)`).

O dado da auditoria está guardado há uma semana e nunca foi entregue. É o mesmo padrão da 5a: o módulo já sabia, e não tinha como mostrar.

### 18.1 A pergunta que a tela responde

Não é "quais cálculos existem" — é **POR QUE O NÚMERO MUDOU**. Num produto de preço, essa é a pergunta que o contador leva para o cliente, e hoje ela só tem resposta na memória de quem estava lá.

São quatro respostas possíveis, e elas se distinguem por DADO, não por opinião:

| o que difere entre dois cálculos | veredito | o que significa |
|---|---|---|
| `input_hash` | **o caso foi editado** | alguém mudou custo, alíquota, objetivo, componentes |
| só `engine_version` | **o sistema mudou** | mesma entrada, motor diferente — foi deploy nosso |
| nem hash nem motor, mas o número mudou | **a premissa mudou** | o CATÁLOGO mudou: nova vigência, novo cenário (REQ-010 pagando) |
| nada | **nada mudou** | recálculo que confirmou o anterior |

A terceira linha é o produto inteiro justificando a arquitetura: alíquota é DADO versionado por vigência, e quando ela muda, o preço muda **sem deploy**. A tela é onde isso fica visível.

⚠ **"A premissa mudou" é INFERÊNCIA POR ELIMINAÇÃO, e o texto tem de admitir isso.** Não guardamos, por cálculo, QUAIS versões de set do catálogo foram usadas. Sabemos que não foi o caso nem o motor; concluir "foi a premissa" é o que sobra. Prometer mais do que isso — nomear qual set e qual version mudou — exigiria gravar a proveniência no snapshot, e isso é fatia própria (§18.6). O texto diz "a premissa mudou" e **não** inventa qual.

### 18.2 O que o histórico real já conta (recon, 16-set)

Os 7 cálculos do caso de produção exercitam TRÊS dos quatro vereditos, sem nenhum dado fabricado:

| quando | motor | hash | total hoje | anos sem número | veredito vs o anterior |
|---|---|---|---|---|---|
| 08/09 20:25 | 1a | mudou | 168,49 | 0 | o caso foi editado |
| 08/09 20:27 | 1a | mudou | **291,12** | 0 | o caso foi editado |
| 15/09 12:44 | 4a | igual | 291,12 | **7** | o sistema mudou |
| 15/09 23:09 | 5b | **igual** | 291,12 | **5** | o sistema mudou — *2 anos voltaram a calcular* |
| 16/09 00:57 | 5b | igual | 291,12 | 5 | nada mudou |

A quarta linha é a 5b aparecendo no histórico: mesma entrada, motor novo, **dois anos que não tinham número passaram a ter**. Sem esta tela, esse fato existe no banco e não existe para ninguém.

### 18.3 Escopo

**Rota** `/precificacao/[casoId]/historico` (server component; gate de rota é o layout do módulo, igual à página do caso). Link a partir do Bloco 4 do caso.

**A tela mostra**, do mais recente para o mais antigo, uma linha por cálculo com:
- **quando** (`calculated_at`). ⚠ **"por quem" ficou de fora, e não por esquecimento:** a coluna
  `calculated_by` existe na tabela, mas o `ResultadoDTO` não a carrega e ela guarda um UUID — exibi-lo
  cru seria pior que omitir. Mostrar o nome exige atravessar o DTO **e** resolver o usuário, que é uma
  segunda consulta; vira follow-up (§18.6). O actor já está no `audit_log` desde a 1a
  (`precificacao_caso_calculado`), então o dado não se perde enquanto isso;
- **motor** (`engine_version`), com o mesmo rótulo curto do chip da lista (`motor 1a`);
- **total da nota hoje** e **total no ano-âncora** (o último ano calculável — `anoAncoraFinal`, §17.4-bis), com o ano dito na célula;
- **quantos anos estão sem número**, e por qual causa (§17.9: `falha` × `aguardando_lei` — os dois não podem ser somados num contador só);
- o **veredito vs o cálculo anterior** (§18.1) e o delta em dinheiro.

**O cálculo que está no ar hoje** (o mais recente) é marcado como tal. O que estiver com `input_hash` diferente do caso atual é marcado como **superado** — não é "errado", é de uma versão anterior da entrada.

### 18.4 O que esta fatia NÃO faz, de propósito
- **Não restaura** cálculo antigo. Recalcular é o caminho; ressuscitar número velho como se fosse atual é a definição do defeito que a 5a e a §17.8 existem para impedir.
- **Não exporta** cálculo antigo. O `decidirSnapshot` (§16.6) governa o que vira papel, e ele olha para o ÚLTIMO. Abrir export por linha do histórico multiplicaria as combinações de tarja sem ninguém ter pedido.
- **Não tem migration.** O dado está no banco desde a 1a.
- **Não faz diff célula a célula.** O veredito + os totais + a contagem de anos sem número respondem a pergunta; um diff de 30 linhas × 9 colunas seria ruído com cara de rigor.

### 18.5 Critérios de aceite
- **AC-601** A tela lista os 7 cálculos do caso real, do mais recente para o mais antigo.
- **AC-602** Hash diferente ⇒ veredito "o caso foi editado".
- **AC-603** Hash igual + motor diferente ⇒ "o sistema mudou".
- **AC-604** Hash e motor iguais + número diferente ⇒ "a premissa mudou", com o texto admitindo que é inferência por eliminação.
- **AC-605** Tudo igual ⇒ "nada mudou" — dito com todas as letras, não uma linha em branco.
- **AC-606** Anos sem número por `falha` e por `aguardando_lei` são contados SEPARADAMENTE (somá-los repetiria o defeito da §17.9 num número).
- **AC-607** O cálculo mais recente é marcado como o que está no ar; os de hash superado são marcados como superados.
- **AC-608** O caso sem nenhum cálculo mostra a frase de vazio, não uma tabela de zero linhas.
- **AC-609** REGRESSÃO: a página do caso e a lista não mudam de comportamento — a leitura do último cálculo continua a mesma.

### 18.6 Fora da 6a — nomeado
**Proveniência do catálogo no snapshot** (gravar, por cálculo, quais `parameter_sets` + `version` foram usados). É o que transformaria "a premissa mudou" de inferência em AFIRMAÇÃO, e o que permitiria dizer *qual* premissa. Exige migration e mudança no `registrarResultado` — fatia própria, e a candidata natural à seguinte.
**"Por quem" na tela** (carregar `calculated_by` no DTO + resolver o nome do usuário — hoje só existe no `audit_log`) · Restaurar/exportar cálculo antigo · diff célula a célula · retenção (hoje cresce sem limite: 16-20 KB por cálculo).

---

## 19. Sprint 6b — QUAL premissa mudou (proveniência do catálogo)

### 19.0 O achado que mudou o plano: ela já está gravada

A §18.6 previu esta fatia como "**exige migration** e mudança no `registrarResultado`". **Estava errado, e o recon provou.**

Cada regra aplicada já carrega `ruleVersion = "code@version"` (`preco-catalogo.ts:26`, comentado como "auditável (NFR-002)") e viaja dentro de `colunas_json[].regras[]` **desde a 1a**. O banco de produção confirma:

| cálculo | versões gravadas |
|---|---|
| 08/09 (motor 1a) | `PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1` … `@7` |
| 15/09 (motor 4a) | `…@1` |
| 15/09 e 16/09 (motor 5b) | `…@1`, `…@2` |

É o mesmo padrão da 5a e da 6a pela terceira vez: **o dado estava guardado e ninguém lia.** ⇒ **ZERO MIGRATION.**

### 19.1 O buraco real, e ele é justamente na premissa que importa

As **alíquotas nominais de IBS/CBS** (`PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS`, a premissa criada na 5b) **NÃO aparecem** na lista acima. O `resolverAliquotasNominais` **calcula** o `ruleVersion` (`aliquotas-nominais.ts:118`) e ele **morre na função**: a alíquota vai para o payload da API, e o provedor devolve só `{ibs, cbs, total}`.

Ou seja: a premissa que mais mexe no número de 2027 em diante — e a única que é **cenário**, não lei — é a única sem rastro. Quando o Senado publicar e o catálogo ganhar a version 3, o preço vai mudar e o histórico **não saberia dizer por quê**.

⚠ **NÃO enfiar isso em `regras[]`.** Aquele array é consumido pelo PDF em seis lugares, filtrando por `codigo` (`export-pdf.ts:873, 906-907, 979-991, 1018`) — uma entrada sintética vazaria para o documento do cliente, que é exatamente a família do defeito `IBSCBS R$ 27,00` da 5a. Campo próprio.

### 19.2 A armadilha da comparação: por ANO, nunca global

Comparar o CONJUNTO de versões de dois cálculos dá resultado errado, e o dado real mostra como: o cálculo de 08/09 usou `@1..@7`; o de 15/09 usou `@1,@2`. Um diff global diria "**saíram as versões @3 a @7**" — e não saiu premissa nenhuma: o que aconteceu é que **2029-2033 pararam de calcular** (§17.4), então as vigências daqueles anos nunca foram resolvidas.

⇒ A comparação é **por ANO**, e só entre anos que **têm número nos dois** cálculos. Fora disso não há o que comparar, e dizer que houve mudança de premissa seria inventar.

### 19.3 Escopo

**Fechar o rastro** (motor → DTO, sem migration):
- `AliquotasIbsCbs` ganha `ruleVersionNominais?` — ausente antes de 2027 e em 2026, que é o correto: lá não existe premissa nominal.
- `ColunaResultado` / `ColunaDTO` ganham `premissaAliquotasNominais?: string`.

**Ler o que já existe:** por cálculo e por ano, o conjunto de `code@version` = `regras[].ruleVersion` ∪ `premissaAliquotasNominais`.

**Nomear na tela do histórico:** quando o veredito é `premissa_mudou` (§18.1), dizer **qual** — com nome de gente, não o código cru:

> A premissa mudou em 2027: Alíquotas nominais de IBS/CBS passou da versão 2 para a 3.

O de-para código→nome vive junto do resto e cobre os códigos que existem; **código desconhecido aparece cru em vez de sumir** — um catálogo novo não pode virar silêncio.

### 19.4 O que continua sendo inferência, e o texto continua admitindo
Quando o veredito é `premissa_mudou` e **nenhuma versão de catálogo difere**, a causa está fora do catálogo — a própria Calculadora oficial pode ter mudado o cálculo dela sem avisar (foi o que aconteceu em 15-set). Nesse caso o texto **continua** dizendo que é por eliminação. Trocar honestidade por certeza aqui seria pior que não ter a fatia.

### 19.5 Sem bump de motor
O número não muda, o `input_hash` não muda: entra metadado de proveniência. Pela regra do §17.8, não é caso de bump.

### 19.6 Critérios de aceite
- **AC-701** A coluna de 2027+ grava `premissaAliquotasNominais` com o `code@version` do set vigente; 2026 e HOJE não gravam (não existe premissa nominal lá).
- **AC-702** A premissa nominal **não** entra em `regras[]` — o PDF não muda uma linha (os testes da 5a seguem verdes).
- **AC-703** A comparação é por ANO, entre anos com número nos dois cálculos: o cálculo `@1..@7` vs o `@1,@2` do dado real **não** acusa mudança de premissa.
- **AC-704** Versão diferente no MESMO ano ⇒ a tela nomeia o set, o ano e as duas versões.
- **AC-705** Código sem nome no de-para aparece cru, nunca some.
- **AC-706** `premissa_mudou` sem nenhuma diferença de versão mantém o texto de inferência por eliminação (§19.4).
- **AC-707** REGRESSÃO: snapshot antigo (sem o campo novo) não quebra a tela nem a comparação.

---

## 20. Sprint 6c — 7N chamadas viram 7 (dedup da Calculadora dentro do cálculo)

### 20.0 O fato

Cada recálculo consulta a Calculadora oficial **uma vez por ano da transição** — sete chamadas. Num caso MISTO, `calcularColunasMistas` roda `calcularColunasPuras` **por item do orçamento**, e `provedoresDaParcela` repassa o mesmo `aliqIbsCbs` verbatim (só troca `regrasDoAno` e `simples`). Resultado: **7 × N chamadas, das quais 7(N−1) são idênticas** — mesmo ano, mesmo município, mesma classificação, mesma alíquota nominal, porque esses quatro saem do CASO, não do item.

Nomeado desde a §16.11 e nunca feito.

### 20.1 Por que isto não é "otimização"

É **superfície de falha**. Em 15-set a Calculadora mudou o contrato e devolveu 422 em todas as colunas de 2027+ — o módulo inteiro parou. Cada chamada a mais é uma exposição a mais a um serviço externo instável, e um caso misto de 5 itens faz 35 idas à rede para obter 7 respostas distintas.

Some-se: é o tempo que o usuário espera olhando a tela depois de clicar em Recalcular, e é consumo de um endpoint de terceiro que pode ter limite.

### 20.2 O desenho, e as três decisões que importam

Memória por `ano`, criada DENTRO de `carregarProvedores` — que roda **uma vez por cálculo** (`actions.ts:87`).

**(a) O escopo é UM CÁLCULO, e isso é regra, não preguiça.** O mapa nasce e morre com a chamada. Cache entre requisições seria exatamente o defeito que este módulo existe para combater: premissa velha produzindo número com cara de novo. Quando o catálogo muda, o recálculo seguinte TEM de ver a mudança — e vê, porque começa com o mapa vazio.

**(b) Guarda a PROMESSA, não o valor.** Os sete anos de um item rodam em `Promise.all`; guardar o valor só dedupa depois que a primeira volta, e duas chamadas simultâneas do mesmo ano escapariam. A promessa dedupa desde o primeiro instante.

**(c) A FALHA também é memorizada, de propósito.** Se o ano falha, todos os itens fariam a MESMA chamada e receberiam a MESMA falha — repeti-la N vezes só castiga um serviço que já está mal. Memorizar a rejeição deixa o resultado determinístico (todos os itens dão o mesmo motivo, e não "o item 1 falhou e o 3 passou" por sorte de timing) e corta N−1 idas inúteis. O bloqueio de 2029+ (§17.4), que nem chega à rede, também passa a ser resolvido uma vez só.

### 20.3 O que NÃO muda
Nenhum número. Nenhuma coluna. Nenhum snapshot. O motor continua puro — a memória vive na camada de run, que é onde o I/O já morava. Sem migration, sem bump de motor (§17.8: nem o `input_hash` nem o significado mudam).

### 20.4 Critérios de aceite
- **AC-801** Caso MISTO com N itens faz **7** chamadas à Calculadora, não 7N — provado por espião contando chamadas.
- **AC-802** Os números do caso misto ficam **idênticos** aos de antes (o dedup não pode mudar um centavo).
- **AC-803** Dois pedidos do MESMO ano em paralelo resultam em UMA chamada (é a promessa, não o valor, que está memorizada).
- **AC-804** Ano que FALHA é chamado uma vez só, e todos os itens recebem a mesma falha.
- **AC-805** Anos DIFERENTES não se misturam — a memória é por ano.
- **AC-806** Cálculos distintos não compartilham memória: o segundo recálculo chama de novo (senão premissa nova não seria vista).

---

## 21. DP-S3 — PIS/COFINS cumulativo em serviço no Lucro Real (terreno preparado, decisão do dono)

> **Isto é levantamento, não implementação.** A decisão é do Mauro; o que segue existe para que ela seja tomada com número e com lei na mão, e não de memória.

### 21.1 O que o motor faz HOJE

No Lucro Real ele assume **PIS/COFINS não-cumulativo**: 9,25% na saída, com crédito nas entradas (`§4.1`, `custo-liquido.ts`). Quando o caso é de SERVIÇO e o regime é REAL, ele **avisa** em vez de calcular diferente (`AVISO_REAL_SERVICO_CUMULATIVO`, `colunas.ts`) — a premissa é declarada, não escondida.

Não existe campo para marcar o enquadramento: `pis_cofins_cumulativo` aparece **só nesta spec**, em nenhuma tabela e em nenhum código.

### 21.2 O escopo é menor do que parece — e mais importante do que parece

PIS/COFINS **deixa de existir em 2027** (LC 214/2025; `pisCofinsVigente(ano)` já zera). Então a decisão só toca **duas colunas de nove**: HOJE e 2026.

Só que **HOJE é a régua**. É dele que sai o preço de referência, e é sobre ele que o objetivo do caso ("manter o preço", "manter a margem") é calculado. Errar HOJE desloca **as nove colunas** e o Δ inteiro da reforma. Duas colunas, efeito total.

⏳ **E a decisão tem prazo de validade:** ela para de importar em 01/01/2027. Isso é argumento contra construir maquinário pesado para ela.

### 21.3 O tamanho do erro, em número

| | alíquota | crédito na entrada |
|---|---|---|
| não-cumulativo (o que o motor assume) | **9,25%** | sim |
| cumulativo (art. 10) | **3,65%** | **não** |

Parece que a diferença de 5,6 p.p. seria compensada pelo crédito. **Em serviço, não é** — e essa é a questão inteira: o custo dominante do prestador é **mão de obra**, que **não gera crédito** de PIS/COFINS. O regime não-cumulativo cobra mais caro sem devolver quase nada.

Exemplo, receita de R$ 1.000 sem insumos creditáveis:

| | tributo | diferença |
|---|---|---|
| motor hoje (9,25%) | R$ 92,50 | |
| art. 10 (3,65%) | R$ 36,50 | **R$ 56,00 a menos por mil de receita** |

Num caso de serviço no Lucro Real dos setores do art. 10, o motor está hoje **superestimando** o tributo em ~5,6% da receita — e, como o objetivo de preço parte daí, **cotando mais caro do que precisa**.

### 21.4 A lista legal (Lei 10.833/2003, art. 10) — receitas de SERVIÇO que continuam cumulativas

| inciso | receita |
|---|---|
| VIII | telecomunicações |
| IX | empresas jornalísticas e de radiodifusão |
| XII | transporte coletivo rodoviário, metroviário, ferroviário e aquaviário de passageiros |
| XIII | saúde — hospital, pronto-socorro, clínica médica, odontológica, fisioterapia, fonoaudiologia, laboratório (redação da Lei 10.865/2004) |
| XIV | educação infantil, fundamental, médio e superior |
| XVI | transporte aéreo de passageiros e táxi aéreo |
| XVIII | serviços com aeronaves de uso agrícola |
| XIX | **call center, telemarketing, telecobrança e teleatendimento** |
| XX | **construção civil por administração, empreitada ou subempreitada** |
| XXI | **parques temáticos, hotelaria, organização de feiras e eventos** |
| XXII | serviços postais e telegráficos (Correios) |
| XXIII | concessionárias operadoras de rodovias |
| XXIV | agências de viagem e de viagens e turismo |
| XXV | **empresas de serviços de informática** — desenvolvimento e licenciamento de software, análise, programação, instalação, configuração |
| XXVI | atividades imobiliárias com contratos de longo prazo firmados antes de 31/10/2003 |

⚠ **O inciso XX quase entrou aqui como VENCIDO.** O texto original o limitava a 31/12/2006, depois 31/12/2008. Ele foi prorrogado pela Lei 12.375 (até 2015) e pela Lei 12.973 (até 2019), e a **Lei 13.043/2014 tirou o prazo** — continua valendo. Quem consultar uma cópia antiga da lei conclui o contrário.

⚠ **ASSIMETRIA PIS × COFINS, e ela não é detalhe.** O art. 15, V (redação da Lei 11.196/2005) manda aplicar ao PIS os incisos **VI e IX a XXVII** do art. 10. O **inciso VIII — telecomunicações — NÃO está nessa lista.** Ou seja: pelo art. 10 isolado, telecom é cumulativa para COFINS e não para PIS. As exceções do PIS têm fonte própria (Lei 10.637/2002, art. 8º), que **não foi conferida neste levantamento**. Tratar "PIS/COFINS" como bloco único é o erro fácil aqui.

⚠ **PROCEDÊNCIA DESTE LEVANTAMENTO, para não valer mais do que vale:** o Planalto recusou conexão; a base usada foi um espelho da Fazenda/SP cujas alterações vão até a **Lei 11.196/2005**, corrigido no inciso XX por consulta à Receita. **Antes de implementar, a lista tem de ser conferida contra o compilado do Planalto** — pode haver inclusão ou revogação posterior a 2005 que não apareceu aqui.

### 21.5 As opções — e é aqui que a decisão mora

**A · Campo por caso, de três estados.** `pis_cofins_regime`: `nao_informado` (padrão) · `nao_cumulativo` · `cumulativo`. Ausência mantém o aviso de hoje e nada muda; marcado, o motor calcula com 3,65% e sem crédito.
*A favor:* honesto, pequeno, e o enquadramento é do contador, não do sistema. Cabe no prazo de validade da decisão.
*Contra:* mais um campo para preencher errado — e errado aqui vale 5,6% da receita.

**B · Derivar do subitem da LC 116 que o caso já informa.** O caso misto já pede `lc116Subitem`.
*A favor:* zero campo novo.
*Contra:* **os recortes não coincidem.** A LC 116 é lista de ISS; o art. 10 é lista de PIS/COFINS. Um mapa entre elas seria aproximação com cara de certeza — exatamente o que este módulo se recusa a fazer. **Não recomendo.**

**C · Lista de atividades no catálogo** (`parameter_set` versionado), o usuário escolhe a atividade e o catálogo diz o regime.
*A favor:* REQ-010 puro, auditável, e a lista muda por migration quando a lei mudar.
*Contra:* é a opção mais cara, para uma regra que expira em 01/01/2027.

**D · Manter como está** — avisar e assumir não-cumulativo.
*A favor:* custo zero; a premissa está declarada na tela e no papel.
*Contra:* o número sai errado para os setores do art. 10, e errado **para cima** — o cliente é cotado mais caro do que precisa.

### 21.6 O que eu recomendo, e por quê
**A**, com a lista do art. 10 aparecendo como texto de ajuda ao lado do campo (não como regra automática). O enquadramento é juízo do contador; o sistema tem de registrar a escolha, não adivinhá-la — e o prazo de validade da regra não justifica o catálogo da opção C.

### 21.7 O que falta ANTES de implementar (e é do Mauro)
1. **Escolher entre A, C e D.**
2. **Conferir a lista do art. 10 contra o compilado do Planalto** (ver o aviso de procedência em §21.4).
3. **Decidir o PIS separadamente**, ou confirmar que na prática do escritório os dois andam juntos — a assimetria do inciso VIII é real no texto.

---

## 22. Sprint 6d — DP-S3 IMPLEMENTADO: o enquadramento do PIS/COFINS é do contador

Decisão do dono em 16-set: **opção A** do §21.5 — campo por caso, de três estados, com a ausência mantendo o aviso de hoje.

### 22.1 O contrato dos três estados

`precificacao_casos.pis_cofins_regime`, NULLABLE e SEM DEFAULT:

| valor | o que o motor faz |
|---|---|
| **NULL** (não informado) | exatamente o que faz hoje: 9,25% com crédito **e o aviso do §21** continua saindo |
| `nao_cumulativo` | 9,25% com crédito — mas **sem o aviso**: alguém olhou e afirmou |
| `cumulativo` | **3,65% e NENHUM crédito de PIS/COFINS na entrada** |

**NULL ≠ `nao_cumulativo`, e a diferença é o aviso.** Os dois calculam igual; só um afirma que o enquadramento foi conferido. Colapsá-los apagaria a distinção entre "ninguém olhou" e "olhei e é não-cumulativo" — que é a mesma família do "ausência ≠ zero" e do §17.9.

⚠ Só tem efeito no **LUCRO REAL**. No Presumido e no Simples o campo é ignorado: lá a cumulatividade não é escolha (§4.1). A tela só o oferece quando o regime é REAL.

### 22.2 De onde vem o 3,65% — e por que NÃO do set do Presumido

O valor já existe no catálogo: `PRESUMIDO-LEI-9249` traz pis 0,65% e cofins 3%. Reusá-lo seria a escolha óbvia, **e está errada por um motivo de auditoria**: o `fonte_legal` daquele set cita Lei 9.249, Lei 9.430, LC 224/2025 e Lei 12.814 — **nenhuma delas cria a alíquota cumulativa**. A trilha do cálculo apontaria para a lei errada.

Então a alíquota cumulativa ganha set próprio, **`PISCOFINS-CUMULATIVO-LEI-9718`**, com a procedência certa:
- PIS 0,65% — Lei 9.715/1998, art. 8º, I
- COFINS 3% — Lei 9.718/1998, art. 8º
- e a razão de existir: Lei 10.833/2003 art. 10 (+ art. 15, V) e Lei 10.637/2002 art. 8º

O número aparece em dois sets, e isso é **trade declarado**: fonte única do VALOR perderia para fonte única do SIGNIFICADO. Quem lê a auditoria de um caso cumulativo precisa ver a lei que cria aquela alíquota, não a lei da presunção de IR.

### 22.3 O que muda no motor
- **Saída:** `pisCofinsSaida` passa a ser a cumulativa quando o caso é REAL + `cumulativo`.
- **Entrada:** o crédito de PIS/COFINS some (`custo-liquido.ts` — hoje `REAL (não cumulativo) credita PIS/COFINS`). É a metade que mais importa: cobrar 3,65% **mantendo** o crédito produziria um número que não existe em lugar nenhum.

### 22.4 Hash e bump — e a consequência visível
O campo **entra no `input_hash`**: mudar o enquadramento tem de invalidar o resultado. Mesma decisão da S2/S3/S4, e a mesma consequência: **o hash muda para TODOS os casos**, então todo snapshot existente nasce "Recalcular". O motor bumpa para `preco-operacao-6d`, o que já os invalidaria de qualquer forma (§17.8).

Em produção isso significa **2 casos pedindo recálculo** — e a tela do histórico (§18) vai registrar o veredito "o caso foi editado" para eles, porque é isso que o hash diz.

### 22.5 O aviso muda de papel
`AVISO_REAL_SERVICO_CUMULATIVO` deixa de ser "declaração de limitação" e vira **pedido de decisão**: só sai quando o campo está NULL. Marcado, o sistema para de avisar porque alguém respondeu.

### 22.6 Critérios de aceite
- **AC-901** NULL em REAL+serviço: número idêntico ao de hoje **e o aviso sai**.
- **AC-902** `nao_cumulativo`: número idêntico ao de hoje e o aviso **não** sai.
- **AC-903** `cumulativo`: saída a 3,65% e crédito de PIS/COFINS **zerado** na entrada.
- **AC-904** A alíquota cumulativa vem do set `PISCOFINS-CUMULATIVO-LEI-9718` — nenhum número no código (REQ-010).
- **AC-905** ~~O `ruleVersion` do set cumulativo aparece na auditoria do cálculo (§19).~~ **NÃO ENTREGUE na 6d** — `resolverPisCofinsCumulativo` devolve o `ruleVersion` e `precificacao-run.ts` usa só o `.total`: o dado é calculado e descartado, que é exatamente o defeito que a §19 corrigiu para a alíquota nominal. Vira follow-up; a spec não promete o que o código não faz (mesma decisão registrada em §18 para o "por quem").
- **AC-906** PRESUMIDO e SIMPLES ignoram o campo — número inalterado com qualquer valor.
- **AC-907** O campo entra no `input_hash`: mudar o enquadramento muda o hash.
- **AC-908** A tela só oferece o campo quando o regime é REAL.

### 22.7 O defeito que a 6d criou: uma variável para dois contribuintes

A 6d passou `pisCofinsHoje` a significar **a alíquota de saída do VENDEDOR** — cumulativa quando o caso é marcado. Só que a mesma variável vinha sendo reaproveitada, desde a 1a, para o **crédito do ADQUIRENTE** (§5.5):

```
pisCofinsComprador = caso.vendedor.regime === 'REAL' ? pisCofinsHoje : await pisCofinsRealLei9430()
```

Até a 6d o atalho era **inofensivo**: com o vendedor no Lucro Real, `pisCofinsHoje` era exatamente o `REAL-LEI-9430`. Depois dela, marcar o caso como cumulativo derrubava junto o crédito de quem **COMPRA** — de 9,25% para 3,65% — contra a regra escrita em §5.5 e contra o comentário que estava na linha imediatamente acima.

**A regra não mudou; o que mudou foi o significado da variável.** O crédito do adquirente não depende do regime do vendedor (Lei 10.833 art. 3º §1º; ADI RFB 15/2007): quem compra de um vendedor cumulativo credita os 9,25% do **seu próprio** regime.

**Correção (6e):** o crédito do adquirente passa a vir SEMPRE de `REAL-LEI-9430`, sem atalho, para qualquer regime do vendedor — que é o que §5.5 já dizia. A consulta é memoizada, porque a saída do Real não-cumulativo e o crédito do adquirente pedem a mesma tabela (mesma regra do §20: guarda a PROMESSA, não o valor).

**A lição é de classe, não de linha:** duas grandezas de **contribuintes diferentes** não podem compartilhar variável, mesmo quando os números coincidem. A coincidência é acidente de calendário — a variável é permanente. Foi por isso que o defeito nasceu de uma fatia que não tocou em nenhuma linha do §5.5.

**Bump.** O motor vai para `preco-operacao-6e`. O `input_hash` **não** muda (nenhum campo novo no caso), mas o número muda para a classe REAL + `cumulativo` + cliente que credita: é o §17.8 na sua segunda metade — mesma entrada, significado diferente. Quando o defeito foi achado não havia caso de produção nessa classe (não havia caso de Lucro Real nenhum), mas o bump mantém a etiqueta com um significado só.

#### Critérios de aceite
- **AC-909** Vendedor REAL + `cumulativo` + `cliente_credita_pis_cofins`: a **saída** usa a cumulativa e o **crédito do comprador** continua o de `REAL-LEI-9430`. As duas alíquotas convivem no mesmo cálculo, diferentes uma da outra.
- **AC-910** O mesmo caso com `nao_cumulativo` e com NULL: saída e crédito do comprador coincidem — a correção não mexe em quem já estava certo.
- **AC-911** SIMPLES e PRESUMIDO: crédito do comprador inalterado (já vinha do `REAL-LEI-9430`).

### 22.8 O segundo defeito da 6d: três estados que viravam dois na costura

Achado enquanto se corrigia o §22.7, no mesmo arquivo e na mesma fatia.

`mapearCasoParaMotor` traduzia a coluna assim:

```
pisCofinsCumulativo: row.pis_cofins_regime === 'cumulativo'
```

O que devolve `false` tanto para `'nao_cumulativo'` quanto para **NULL**. Só que o motor decide o aviso testando a AUSÊNCIA:

```
caso.vendedor.pisCofinsCumulativo === undefined  →  AVISO_REAL_SERVICO_CUMULATIVO
```

Como o mapeamento nunca produzia `undefined`, **o aviso era inalcançável pela tela**. Ele só aparecia quando um teste chamava o motor direto — e a suíte da 6d faz exatamente isso, o que explica por que ela ficou verde com o AC-901 quebrado ponta a ponta.

**A contradição estava escrita em três arquivos.** `tipos.ts` e `precificacao-run.ts` diziam que "quem decide o aviso é a camada de cima"; `colunas.ts` decidia no motor; e nenhuma camada de cima emitia o aviso. Dos três, o único com código executando era o `colunas.ts` — então ele é o contrato, e os outros dois estavam descrevendo um desenho que não foi construído.

**Correção:** os três estados atravessam inteiros (`undefined` | `false` | `true`), e os comentários de `tipos.ts` passam a dizer o que o código faz. **O número não muda** — `custo-liquido.ts` e a escolha da alíquota testam por veracidade, e `undefined` e `false` são ambos falsos. O que muda é o aviso voltar a existir.

**A família é a mesma do §22.7 e a mesma da lição de método das 3 frentes disjuntas:** o defeito não está em nenhuma das duas pontas, está na TRADUÇÃO entre elas. Motor e banco estavam certos; a costura perdia informação. Portão verde nos dois lados não prova a costura — só um teste que atravessa prova.

#### Critérios de aceite
- **AC-912** `pis_cofins_regime` NULL ⇒ `pisCofinsCumulativo === undefined` no caso do motor (não `false`).
- **AC-913** `'nao_cumulativo'` ⇒ `false`; `'cumulativo'` ⇒ `true`.
- **AC-914** AC-901 ponta a ponta: caso REAL + serviço com o campo NULL, montado pelo mapeamento real, **emite** o `AVISO_REAL_SERVICO_CUMULATIVO`; com `'nao_cumulativo'` **não** emite.
