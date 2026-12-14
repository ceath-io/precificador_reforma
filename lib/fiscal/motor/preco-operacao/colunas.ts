// ORQUESTRADOR DE COLUNAS — HOJE | anos da reforma (spec v2 §5/§6, fatias 1a comércio + 2a indústria §13 +
// 3a serviço §14; AC-101..AC-110, AC-201..AC-206, AC-301..AC-305).
// PURO/determinístico: TODO o I/O chega por `ProvedoresColunas` (regras do catálogo por data, alíquota IBS/CBS
// por ano da Calculadora oficial, PIS/COFINS do regime, alíquotas do Simples) — sem Supabase/fetch/Date.
// Dinheiro em Money, frações em Rate (ADR-PT-006); nenhuma alíquota de produção hard-coded (REQ-010).
//
// Por coluna: resolve as regras do catálogo na data (HOJE = estrutura do set vigente em 2026, §8), injeta as
// alíquotas dinâmicas por código dos seeds 0323/0325/0327 — 'ICMS' (saída, fonte input; 0 quando o regime do
// item prevalente é st/isento), 'PISCOFINS' (soma pis+cofins do parameter_set do regime — fonte única §8; 0
// quando monofásico), 'DAS' (motor simples.ts), 'IBS'/'CBS' (Calculadora, separados), 'IPI' (saída do
// industrial por fora, só ≤2026 nos sets INDUSTRIA — §13.3), 'IS' (Imposto Seletivo ≥2027; 0 = não sujeito →
// linha filtrada) e 'ISS' (saída do prestador, INCLUDED nos sets SERVICO até 2032 — §14.3; a rampa 2029-2032
// é o fatorVigencia do catálogo) — monta os EspecTributo, calcula o custo líquido (§4/§13.2/§14.2 — naturezas
// do caso injetadas no vendedor), forma o preço no objetivo (§5.4) e o custo do comprador (§5.5), e devolve
// as regras/alíquotas usadas p/ auditoria (NFR-002).
//
// Regras desta camada:
//   • Regime do item PREVALENTE (§5.2 último bullet): entre as linhas `mercadoria_revenda`, vence o regimeItem
//     de maior Σ valorBruto; mistura → aviso. st → ICMS de saída 0; isento → ICMS 0; monofasico → PISCOFINS 0.
//   • `tributo_nao_reformado` → EspecTributo INCLUDED/NAO_RECUPERAVEL 'NAO_REFORMADO:<descricao>' com a
//     alíquota do caso, IDÊNTICO em todas as colunas (BR-103).
//   • Saída do industrial (§13.3): linha IPI por fora (≤2026) e IS (≥2027) vêm da ESTRUTURA dos sets INDUSTRIA
//     com alíquota do caso (`ipiSaida`/`isRate`); linha OUTSIDE 'input' com alíquota efetiva 0 é filtrada
//     (não incide — sem componente 0,00 de ruído); IS>0 → aviso da base simplificada (não compõe base IBS/CBS).
//   • SIMPLES: por_dentro preserva a carga do DAS e REMOVE IBS/CBS do preço (LC 214 art. 41; o comprador B2B
//     credita só o IBS/CBS que está no DAS — 6i, `parcelaIbsCbsNoDas`); por_fora reduz o DAS pelas parcelas que saem — PIS+COFINS+IPI (2027+;
//     IPI só no Anexo II, corte seco §13.3 — 6i: a indústria passa ao Anexo I em 2027, sem IPI), ICMS × (1 − fracaoIcmsVigente(ano)) e ISS × (1 −
//     fracaoIssVigente(ano)) (§14.3: gradual ADCT 129, Anexos III/IV/V) — e mantém IBS/CBS por fora.
//     Anexo IV: aviso estrutural — a CPP recolhida FORA do DAS não entra no preço (v1, §14.3).
//     Sublimite excedido (LC 123 art. 13-A): o tributo que sai do DAS depende do EIXO do caso — ICMS na
//     revenda/fabricação, ISS na prestação (a repartição da 6ª faixa dos Anexos III/IV/V zera a parcela de
//     ISS: sem a linha sintética o ISS municipal não voltaria em lugar NENHUM). Linha INCLUDED sintética na
//     estrutura de HOJE/2026 e, em 2027–2032 (A5), com alíquota × fracaoIcmsVigente / fracaoIssVigente
//     (pleno 2027–28; ×0,9..0,6 depois; nada em 2033) + aviso do eixo.
//   • SIMPLES com item prevalente ST/monofásico (A6 — segregação de receitas, LC 123 art. 18 §4-A): as
//     parcelas segregadas saem do DAS enquanto o tributo antigo existe (6i, D-6i-5) — st a parcela de ICMS
//     ainda vigente no ano, monofásico as de PIS/COFINS até 2026 — numa conta só, `dasDoAno` (simples.ts).
//     Aviso de caso quando ativa. NO EIXO SERVIÇO a
//     segregação (e o regime do item em geral) NÃO alcança a saída: receita de serviço não é ST nem
//     monofásica — o item marcado é da COMPRA (§14.2). Aviso quando o usuário marcou st/monofásico.
//   • ICMS/ISS de saída nos anos 2029-2032: o `fatorVigencia` do catálogo JÁ reduz a alíquota — NUNCA aplicar
//     `fracaoIcmsVigente`/`fracaoIssVigente` por cima (§8/§14.3). No CUSTO a fração entra por
//     `fracaoIcmsQueSai = 1 − fracaoIcmsVigente` (ISS destacado em compra não credita — cumulativo, §14.2).
//   • 2026 (`novoCompensavel`): NUNCA consulta a Calculadora (AC-110) — estrutura de HOJE (set vigente em
//     2026), custo da reforma com tudo zerado (nada sai, IBS/CBS 0) e créditos VELHOS integrais (A1, matriz
//     §4.1) ⇒ custo, preço e crédito do comprador IDÊNTICOS aos de HOJE; o aviso de ano-teste diz isso.
//   • Cada ano roda em try/catch: falha (ex.: Calculadora indisponível) vira ColunaErro com motivo — nunca
//     estimativa silenciosa e nunca derruba os demais anos (AC-110). HOJE não é blindada: erro propaga.
//   • `ResultadoColunas.avisos` = união sem duplicatas dos avisos de caso (repasse ≠ 1, overrides, Simples por
//     dentro, regimes de item mistos, sublimite, piso 0); o aviso de ano-teste (2026) fica só na coluna.

import { AliquotaNaoFixadaError } from '../aliquotas-nominais'
import { Money, Rate, RATE_SCALE, divRound, sumMoney } from '../money'
import { montarEspecTributos, type RegraTributo } from '../preco-catalogo'
import type { EspecTributo, PassoMemoria } from '../preco-engine'
import { ANOS_TRANSICAO, fracaoIcmsVigente, fracaoIssVigente, novoCompensavel, pisCofinsVigente } from '../reforma-transicao'
import { custoLiquidoHoje, custoLiquidoReforma } from './custo-liquido'
import {
  casoDaParcela,
  componentesDaParcela,
  ehMistoDeFato,
  exigeEnquadramentoMisto,
  parcelasOrdenadas,
  pesosDeRateio,
  somarColunas,
  temItensDeOrcamento,
} from './mistas'
import { custoCompradorOperacao, precificarOperacao, type ContextoComprador } from './precificar'
import { aliquotasDoAno, dasDoAno, parcelaIbsCbsNoDas } from './simples'
import {
  ehColunaErro,
  type AliquotasIbsCbs,
  type AliquotasSimplesPrecificacao,
  type CasoPrecificacao,
  type ColunaAno,
  type ColunaPreco,
  type ColunaResultado,
  type Componente,
  type ContextoSimples,
  type ContextoVendedor,
  type FornecedorSimples,
  type Lado,
  type Natureza,
  type Parcela,
  type ProvedoresColunas,
  type RegimeItem,
  type ResultadoColunas,
  type ResultadoCustoLiquido,
  type ResultadoParcela,
} from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10

/** Versão do motor desta fatia — gravada em `precificacao_resultados.engine_version` pela camada de run.
 *  S4 (§15): bump 3a→4a — o `enquadramento_misto` entrou no registro do caso, então o `input_hash` mudou para
 *  TODO caso (inclusive os puros) e os snapshots anteriores precisam ficar distinguíveis; os antigos seguem
 *  rotulados 'preco-operacao-1a'/'preco-operacao-2a'/'preco-operacao-3a' no banco.
 *
 *  5b (§17.8): bump 4a→5b, e a razão aqui é DIFERENTE das anteriores. Nas outras o gatilho foi o
 *  `input_hash` mudar — o próprio hash já separava os mundos. Aqui o hash NÃO muda: o que mudou foi o
 *  SIGNIFICADO do resultado. Sob 4a, 2027+ vinha da alíquota que a Calculadora oficial arbitrava; sob
 *  5b, 2027-2028 vêm da PREMISSA DO ESCRITÓRIO (catálogo, `PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS`) e 2029+
 *  não vêm — ficam bloqueados até o Senado fixar. Mesmo caso, mesmo hash, número com outra origem.
 *  Sem o bump, um snapshot rotulado '4a' poderia ter sido gerado antes OU depois da 5b, e nada no
 *  registro diria qual — num módulo cuja razão de existir é número com premissa declarada e auditável
 *  (REQ-010/NFR-002), isso é perda de rastreio, não detalhe cosmético.
 *
 *  Consequência conferida no banco antes do bump: os 2 casos de produção seguem com número na lista e
 *  seguem exportáveis — `motor_antigo` é 200 COM TARJA, não recusa (§16.6). Muda exatamente 1 caso de
 *  `em_dia` para `motor_antigo`: o recalculado em 15-set sob 4a, que carrega os erros 422 do incidente
 *  e hoje passa como se estivesse em dia.
 *
 *  6d (§22.4): bump 5b→6d, e aqui o gatilho é o da FAMÍLIA ANTIGA — o `input_hash` mudou. O
 *  `pis_cofins_regime` entrou no registro do caso (AC-907), então o hash muda para TODO caso, mesmo os
 *  que nunca verão o campo (Presumido, Simples). É a mesma decisão e o mesmo efeito colateral da
 *  S2/S3/S4, e o bump apenas torna explícito o que o hash já faria: os snapshots anteriores param de
 *  valer e a tela pede recálculo.
 *
 *  6f (30-nov-2026, hub CEATH): bump 6e→6f porque o NÚMERO muda com a mesma entrada — as bases legais
 *  (ver BASE_PIS_COFINS_SEM): PIS/COFINS sem o ICMS (STF Tema 69), IBS/CBS sem ICMS/ISS/PIS/COFINS na
 *  transição (LC 214 art. 12 §2º V), também na compra e no crédito de PIS/COFINS do comprador (Lei
 *  14.592/2023). O hash do caso não muda (nenhum campo novo); é o bump que faz os resultados gravados em
 *  6e virarem `motor_antigo` e a tela pedir recálculo.
 *
 *  6g (30-nov-2026, hub CEATH): bump 6f→6g, de novo porque o NÚMERO muda com a mesma entrada. O hash desta
 *  origem (`inputHashDoCaso`) não muda: o banco dela não tem as duas chaves novas do caso; no hub elas entram no
 *  hash só fora do padrão. Três lacunas antigas: (1) o crédito de PIS/COFINS do vendedor do Lucro
 *  Real passa a ser pela base legal — 9,25% sobre o valor da aquisição sem o ICMS, o ICMS-ST e o IPI creditado,
 *  de qualquer fornecedor, inclusive do Simples (Leis 10.637/10.833 art. 3º; Lei 14.592/2023; ADI SRF 15/2007)
 *  —, e não mais pelo destacado, que segue servindo só à desoneração do fornecedor em 2027; sem crédito na compra
 *  não sujeita ao pagamento (fornecedor regular com PIS e COFINS informados zero; monofásico — §2º II); (2) o ISS do serviço
 *  tomado entra na linha de custo e sai do preço do fornecedor na régua do ADCT 129, com o que fica fora da base
 *  do IBS/CBS da compra (chave `issDaCompra`, ligada por padrão); (3) o ICMS-ST de quem revende como substituído
 *  pode sair da base do PIS/COFINS (STJ Tema 1.125; chave `pisCofinsSemIcmsSt`, desligada por padrão).
 *
 *  6h (02-dez-2026, emenda 6h da revisão adversarial): bump 6g→6h, porque o NÚMERO muda com a mesma entrada e
 *  porque o contrato ganhou campos. Com os campos novos AUSENTES o resultado é o da 6g, salvo as correções que
 *  mudam por definição: o total da nota passa a ser a soma dos arredondados (D-6h-4); o comprador regular de
 *  vendedor do Simples credita o ICMS do DAS também na reforma (LC 123 art. 23 — 2026 volta a ≡ HOJE); a venda
 *  do industrial a consumidor final leva o IPI na base do ICMS (CF art. 155 §2º XI); o rateio pelo custo direto
 *  com item sem custo direto vai em partes iguais; o crédito de PIS/COFINS do comprador leva o IPI que ele não
 *  recupera; e o "Sim" do crédito força só o que o regime do vendedor permite (D-6h-3), valendo também para
 *  despesa direta e rateio. Campos novos: o regime da VENDA no caso e no item (D-6h-1 — revenda substituída,
 *  fabricante substituto com ICMS-ST por fora, fabricante monofásico com alíquotas concentradas, venda isenta
 *  com estorno do crédito de ICMS) e, na linha de custo, o crédito por tributo e a redução de IBS/CBS da compra
 *  (D-6h-2). O hash desta origem só ganha cada chave nova fora do padrão: caso antigo mantém o hash, e é o bump
 *  que faz os resultados da 6g virarem `motor_antigo`.
 *
 *  6i (14-dez-2026, emenda 6i): bump 6h→6i, porque o NÚMERO muda com a mesma entrada e o contrato ganhou campos.
 *  (1) Objetivo novo `keep_invoice_total`: o total da nota é o fixo, e os tributos por fora saem de dentro dele.
 *  (2) O crédito de IBS/CBS no Simples por dentro deixa de ser a alíquota cheia × uma fração digitada (padrão 100%) e
 *  passa a ser o que está no DAS (LC 214 art. 47 §9º II): na compra, pelo anexo e pela RBT12 do fornecedor, dois
 *  campos novos da linha (sem eles, zero, com aviso); no cliente, pelo anexo e pela RBT12 da própria empresa. Com
 *  compra de fornecedor regular ou por fora e vendedor fora do Simples por dentro, o resultado é o da 6h. */
export const ENGINE_VERSION_PRECO_OPERACAO = 'preco-operacao-6i'

/** HOJE = estrutura do set do catálogo vigente em 2026 (§8): o catálogo é a autoridade da ESTRUTURA. */
export const DATA_HOJE_CATALOGO = '2026-06-01'
/** O ano das regras de HOJE, para as funções que respondem por ano (o DAS do Simples). */
const ANO_HOJE = 2026

/** Data de operação de um ano da reforma (meio do ano, mesmo critério de `dataFatoGerador`). */
export function dataDoAno(ano: number): string {
  return `${ano}-06-01`
}

export class ColunasInvalidas extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'ColunasInvalidas'
  }
}

const AVISO_ANO_TESTE = 'ano-teste: IBS/CBS compensável — coluna equivale a HOJE'
// 6h (CALC-9): o preço do Simples por dentro MUDA com o custo (repasse do fornecedor, IBS/CBS das compras sem
// crédito) — o que não muda é o DAS e a ausência de IBS/CBS por fora. O texto antigo ("preço não muda")
// contradizia a tabela em margem-alvo.
const AVISO_POR_DENTRO =
  'Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS'
const AVISO_SUBLIMITE = 'sublimite: ICMS fora do DAS'
// §14.3 (S3): acima do sublimite (LC 123 art. 13-A) o que sai do DAS no eixo SERVIÇO é o ISS municipal, não o
// ICMS — string PRÓPRIA p/ o usuário saber qual tributo passou a ser recolhido por fora (a de ICMS fica
// intocada: comércio/indústria estão em produção).
const AVISO_SUBLIMITE_ISS = 'sublimite: ISS fora do DAS'
// 6i (D-6i-5): a segregação acaba junto com o tributo antigo — o usuário vê o DAS subir e precisa saber por quê.
const AVISO_SEGREGACAO_ST =
  'receita segregada: ST — parcela de ICMS fora do DAS; o IBS que ocupa o lugar dela de 2029 em diante não é segregado'
const AVISO_SEGREGACAO_MONO =
  'receita segregada: monofásico — parcela de PIS/COFINS fora do DAS até 2026; em 2027 o regime acaba (LC 214 art. 542) '
  + 'e a CBS incide na revenda. Combustível continua monofásico (LC 214 art. 172) e não é tratado nesta versão'
const AVISO_ANEXO_II =
  'Anexo II: de 2027 em diante o DAS da indústria sai pelo Anexo I (LC 123 art. 18 §4º I, redação da LC 214); '
  + 'produto com IPI mantido (Zona Franca) continua no Anexo II e não é tratado nesta versão'
// §13.3 (S2): simplificação v1 — o IS incide por fora mas NÃO entra na base de cálculo do IBS/CBS desta versão
const AVISO_IS_BASE_SIMPLIFICADA = 'IS: base simplificada — não composto na base do IBS/CBS (v1)'
// §14.3 (S3): o Anexo IV não tem CPP na repartição do DAS (recolhida À PARTE, LC 123 art. 18 §5º-C) — esse
// custo previdenciário por fora fica FORA da formação do preço na v1. Aviso ESTRUTURAL do anexo (aparece em
// TODAS as colunas, inclusive HOJE — não depende do ano), p/ o preço não parecer completo sem a CPP.
const AVISO_ANEXO_IV_CPP = 'Anexo IV: CPP fora do DAS não entra no preço (v1)'
// §14.2 (S3): o usuário PODE marcar st/monofásico numa linha de `insumo` do caso de serviço (material
// aplicado, combustível, autopeça — tipicamente monofásicos), e essa marcação é da COMPRA. A segregação da
// LC 123 art. 18 §4-A e o monofásico das leis setoriais só alcançam RECEITA DE VENDA DE MERCADORIA: a receita
// de prestação não é ST nem monofásica. Marcou de propósito ⇒ tem de saber que foi ignorada na SAÍDA.
const AVISO_REGIME_ITEM_IGNORADO_SERVICO = 'serviço: ST/monofásico do item comprado não altera o tributo da receita de serviço'
// §14.2 (S3) — LIMITAÇÃO DECLARADA (DP-S3, pendente de decisão): no Lucro Real o motor assume PIS/COFINS
// NÃO-CUMULATIVO (9,25% na saída, com crédito nas entradas). O art. 10 da Lei 10.833 mantém CUMULATIVAS
// (3,65%, SEM crédito) várias receitas que são justamente de serviço — telecom, saúde, educação, TI,
// call center, hotelaria, construção por empreitada. O enquadramento não é dedutível do que o caso informa
// (não há campo p/ marcá-lo até a decisão do Mauro), então AVISAMOS em vez de calcular errado em silêncio.
const AVISO_REAL_SERVICO_CUMULATIVO =
  'Lucro Real: assumido PIS/COFINS não-cumulativo (9,25% com crédito) — receitas de serviço do art. 10 da Lei 10.833 '
  + '(telecom, saúde, educação, TI, call center, hotelaria, construção por empreitada) seguem cumulativas a 3,65% sem crédito: confira o enquadramento'
// §15.6 (S4) — a RBT12 é ÚNICA da empresa (LC 123 art. 18 §1º-A): a segregação por anexo (art. 18 §4º) reparte
// a ALÍQUOTA por atividade, não a base de enquadramento. Acrescentar receita de serviço a um comércio empurra a
// faixa e encarece TAMBÉM o DAS da mercadoria — custo zero avisar, alto valor não descobrir depois.
const AVISO_RBT12_UNICA =
  'Simples misto: a RBT12 é ÚNICA da empresa (LC 123 art. 18 §1º-A) — a receita de um item empurra a faixa e encarece o DAS do outro'
// §15.6 (S4) — LIMITAÇÃO DECLARADA: `sublimiteDoEixo` devolve UM tributo por caso puro; empresa que estoure o
// sublimite com receita de mercadoria E de serviço tem ICMS e ISS fora do DAS ao mesmo tempo, e o consolidado
// aqui é a Σ de dois eixos que a v1 não sabe conciliar. Avisar, nunca calcular calado.
const AVISO_SUBLIMITE_DUPLO =
  'sublimite em dois eixos (ICMS e ISS fora do DAS na mesma empresa) não é expressável nesta versão — confira o recolhimento por fora'
// §15.9 (S4) — retenções na fonte não são tratadas em lugar NENHUM do módulo, e a mista as torna frequentes.
const AVISO_RETENCOES_FORA =
  'operação mista: retenções na fonte (ISS — LC 116 art. 6º; IRRF/CSRF — Lei 10.833 art. 30 / IN RFB 1234) não são tratadas nesta versão'
// §15.2 (S4) — o enquadramento tem DOMÍNIO: ele existe para escolher entre duas bases possíveis, e só há
// duas quando serviço encontra mercadoria. Chegando fora disso (resíduo de uma edição que tirou o item de
// serviço, linha antiga do banco), é IGNORADO — nunca aplicado — e o usuário vê por quê.
const AVISO_ENQUADRAMENTO_FORA_DE_DOMINIO =
  'enquadramento misto informado foi IGNORADO: ele só se aplica quando a nota tem item de serviço E item de mercadoria (§15.2) — sem isso não há duas bases a enquadrar'
// 6f (30-nov-2026) — BASES LEGAIS. Dois tributos não incidem sobre o preço cheio, e o motor calculava como se
// incidissem (achado na comparação com o simulador do e-Auditoria: mesmo caso, mesmas premissas, o resto bate —
// a menos de 1 centavo onde ele arredonda a base antes e o motor faz a divisão exata, G02):
//   · PIS/COFINS da saída SEM o ICMS na base — STF, RE 574.706 (Tema 69; efeitos desde 15/03/2017). Vale no
//     cumulativo (Presumido, 3,65%) e no não cumulativo (Real, 9,25%). O ISS FICA na base por decisão: o STF
//     julgou o Tema 118 (RE 592.616) em 21/10/2026 tirando-o, mas a modulação dos efeitos ficou para os
//     embargos — até ela (e a posição da RFB), a premissa é a conservadora, como no Tema 69 até 2021.
//   · IBS/CBS SEM ICMS, ISS, PIS e COFINS — LC 214/2025 art. 12 §2º V ("de 1º de janeiro de 2026 a 31 de
//     dezembro de 2032"). Em 2033 esses tributos já não estão na coluna e a regra fica inerte sozinha.
// FORA de propósito: o DAS do Simples (a parcela de ICMS/ISS/PIS/COFINS dentro do DAS não é tributo destacado
// na operação, e não há norma que mande tirá-la — o motor não tira), o IS (base própria, já declarada
// simplificada) e os NAO_REFORMADO (natureza desconhecida: ficam na base). O ICMS/ISS sintético do sublimite
// é ICMS/ISS de verdade, recolhido fora do DAS: sai da base como qualquer outro.
const BASE_PIS_COFINS_SEM: readonly string[] = ['ICMS']
const FUNDAMENTO_PIS_COFINS = 'sem ICMS: STF, RE 574.706, Tema 69'
// 6g (30-nov-2026) — ICMS-ST de quem revende como SUBSTITUÍDO. STJ, Tema 1.125 (repetitivo; modulação desde
// 15/03/2017, como o Tema 69): "O ICMS-ST não compõe a base de cálculo da Contribuição ao PIS e da COFINS
// devidas pelo contribuinte substituído". O MONTANTE a tirar (o ST destacado na compra × o que a RFB/PGFN
// aceitam) não está fechado e cada cliente tem a sua posição, por isso é OPÇÃO DO CASO (`pisCofinsSemIcmsSt`,
// desligada por padrão): tira-se da base da saída a Σ do ICMS-ST das linhas de mercadoria revendida em ST — o
// ST que está dentro do preço da unidade. Desligada num caso ST, o aviso abaixo diz que a opção existe.
const FUNDAMENTO_PIS_COFINS_SEM_ST = 'sem ICMS: STF, RE 574.706, Tema 69; sem ICMS-ST: STJ, Tema 1.125'
const FUNDAMENTO_SO_ST = 'sem ICMS-ST: STJ, Tema 1.125' // item ST: ICMS de saída 0, só o ST sai
const ROTULO_ICMS_ST_DA_COMPRA = 'ICMS-ST da compra'
const AVISO_ICMS_ST_NA_BASE =
  'ICMS-ST: a base do PIS/COFINS da venda inclui o ICMS-ST da compra — o STJ (Tema 1.125) permite tirá-lo; é uma opção do caso'
// A opção ligada sem efeito: vendedor do Simples, serviço, ST que não prevalece ou nenhuma linha de mercadoria
// revendida em ST com o ICMS-ST informado. Dito em voz alta para ninguém achar que o ST saiu da base.
// 6h: o COMEÇO da frase é contrato (o hub casa o aviso por ele) — as variantes da 6h só trocam o porquê, depois
// do travessão. Sem o regime da venda no caso, o texto é o da 6g, byte a byte.
const PREFIXO_ICMS_ST_SEM_EFEITO =
  'ICMS-ST: a opção de tirá-lo da base do PIS/COFINS (STJ, Tema 1.125) está ligada, mas não muda nada neste caso'
const AVISO_ICMS_ST_SEM_EFEITO =
  `${PREFIXO_ICMS_ST_SEM_EFEITO} — vale para Presumido ou Real que revende mercadoria em ST com o ICMS-ST informado na compra`
// 6h (D-6h-1): com o regime da VENDA no caso, quem decide se a opção vale é ele, não o prevalente das compras.
// Dois porquês: o regime da venda não é o do substituído (ou o vendedor é do Simples, ou o eixo não é a
// revenda), ou é, mas nenhuma compra de mercadoria em ST trouxe o ICMS-ST informado.
const AVISO_ICMS_ST_SEM_EFEITO_REGIME =
  `${PREFIXO_ICMS_ST_SEM_EFEITO} — ela vale só na revenda com o regime da venda ST, no Presumido ou no Real`
const AVISO_ICMS_ST_SEM_EFEITO_SEM_VALOR =
  `${PREFIXO_ICMS_ST_SEM_EFEITO} — nenhuma compra de mercadoria em ST traz o ICMS-ST informado`
const BASE_IBS_CBS_SEM: readonly string[] = ['ICMS', 'ISS', 'PISCOFINS']
const FUNDAMENTO_IBS_CBS = 'sem ICMS, ISS, PIS e COFINS: LC 214/2025, art. 12, § 2º, V'
const RULE_NAO_REFORMADO = 'nao-reformado@caso' // alíquota vem do caso (BR-103), não do catálogo
const RULE_SUBLIMITE = 'sublimite@lc123-art13a' // linha sintética: ICMS (revenda/fabricação) ou ISS (serviço) fora do DAS
// 6h (D-6h-1) — REGIME DA VENDA. Com `regimeDaSaida` presente, as linhas de compra nunca decidem a saída.
const RULE_ICMS_ST = 'icms-st@lc87-art8' // linha sintética: ICMS-ST retido pelo fabricante substituto (MVA e interna do caso)
// CALC-3: na venda a consumidor final o IPI integra a base do ICMS (o IPI fica fora só entre contribuintes, com
// produto destinado a industrialização ou comercialização — CF art. 155 §2º XI; LC 87 art. 13 §2º)
const FUNDAMENTO_ICMS_COM_IPI = 'com o IPI: venda a consumidor final, CF art. 155, § 2º, XI'
const AVISO_REGIME_ITEM_SO_COMPRA =
  'regime do item comprado (ST ou monofásico) só vale para a compra — a venda segue o regime da venda do caso'
const AVISO_REGIME_SAIDA_SERVICO =
  'serviço: o regime da venda só pode ser normal (receita de prestação não é ST nem monofásica) — o informado foi tratado como normal'
const AVISO_ST_SEM_PARAMETRO =
  'ICMS-ST do substituto não calculado: informe a MVA e a alíquota interna do destino'
const AVISO_ST_CONSUMIDOR_FINAL =
  'venda a consumidor final: sem operação subsequente, não há ICMS-ST a reter (LC 87 art. 8º, II) — só o ICMS próprio'
const AVISO_ST_PISO =
  'ICMS-ST do substituto: o ICMS próprio cobre o imposto da cadeia — ICMS-ST 0 (piso)'
const AVISO_ST_SUBSTITUTO =
  'ICMS-ST retido pelo substituto: por fora (LC 87 art. 8º) — entra no total da nota e no custo do comprador, não credita e fica fora da base do PIS/COFINS e do IBS/CBS'
const AVISO_MONOFASICO_FABRICANTE =
  'fabricante monofásico: PIS/COFINS da venda pelas alíquotas concentradas informadas (Lei 10.147/2000 e afins), sem o ICMS na base (STF Tema 69)'
const AVISO_ESTORNO_ICMS =
  'venda isenta de ICMS: o crédito de ICMS das compras é estornado (LC 87 art. 21, I)'

const RATE_ZERO = Rate.fromScaled(BigInt(0))

// ─── Helpers ──────────────────────────────────────────────────────────────────────────────────────

/** Rate → fração em texto (até 10 casas, sem zeros à direita) — p/ a lista de auditoria (NFR-002). */
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}

/** EIXO do caso (§13.2/§14.2): prestação. Único eixo cujo tributo velho da saída é o ISS (municipal) e cuja
 *  receita não é de mercadoria — as regras de mercadoria (ST/monofásico/sublimite de ICMS) não valem nele.
 *  Naturezas MISTAS não são suportadas na v1 (o custo-liquido rejeita, AC-206), então "contém servico" basta. */
function ehServico(caso: CasoPrecificacao): boolean {
  return caso.naturezas.includes('servico')
}

/** Contexto validado do caso (o que cada regime exige de FORA p/ calcular). */
interface PlanoColunas {
  caso: CasoPrecificacao
  componentes: Componente[]
  prov: ProvedoresColunas
  /** S2 (§13.2): `caso.vendedor` + `caso.naturezas` injetadas — o eixo natureza da matriz de crédito vive no
   *  caso, e o custo-liquido valida/brancheia por ele (fabricacao credita IPI de insumo; natureza não
   *  suportada → CustoLiquidoInvalido, que o try/catch por ano vira ColunaErro). Montado UMA vez aqui. */
  vendedorComNaturezas: ContextoVendedor
  /** presentes ⇔ vendedor SIMPLES; `aliqSimples` como a tabela a dá: o DAS de cada ano (anexo, segregação, por
   *  fora) sai de `dasDoAno` com o `regimeDaReceita` (6i, D-6i-5) */
  simples?: ContextoSimples
  aliqSimples?: AliquotasSimplesPrecificacao
  /** o regime que governa a receita (A6): ST e monofásico segregam no Simples */
  regimeDaReceita: RegimeItem
  /** BR-103: idênticos em todas as colunas */
  naoReformados: EspecTributo[]
  /** ICMS da saída já zerado quando o regime do item prevalente é st/isento (§5.2) */
  icmsSaida: Rate
  /** pis+cofins do regime (fonte única §8), zerado quando monofásico; undefined no SIMPLES */
  pisCofinsSaida?: Rate
  /** 6g (STJ Tema 1.125): ICMS-ST da compra que sai da base do PIS/COFINS da saída — presente só com a opção
   *  do caso ligada, vendedor PRESUMIDO/REAL, eixo de mercadoria, item prevalente ST e valor > 0 */
  icmsStForaDaBasePisCofins?: Money
  avisoMistura?: string
  /** 6h (D-6h-1): o regime da venda já resolvido (campo do caso ou, ausente, o legado das linhas) */
  saida: SaidaResolvida
}

/**
 * 6h (D-6h-1) — o regime da VENDA resolvido UMA vez por caso puro.
 * `prevalente` é o que zera o ICMS (st/isento) ou o PIS/COFINS (monofasico) da saída e segrega o DAS do Simples
 * — a semântica da REVENDA (substituído; alíquota zero) e do legado. Na fabricação, `st` e `monofasico` NÃO zeram
 * nada: o substituto paga o ICMS próprio e retém o ST por fora; o fabricante monofásico paga a alíquota maior.
 */
interface SaidaResolvida {
  prevalente: RegimeItem
  /** mistura de regimes (legado) ou regime de compra ignorado no serviço */
  aviso?: string
  /** avisos próprios da 6h (regime do item só vale para a compra, ST sem parâmetro, etc.) */
  avisos: string[]
  /** fabricação + `st`, B2B, com MVA e alíquota interna: o ICMS-ST retido por fora */
  substituto?: { mva: Rate; interna: Rate }
  /** fabricação + `st`: o comprador é o substituído e não credita ICMS */
  vendaSubstituta: boolean
  /** fabricação + `monofasico`, fora do Simples: pis + cofins concentradas */
  pisCofinsMonofasico?: Rate
  /** venda isenta de ICMS (revenda ou fabricação): estorno do crédito de ICMS das compras */
  estornaIcms: boolean
}

/** 6h: a linha de item com regime de compra ST ou monofásico — com o regime da venda informado, ele só vale p/ a
 *  compra (emenda: "insumo marcado st/monofasico num caso de fabricação: aviso"). O isento fica de fora porque a
 *  emenda não o cita: ele já não credita ICMS pela matriz, e é só isso que o regime da compra governa. */
function linhaDeItemMarcada(c: Componente): boolean {
  return (c.tipo === 'mercadoria_revenda' || c.tipo === 'insumo') && (c.regimeItem === 'st' || c.regimeItem === 'monofasico')
}

/**
 * 6h (D-6h-1) — resolve o regime da VENDA. AUSENTE = legado 6g byte a byte (`prevalenteDeSaida`). Presente, as
 * linhas de compra não decidem a saída (o regime delas só governa o crédito da compra):
 *   serviço    — só `normal`; outro valor → aviso e tratado como normal.
 *   revenda    — o próprio campo faz o papel do prevalente (st/isento zeram o ICMS, monofasico o PIS/COFINS, e o
 *                Simples segrega st e monofasico). SEM estorno no `isento`: a emenda o prevê só na fabricação —
 *                e é o que mantém o número dos casos de revenda antigos que o hub migra com o regime prevalente.
 *   fabricacao — st: ICMS próprio normal + ICMS-ST por fora (sem MVA ou sem interna: aviso; consumidor final:
 *                sem ST, aviso — LC 87 art. 8º II: o ST é das operações subsequentes, e "conforme a lei" é a
 *                decisão D-6h-1); monofasico: alíquotas concentradas (Presumido e Real; ausentes → recusa
 *                MONOFASICO_SEM_ALIQUOTA; no Simples, DAS normal); isento: ICMS 0 e estorno do crédito de ICMS.
 */
function resolverSaida(caso: CasoPrecificacao, componentes: Componente[]): SaidaResolvida {
  const regime = caso.regimeDaSaida
  if (regime === undefined) {
    const { prevalente, aviso } = prevalenteDeSaida(caso, componentes)
    return { prevalente, aviso, avisos: [], vendaSubstituta: false, estornaIcms: false }
  }
  if (ehServico(caso)) {
    const legado = prevalenteDeSaida(caso, componentes) // 'normal', com o aviso do item de compra marcado
    return {
      prevalente: 'normal',
      aviso: legado.aviso,
      avisos: regime === 'normal' ? [] : [AVISO_REGIME_SAIDA_SERVICO],
      vendaSubstituta: false,
      estornaIcms: false,
    }
  }
  if (!caso.naturezas.includes('fabricacao')) {
    // revenda: o substituído (st), a revenda a alíquota zero (monofasico) e a venda isenta (ICMS da saída 0) — o
    // campo É o prevalente, e as linhas de compra não pesam mais nele
    return { prevalente: regime, avisos: [], vendaSubstituta: false, estornaIcms: false }
  }
  // fabricação
  const avisos: string[] = componentes.some(linhaDeItemMarcada) ? [AVISO_REGIME_ITEM_SO_COMPRA] : []
  switch (regime) {
    case 'isento':
      return { prevalente: 'isento', avisos: [...avisos, AVISO_ESTORNO_ICMS], vendaSubstituta: false, estornaIcms: true }
    case 'st': {
      if (caso.cliente.tipo === 'b2c') {
        return { prevalente: 'normal', avisos: [...avisos, AVISO_ST_CONSUMIDOR_FINAL], vendaSubstituta: true, estornaIcms: false }
      }
      if (!caso.mvaSt || !caso.icmsInternoDestino) {
        return { prevalente: 'normal', avisos: [...avisos, AVISO_ST_SEM_PARAMETRO], vendaSubstituta: true, estornaIcms: false }
      }
      return {
        prevalente: 'normal',
        avisos,
        substituto: { mva: caso.mvaSt, interna: caso.icmsInternoDestino },
        vendaSubstituta: true,
        estornaIcms: false,
      }
    }
    case 'monofasico': {
      if (caso.vendedor.regime === 'SIMPLES') {
        // no Simples o fabricante monofásico recolhe pelo DAS normal, sem segregar (a segregação é da revenda)
        return { prevalente: 'normal', avisos, vendaSubstituta: false, estornaIcms: false }
      }
      if (!caso.pisMonofasico || !caso.cofinsMonofasico) {
        throw new ColunasInvalidas(
          'MONOFASICO_SEM_ALIQUOTA',
          'fabricante monofásico exige as alíquotas concentradas do PIS e da COFINS (Lei 10.147/2000, Lei 10.485/2002 e afins) — sem elas o cálculo não sai',
        )
      }
      return {
        prevalente: 'normal',
        avisos: [...avisos, AVISO_MONOFASICO_FABRICANTE],
        vendaSubstituta: false,
        pisCofinsMonofasico: Rate.fromScaled(caso.pisMonofasico.scaled + caso.cofinsMonofasico.scaled),
        estornaIcms: false,
      }
    }
    default:
      return { prevalente: 'normal', avisos, vendaSubstituta: false, estornaIcms: false }
  }
}

/**
 * 6h (D-6h-1) — a linha do ICMS-ST retido pelo fabricante SUBSTITUTO (LC 87 arts. 6º e 8º, II):
 *   ST = [(P + IPI da saída) × (1 + MVA) × alíquota interna do destino − ICMS próprio] × fração vigente do ICMS
 * com ICMS próprio = P × alíquota de ICMS da saída do caso (também no Simples, que segue com o DAS normal). É
 * linear no preço, então vira uma alíquota EFETIVA exata em escala 30 (`efetivaExata`) — um produto de frações
 * de escala 10 cabe nela sem arredondar (o IPI só existe até 2026, quando a fração é 1). Por fora e
 * NAO_RECUPERAVEL: entra no total da nota e no custo do comprador, não entra na base do PIS/COFINS nem do
 * IBS/CBS do vendedor (não está no preço econômico). De 2029 a 2032 acompanha a régua do ICMS (ADCT 128); em
 * 2033, zero. Piso 0: se o ICMS próprio cobre o da cadeia, não há ST (aviso).
 */
function especIcmsSt(
  plano: PlanoColunas,
  especs: EspecTributo[],
  fracaoVigente: Rate,
  avisos: string[],
): EspecTributo | undefined {
  const sub = plano.saida.substituto
  if (!sub || fracaoVigente.scaled === BigInt(0)) return undefined
  const ipi = especs.find((t) => t.codigo === 'IPI' && t.modo === 'OUTSIDE')?.aliquota.scaled ?? BigInt(0)
  // ICMS próprio do ano: a alíquota do caso × a fração vigente (a mesma régua do catálogo, 1 arredondamento)
  const icmsProprio = fracaoVigente.scaled === RATE_UNIT
    ? plano.caso.icmsSaida.scaled
    : divRound(plano.caso.icmsSaida.scaled * fracaoVigente.scaled, RATE_UNIT)
  // escala 40: f × (1 + IPI) × (1 + MVA) × interna − ICMS próprio
  const cadeia = fracaoVigente.scaled * (RATE_UNIT + ipi) * (RATE_UNIT + sub.mva.scaled) * sub.interna.scaled
  const diferenca = cadeia - icmsProprio * RATE_UNIT * RATE_UNIT * RATE_UNIT
  if (diferenca <= BigInt(0)) {
    avisos.push(AVISO_ST_PISO)
    return undefined
  }
  avisos.push(AVISO_ST_SUBSTITUTO)
  const interna = fracaoVigente.scaled === RATE_UNIT
    ? sub.interna
    : Rate.fromScaled(divRound(sub.interna.scaled * fracaoVigente.scaled, RATE_UNIT))
  return {
    codigo: 'ICMSST',
    aliquota: interna, // a que se mostra: a interna do destino (no ano)
    modo: 'OUTSIDE',
    recuperabilidade: 'NAO_RECUPERAVEL',
    ruleVersion: RULE_ICMS_ST,
    // exata quando a escala 40 desce a 30 sem resto (sempre, com alíquotas de até 10 casas e IPI só onde f = 1)
    efetivaExata: diferenca % RATE_UNIT === BigInt(0) ? diferenca / RATE_UNIT : divRound(diferenca, RATE_UNIT),
  }
}

/** 6h (D-6h-1): a base do ICMS-ST na tela e na memória — (preço + IPI) × (1 + MVA), dos valores já arredondados,
 *  como a NF-e (vBCST). O VALOR do ST segue a divisão exata (G02). */
function comBaseDoIcmsSt(preco: ColunaPreco, plano: PlanoColunas): ColunaPreco {
  const sub = plano.saida.substituto
  const st = preco.tributosPorFora.find((t) => t.codigo === 'ICMSST')
  if (!sub || !st) return preco
  const ipi = sumMoney(preco.tributosPorFora.filter((t) => t.codigo === 'IPI').map((t) => t.valor))
  const base = preco.precoEconomico.add(ipi).applyRate(Rate.fromScaled(RATE_UNIT + sub.mva.scaled))
  const icmsProprio = sumMoney(preco.tributosNoPreco.filter((t) => t.codigo === 'ICMS').map((t) => t.valor))
  return {
    ...preco,
    tributosPorFora: preco.tributosPorFora.map((t) => (t.codigo === 'ICMSST' ? { ...t, base } : t)),
    memoria: [
      ...preco.memoria,
      { rotulo: `Base do ICMS-ST ((preço econômico${ipi.gt(Money.zero()) ? ' + IPI' : ''}) × (1 + MVA ${rateStr(sub.mva)}) — LC 87 art. 8º, II)`, valor: base.toDecimalString() },
      { rotulo: `ICMS-ST = base × interna ${rateStr(st.aliquota)} − ICMS próprio ${icmsProprio.toDecimalString()} (por fora, não credita)`, valor: st.valor.toDecimalString() },
    ],
  }
}

/** 6h (CALC-3): na venda a CONSUMIDOR FINAL do industrial o IPI da saída integra a base do ICMS (CF art. 155 §2º
 *  XI; LC 87 art. 13 §2º) — o ICMS passa a ser alíquota × (P + IPI), e o PIS/COFINS sai sem ESSE ICMS (Tema 69).
 *  Só com a linha IPI por fora na coluna (indústria, até 2026); no Simples o IPI está no DAS e nada muda. */
function comIpiNaBaseDoIcms(especs: EspecTributo[], caso: CasoPrecificacao): EspecTributo[] {
  const temIpi = especs.some((t) => t.codigo === 'IPI' && t.modo === 'OUTSIDE' && t.aliquota.scaled > BigInt(0))
  if (caso.cliente.tipo !== 'b2c' || !temIpi) return especs
  return especs.map((t) => (t.codigo === 'ICMS' && t.modo === 'INCLUDED' && t.aliquota.scaled > BigInt(0)
    ? { ...t, somaNaBase: ['IPI'], fundamentoBase: FUNDAMENTO_ICMS_COM_IPI }
    : t))
}

/** SIMPLES exige contexto do caso E do provedor; PRESUMIDO/REAL exigem o PIS/COFINS do regime (fonte única);
 *  cliente B2B regular com `creditaPisCofins` exige a alíquota do ADQUIRENTE (A4/DP-8). */
function validarContexto(caso: CasoPrecificacao, prov: ProvedoresColunas): Pick<PlanoColunas, 'simples' | 'aliqSimples'> {
  if (caso.cliente.tipo === 'b2b' && caso.cliente.regime === 'REGULAR' && caso.cliente.creditaPisCofins && !prov.pisCofinsComprador) {
    throw new ColunasInvalidas(
      'PISCOFINS_COMPRADOR_AUSENTE',
      'cliente credita PIS/COFINS exige prov.pisCofinsComprador (pis+cofins não-cumulativos — fonte única REAL-LEI-9430, §5.5/DP-8)',
    )
  }
  if (caso.vendedor.regime === 'SIMPLES') {
    if (!caso.vendedor.simples || !prov.simples) {
      throw new ColunasInvalidas(
        'SIMPLES_SEM_CONTEXTO',
        'vendedor SIMPLES exige caso.vendedor.simples (anexo/RBT12/modoReforma) e prov.simples (alíquotas da faixa)',
      )
    }
    return { simples: caso.vendedor.simples, aliqSimples: prov.simples }
  }
  if (!prov.pisCofinsHoje) {
    throw new ColunasInvalidas(
      'PISCOFINS_AUSENTE',
      `vendedor ${caso.vendedor.regime} exige prov.pisCofinsHoje (pis+cofins do parameter_set do regime — fonte única, §8)`,
    )
  }
  return {}
}

/** 6f: marca nas linhas de PIS/COFINS e IBS/CBS o que sai da base delas (ver BASE_PIS_COFINS_SEM). É a
 *  ÚLTIMA coisa antes de formar o preço, com a coluna completa (sublimite e não reformados já dentro).
 *  6g: com `icmsSt` (opção do caso, STJ Tema 1.125), o PIS/COFINS perde também esse VALOR da base. */
function comBasesLegais(especs: EspecTributo[], icmsSt?: Money): EspecTributo[] {
  const saiIcms = especs.some((t) => t.codigo === 'ICMS' && t.modo === 'INCLUDED' && t.aliquota.scaled > BigInt(0))
  return especs.map((t) => {
    if (t.codigo === 'PISCOFINS') {
      return icmsSt
        ? {
            ...t,
            excluiDaBase: BASE_PIS_COFINS_SEM,
            excluiValorDaBase: icmsSt,
            rotuloValorDaBase: ROTULO_ICMS_ST_DA_COMPRA,
            fundamentoBase: saiIcms ? FUNDAMENTO_PIS_COFINS_SEM_ST : FUNDAMENTO_SO_ST,
          }
        : { ...t, excluiDaBase: BASE_PIS_COFINS_SEM, fundamentoBase: FUNDAMENTO_PIS_COFINS }
    }
    if (t.codigo === 'IBS' || t.codigo === 'CBS') {
      return { ...t, excluiDaBase: BASE_IBS_CBS_SEM, fundamentoBase: FUNDAMENTO_IBS_CBS }
    }
    return t
  })
}

/** Linhas `tributo_nao_reformado` → EspecTributo INCLUDED idênticos em todas as colunas (BR-103). */
function montarNaoReformados(componentes: Componente[]): EspecTributo[] {
  return componentes
    .filter((c) => c.tipo === 'tributo_nao_reformado')
    .map((c) => {
      if (!c.aliquotaNoPreco) {
        throw new ColunasInvalidas(
          'ALIQUOTA_NAO_REFORMADO_AUSENTE',
          `"${c.descricao}": tributo_nao_reformado exige aliquotaNoPreco (% sobre o preço — BR-103)`,
        )
      }
      return {
        codigo: `NAO_REFORMADO:${c.descricao}`,
        aliquota: c.aliquotaNoPreco,
        modo: 'INCLUDED' as const,
        recuperabilidade: 'NAO_RECUPERAVEL' as const,
        ruleVersion: RULE_NAO_REFORMADO,
      }
    })
}

/** §13.3 (S2) — filtro efetiva-0: linha OUTSIDE com fonte 'input' e alíquota efetiva 0 significa "não incide
 *  neste caso" (ex.: `is_rate`/`ipi_saida` = 0) — removê-la evita componente R$ 0,00 de ruído no preço/nota.
 *  NUNCA filtra INCLUDED (0 ali é informação: ICMS zerado por ST/isento fica visível na auditoria) nem fonte
 *  'calculadora' (0 vindo da API é anomalia a aparecer, não "não incide"). Pareia por índice: montarEspecTributos
 *  mapeia `regras` 1:1 na mesma ordem. */
function filtrarOutsideInputZero(regras: RegraTributo[], especs: EspecTributo[]): EspecTributo[] {
  return especs.filter(
    (t, i) => !(t.modo === 'OUTSIDE' && regras[i].fonteAliquota === 'input' && t.aliquota.scaled === BigInt(0)),
  )
}

/** 6g: a linha sem o ISS da compra (chave do caso desligada) — o resto do destacado fica como veio. */
function semIssDaCompra(c: Componente): Componente {
  if (c.tributos.iss === undefined) return c
  return { ...c, tributos: { ...c.tributos, iss: undefined } }
}

/** 6g (STJ Tema 1.125): Σ do ICMS-ST das linhas de mercadoria REVENDIDA em ST — o ST que está dentro do preço
 *  da unidade vendida. Insumo não entra (não é revendido: o industrial não é o substituído da saída). */
function icmsStDaRevenda(componentes: Componente[]): Money {
  return sumMoney(
    componentes
      .filter((c) => c.tipo === 'mercadoria_revenda' && c.regimeItem === 'st')
      .map((c) => c.tributos.icmsSt ?? Money.zero()),
  )
}

/** Regime do item PREVALENTE entre as linhas de item — `mercadoria_revenda` e `insumo` (§5.2; §13.3/recon #8:
 *  só mercadoria faria o caso industrial nunca detectar ST/monofásico): maior Σ valorBruto vence; empate →
 *  o que aparece primeiro. Sem linha de item → 'normal' (nada a zerar). Mistura → aviso. */
function regimeItemPrevalente(componentes: Componente[]): { prevalente: RegimeItem; aviso?: string } {
  const mercadorias = componentes.filter((c) => c.tipo === 'mercadoria_revenda' || c.tipo === 'insumo')
  if (mercadorias.length === 0) return { prevalente: 'normal' }
  const somas = new Map<RegimeItem, bigint>()
  for (const c of mercadorias) {
    somas.set(c.regimeItem, (somas.get(c.regimeItem) ?? BigInt(0)) + c.valorBruto.minor)
  }
  let prevalente = mercadorias[0].regimeItem
  let maior = somas.get(prevalente) ?? BigInt(0)
  for (const [regime, soma] of somas) {
    if (soma > maior) {
      prevalente = regime
      maior = soma
    }
  }
  return {
    prevalente,
    aviso: somas.size > 1 ? `linhas com regimes de item diferentes; prevalece ${prevalente}` : undefined,
  }
}

/** §14.2 (S3) — regime do item que governa a SAÍDA, gated pelo EIXO do caso.
 *  A S3 destravou `insumo` no caso de serviço; sem este gate, marcar a COMPRA como monofásica/ST zeraria
 *  em silêncio o PIS/COFINS ou o ICMS da RECEITA e tiraria as parcelas do DAS (segregação art. 18 §4-A) —
 *  regras que existem só p/ receita de venda de MERCADORIA. Receita de prestação nunca é ST nem monofásica:
 *  no eixo servico o prevalente de saída é SEMPRE 'normal', com aviso quando o usuário marcou st/monofásico
 *  (marcou de propósito — não silenciar). Revenda/fabricação: `regimeItemPrevalente` puro, byte a byte. */
function prevalenteDeSaida(
  caso: CasoPrecificacao,
  componentes: Componente[],
): { prevalente: RegimeItem; aviso?: string } {
  if (!ehServico(caso)) return regimeItemPrevalente(componentes)
  const marcou = componentes.some(
    (c) => (c.tipo === 'mercadoria_revenda' || c.tipo === 'insumo') && (c.regimeItem === 'st' || c.regimeItem === 'monofasico'),
  )
  return { prevalente: 'normal', aviso: marcou ? AVISO_REGIME_ITEM_IGNORADO_SERVICO : undefined }
}

/** A6 — segregação de receitas do vendedor SIMPLES (LC 123 art. 18 §4º-A): quanto sai do DAS em cada ano é conta de
 *  `segregadoNoAno`/`dasDoAno` (simples.ts, 6i D-6i-5); aqui só o aviso do caso. Sem segregação → nada. */
function avisoDeSegregacao(aliq: AliquotasSimplesPrecificacao | undefined, prevalente: RegimeItem): string | undefined {
  if (!aliq) return undefined
  if (prevalente === 'st') return AVISO_SEGREGACAO_ST
  return prevalente === 'monofasico' ? AVISO_SEGREGACAO_MONO : undefined
}

/** A5 — sublimite (LC 123 art. 13-A): acima do sublimite o tributo estadual/municipal sai do DAS e é recolhido
 *  POR FORA, então volta como linha INCLUDED sintética no preço. QUAL tributo depende do EIXO: revenda/
 *  fabricação → ICMS; prestação → ISS (Anexos III/IV/V — a 6ª faixa zera a parcela de ISS da repartição, e o
 *  set SERVICO-SIMPLES não tem linha ISS: sem isto o ISS municipal de 2-5% sumiria do preço). Cada um segue a
 *  SUA régua na transição — ADCT 128 p/ o ICMS, ADCT 129 p/ o ISS (mesma tabela, cada tributo cita a sua). */
function sublimiteDoEixo(plano: PlanoColunas): {
  codigo: 'ICMS' | 'ISS'
  aliquota: Rate
  aviso: string
  fracaoVigente: (ano: number) => Rate
} {
  return ehServico(plano.caso)
    ? { codigo: 'ISS', aliquota: plano.caso.issSaida ?? RATE_ZERO, aviso: AVISO_SUBLIMITE_ISS, fracaoVigente: fracaoIssVigente }
    : { codigo: 'ICMS', aliquota: plano.icmsSaida, aviso: AVISO_SUBLIMITE, fracaoVigente: fracaoIcmsVigente }
}

/** EspecTributo[] com a ESTRUTURA DE HOJE (set vigente em 2026): ICMS+PISCOFINS (regular) ou DAS (Simples),
 *  + ICMS extra no sublimite (LC 123 art. 13-A) + não reformados (BR-103). Usada por HOJE e pelo ano 2026. */
function tributosEstruturaHoje(plano: PlanoColunas, regras: RegraTributo[]): { especs: EspecTributo[]; avisos: string[] } {
  const dinamicas: Record<string, Rate> = { ICMS: plano.icmsSaida }
  if (plano.pisCofinsSaida !== undefined) dinamicas.PISCOFINS = plano.pisCofinsSaida
  // hoje e 2026: a mesma conta (nem o anexo nem a segregação mudaram ainda, e não há IBS/CBS a tirar)
  if (plano.aliqSimples) dinamicas.DAS = dasDoAno(plano.aliqSimples, plano.regimeDaReceita, false, ANO_HOJE)
  // §13.3 (S2): o catálogo comanda a ESTRUTURA — os sets INDUSTRIA trazem linha IPI (OUTSIDE/'input') SÓ nas
  // vigências ≤2026 e IS (OUTSIDE/'input') só ≥2027; aqui apenas injetamos a alíquota do caso (ausente = 0 →
  // a linha OUTSIDE 'input' efetiva-0 é filtrada abaixo). Sets sem essas keys (comércio) ignoram as dinâmicas.
  dinamicas.IPI = plano.caso.ipiSaida ?? RATE_ZERO
  dinamicas.IS = plano.caso.isRate ?? RATE_ZERO
  // §14.3 (S3): ISS da saída do prestador — linha INCLUDED/'input' dos sets SERVICO, injetada como o ICMS.
  // Ausente = 0 (comércio/indústria) e, por ser INCLUDED, o filtro efetiva-0 NÃO a remove: ISS 0% fica
  // VISÍVEL na auditoria (0 num INCLUDED é informação, não "não incide").
  dinamicas.ISS = plano.caso.issSaida ?? RATE_ZERO

  const especs = filtrarOutsideInputZero(regras, montarEspecTributos(regras, dinamicas))
  const avisos: string[] = []
  if (plano.aliqSimples?.sublimiteExcedido) {
    const sub = sublimiteDoEixo(plano)
    especs.push({
      codigo: sub.codigo,
      aliquota: sub.aliquota,
      modo: 'INCLUDED',
      recuperabilidade: 'NAO_RECUPERAVEL',
      ruleVersion: RULE_SUBLIMITE,
    })
    avisos.push(sub.aviso)
  }
  // §14.3 (S3): aviso ESTRUTURAL do Anexo IV (CPP fora do DAS) — nasce onde os avisos do Simples de
  // estrutura-HOJE nascem, p/ valer também nas colunas HOJE e 2026.
  if (plano.simples?.anexo === 'IV') avisos.push(AVISO_ANEXO_IV_CPP)
  // 6h (D-6h-1): ICMS-ST do fabricante substituto, por fora, com o ICMS inteiro (hoje e 2026)
  const st = especIcmsSt(plano, especs, Rate.fromScaled(RATE_UNIT), avisos)
  if (st) especs.push(st)
  // 6h (CALC-3): IPI na base do ICMS na venda a consumidor final
  const comIpi = comIpiNaBaseDoIcms(especs, plano.caso)
  return { especs: comBasesLegais([...comIpi, ...plano.naoReformados], plano.icmsStForaDaBasePisCofins), avisos }
}

/** Fecha uma coluna: forma o preço no objetivo (§5.4), calcula o comprador (§5.5) e a lista de auditoria. */
function fecharColuna(
  plano: PlanoColunas,
  lado: Lado,
  ano: number | undefined,
  custo: ResultadoCustoLiquido,
  especs: EspecTributo[],
  aliqIbsCbsAno: Rate | undefined,
  avisosExtras: string[],
  /** §19.1: só a coluna de reforma ≥2027 tem premissa nominal — HOJE e 2026 passam undefined, e isso
   *  é o correto: lá a alíquota é da própria API, não é premissa nossa. */
  premissaNominais?: string,
): ColunaResultado {
  const { caso } = plano
  const preco = comBaseDoIcmsSt(precificarOperacao({
    custoLiquido: custo.custoLiquido,
    matriz: caso.matriz,
    tributos: especs,
    objetivo: caso.objetivo,
    precoHoje: caso.precoHoje,
    lucroAlvo: caso.lucroAlvo,
  }), plano)
  const ctx: ContextoComprador = {
    lado,
    vendedorRegime: caso.vendedor.regime,
    // parcelaIcms 0 quando a receita é ST (A6): o comprador não credita o que não está no DAS
    vendedorSimples: plano.simples && plano.aliqSimples
      ? {
          modoReforma: plano.simples.modoReforma,
          parcelaIcms: plano.regimeDaReceita === 'st' ? RATE_ZERO : aliquotasDoAno(plano.aliqSimples, ano ?? ANO_HOJE).parcelaIcms,
        }
      : undefined,
    aliqIbsCbsAno,
    creditoSimplesPorDentroFrac: caso.creditoSimplesPorDentroFrac,
    // 6i (D-6i-3): o IBS/CBS que está no DAS da própria empresa — só por dentro e só de 2027 em
    // diante (hoje e em 2026 o DAS não tem IBS nem CBS)
    ...(lado === 'reforma' && ano !== undefined && !novoCompensavel(ano) && plano.simples?.modoReforma === 'por_dentro' && plano.aliqSimples
      ? { parcelaIbsCbsNoDasAno: parcelaIbsCbsNoDas(plano.aliqSimples, ano) }
      : {}),
    // A4/DP-8: alíquota do ADQUIRENTE (fonte única REAL-LEI-9430) + gate de vigência do ano (§5.3)
    pisCofinsCompradorRate: plano.prov.pisCofinsComprador,
    pisCofinsVigenteAno: lado === 'hoje' || ano === undefined ? true : pisCofinsVigente(ano),
    // 6h (CALC-1): a régua do ICMS do ano governa o crédito do ICMS do DAS (LC 123 art. 23) na reforma
    ...(lado === 'reforma' && ano !== undefined ? { fracaoIcmsVigenteAno: fracaoIcmsVigente(ano) } : {}),
    // 6h (D-6h-1): comprador do fabricante substituto não credita ICMS
    ...(plano.saida.vendaSubstituta ? { saidaSubstituta: true } : {}),
  }
  const comprador = custoCompradorOperacao(preco, caso.cliente, ctx)
  const regras = especs.map((t) => ({
    codigo: t.codigo,
    aliquota: rateStr(t.aliquota),
    modo: t.modo,
    ruleVersion: t.ruleVersion,
  }))
  return {
    lado,
    ano,
    custo,
    preco,
    comprador,
    regras,
    // Ausente vira AUSENTE, nunca string vazia: '' significaria "consultou e não achou premissa", que é
    // uma afirmação diferente de "não existe premissa neste ano" (ausência ≠ zero, a regra da casa).
    ...(premissaNominais ? { premissaAliquotasNominais: premissaNominais } : {}),
    avisos: [...custo.avisos, ...avisosExtras],
  }
}

/** 6i (D-6i-2): quanto de IBS e CBS o FORNECEDOR do Simples por dentro recolhe no DAS em cada ano — a tabela é a do
 *  catálogo, resolvida pela camada de run. Linha com os dados e sem o provedor é defeito de quem chama: falha alto. */
function parcelaDoFornecedor(plano: PlanoColunas, ano: number): (f: FornecedorSimples) => Rate {
  return (fornecedor) => {
    if (!plano.prov.simplesDoFornecedor) {
      throw new ColunasInvalidas('SIMPLES_DO_FORNECEDOR_AUSENTE', 'linha com fornecedorSimples exige prov.simplesDoFornecedor (tabela do Simples do catálogo)')
    }
    return parcelaIbsCbsNoDas(plano.prov.simplesDoFornecedor(fornecedor), ano)
  }
}

// ─── Colunas ──────────────────────────────────────────────────────────────────────────────────────

/** Coluna HOJE (§5.1): custo pela matriz §4.1/§13.2 + estrutura do set vigente em 2026 (§8). */
function colunaHoje(plano: PlanoColunas): ColunaResultado {
  const { especs, avisos } = tributosEstruturaHoje(plano, plano.prov.regrasDoAno(DATA_HOJE_CATALOGO))
  const custo = custoLiquidoHoje(plano.componentes, plano.vendedorComNaturezas)
  return fecharColuna(plano, 'hoje', undefined, custo, especs, undefined, avisos)
}

/** Ano 2026 (compensável, §5.3): NUNCA consulta a Calculadora; estrutura de HOJE; custo com tudo zerado
 *  (nada sai da base, IBS/CBS 0) + créditos velhos integrais (A1) ⇒ coluna ≡ HOJE (custo, preço e crédito
 *  do comprador — o ICMS INCLUDED credita pelo A2) + aviso de ano-teste. Sem crédito embutido no comprador. */
function coluna2026(plano: PlanoColunas, ano: number): ColunaResultado {
  const { caso } = plano
  const { especs, avisos } = tributosEstruturaHoje(plano, plano.prov.regrasDoAno(dataDoAno(ano)))
  const custo = custoLiquidoReforma(plano.componentes, plano.vendedorComNaturezas, {
    ano,
    aliqIbsCbs: RATE_ZERO,
    repasseFornecedorFrac: caso.repasseFornecedorFrac,
    creditoSimplesPorDentroFrac: caso.creditoSimplesPorDentroFrac,
    parcelaIbsCbsNoDas: parcelaDoFornecedor(plano, ano),
    fracaoIcmsQueSai: RATE_ZERO,
    fracaoIssQueSai: RATE_ZERO, // 6g: em 2026 nada sai do preço do fornecedor (ADCT 129 começa em 2029)
    pisCofinsIpiSaem: false,
  })
  return fecharColuna(plano, 'reforma', ano, custo, especs, undefined, [...avisos, AVISO_ANO_TESTE])
}

/** Ano 2027+ (§5.2/§5.3): IBS/CBS da Calculadora (separados), ICMS reduzido pelo `fatorVigencia` do catálogo,
 *  DAS por dentro (preservado, sem IBS/CBS) ou por fora (reduzido), custo com as frações do ano. */
async function colunaReforma(plano: PlanoColunas, ano: number): Promise<ColunaResultado> {
  const { caso } = plano
  const aliq: AliquotasIbsCbs = await plano.prov.aliqIbsCbs(ano)
  let regras = plano.prov.regrasDoAno(dataDoAno(ano))
  const dinamicas: Record<string, Rate> = { ICMS: plano.icmsSaida, IBS: aliq.ibs, CBS: aliq.cbs }
  // §13.3 (S2): IS (OUTSIDE/'input') existe nos sets INDUSTRIA/SERVICO nas vigências ≥2027 — alíquota do caso
  // (0/ausente = não sujeito → linha filtrada). IPI injetado por simetria: nenhum set ≥2027 o traz (o catálogo
  // comanda).
  dinamicas.IPI = plano.caso.ipiSaida ?? RATE_ZERO
  dinamicas.IS = plano.caso.isRate ?? RATE_ZERO
  // §14.3 (S3): ISS INCLUDED nos sets SERVICO até 2032 — a rampa 2029-2032 (×0,9..0,6) JÁ vem do fatorVigencia
  // do catálogo (nunca aplicar fracaoIssVigente por cima — mesma regra do ICMS, §8); de 2033 a linha some do
  // set. Ausente = 0 (comércio/indústria; INCLUDED 0 fica visível — ver tributosEstruturaHoje).
  dinamicas.ISS = plano.caso.issSaida ?? RATE_ZERO
  const avisos: string[] = []
  // §14.3 (S3): aviso estrutural do Anexo IV em TODAS as colunas (par do ponto em tributosEstruturaHoje)
  if (plano.simples?.anexo === 'IV') avisos.push(AVISO_ANEXO_IV_CPP)

  if (plano.simples && plano.aliqSimples) {
    if (plano.simples.modoReforma === 'por_dentro') {
      // §5.2/LC 214 art. 41: IBS/CBS NÃO vai por fora (sai do preço): fica no DAS
      regras = regras.filter((r) => r.codigo !== 'IBS' && r.codigo !== 'CBS')
      avisos.push(AVISO_POR_DENTRO)
    }
    dinamicas.DAS = dasDoAno(plano.aliqSimples, plano.regimeDaReceita, plano.simples.modoReforma === 'por_fora', ano)
    if (plano.aliqSimples.desde2027) avisos.push(AVISO_ANEXO_II)
  }

  const especs = filtrarOutsideInputZero(regras, montarEspecTributos(regras, dinamicas))
  // §13.3 (S2): IS incidindo na coluna → avisar a simplificação v1 (IS por fora, mas NÃO composto na base do
  // IBS/CBS — compor as bases é evolução futura). Só quando o caso está de fato sujeito (is_rate > 0).
  if ((caso.isRate?.scaled ?? BigInt(0)) > BigInt(0) && especs.some((t) => t.codigo === 'IS')) {
    avisos.push(AVISO_IS_BASE_SIMPLIFICADA)
  }
  // A5 — sublimite (LC 123 art. 13-A): o tributo fora do DAS segue o VELHO na transição — pleno em 2027–2028,
  // × fracaoIcmsVigente/fracaoIssVigente em 2029–2032 (ADCT 128/129), extinto de 2033 (nada a injetar).
  // §14.3 (S3): no eixo servico o tributo é o ISS, com a régua do ISS (ver sublimiteDoEixo).
  if (plano.aliqSimples?.sublimiteExcedido) {
    const sub = sublimiteDoEixo(plano)
    const fracao = sub.fracaoVigente(ano)
    if (fracao.scaled > BigInt(0)) {
      especs.push({
        codigo: sub.codigo,
        aliquota: Rate.fromScaled(divRound(sub.aliquota.scaled * fracao.scaled, RATE_UNIT)), // 1 arredondamento
        modo: 'INCLUDED',
        recuperabilidade: 'NAO_RECUPERAVEL',
        ruleVersion: RULE_SUBLIMITE,
      })
      avisos.push(sub.aviso)
    }
  }
  // 6h (D-6h-1): ICMS-ST do fabricante substituto — acompanha a régua do ICMS (ADCT 128), zero em 2033
  const st = especIcmsSt(plano, especs, fracaoIcmsVigente(ano), avisos)
  if (st) especs.push(st)
  especs.push(...plano.naoReformados)
  const especsComBase = comBasesLegais(comIpiNaBaseDoIcms(especs, caso), plano.icmsStForaDaBasePisCofins)
  const custo = custoLiquidoReforma(plano.componentes, plano.vendedorComNaturezas, {
    ano,
    aliqIbsCbs: aliq.total,
    repasseFornecedorFrac: caso.repasseFornecedorFrac,
    creditoSimplesPorDentroFrac: caso.creditoSimplesPorDentroFrac,
    parcelaIbsCbsNoDas: parcelaDoFornecedor(plano, ano),
    fracaoIcmsQueSai: Rate.fromScaled(RATE_UNIT - fracaoIcmsVigente(ano).scaled),
    // 6g: o ISS do serviço TOMADO sai do preço do fornecedor na régua do ADCT 129 (a mesma do DAS, ver
    // parcelaIbsCbsNoDas); o que ainda fica sai da base do IBS/CBS da compra (LC 214 art. 12 §2º V)
    fracaoIssQueSai: Rate.fromScaled(RATE_UNIT - fracaoIssVigente(ano).scaled),
    pisCofinsIpiSaem: !pisCofinsVigente(ano),
  })
  return fecharColuna(plano, 'reforma', ano, custo, especsComBase, aliq.total, avisos, aliq.ruleVersionNominais)
}

/**
 * Caso PURO (uma natureza, SEM itens de orçamento): o caminho das fatias 1a/2a/3a, EM PRODUÇÃO — byte a byte.
 * Toda a S4 vive fora daqui; esta função nunca vê parcela nem enquadramento. Também é ela que roda CADA item
 * decomposto (o item já chega como caso de natureza pura), e é por isso que o motor profundo não mudou.
 */
async function calcularColunasPuras(
  caso: CasoPrecificacao,
  componentes: Componente[],
  prov: ProvedoresColunas,
  anos: readonly number[] = ANOS_TRANSICAO,
): Promise<ResultadoColunas> {
  const contexto = validarContexto(caso, prov)
  // 6g: ISS da compra é chave do caso, LIGADA por padrão (ausente = considera). Desligada, o ISS informado nas
  // linhas é ignorado em todas as colunas — o número volta a ser o de antes da 6g, como se o campo não existisse.
  const componentesDoCaso = caso.issDaCompra === false ? componentes.map(semIssDaCompra) : componentes
  const naoReformados = montarNaoReformados(componentesDoCaso)
  // §14.2 (S3): no eixo servico o regime do item da COMPRA não governa a saída (ver prevalenteDeSaida)
  // 6h (D-6h-1): com o regime da VENDA informado no caso, nenhuma linha de compra governa a saída (resolverSaida)
  const saida = resolverSaida(caso, componentesDoCaso)
  const { prevalente, aviso: avisoMistura } = saida
  // A6: vendedor SIMPLES com receita prevalente st/monofásico → parcelas segregadas fora do DAS
  const avisoSegregacao = avisoDeSegregacao(contexto.aliqSimples, prevalente)
  // 6g (STJ Tema 1.125): só quem revende como substituído e paga PIS/COFINS sobre a receita (Presumido/Real), e
  // só quando há o que tirar (Σ do ICMS-ST das linhas de revenda em ST > 0) — é essa a condição do efeito, do
  // aviso de "a opção existe" e do aviso de "ligada sem efeito".
  // 6h (D-6h-1): com o regime da VENDA no caso (o hub sempre o manda), "revende como substituído" é ele valer
  // `st` numa revenda — `resolverSaida` o devolve como prevalente; na fabricação o `st` é o substituto, que não
  // é o alcançado pelo Tema 1.125, e o prevalente sai 'normal'. O montante segue o da 6g: o ICMS-ST informado nas
  // compras de mercadoria em ST.
  const stAplicavel = prevalente === 'st' && !ehServico(caso)
    && (caso.vendedor.regime === 'PRESUMIDO' || caso.vendedor.regime === 'REAL')
  const icmsStDaCompra = stAplicavel ? icmsStDaRevenda(componentesDoCaso) : Money.zero()
  const stTemEfeito = icmsStDaCompra.gt(Money.zero())

  const plano: PlanoColunas = {
    caso,
    componentes: componentesDoCaso,
    prov,
    // §13.2 (S2): injeção ÚNICA das naturezas do caso no contexto do vendedor — o custo-liquido é quem valida
    // e ramifica por natureza (fabricacao credita IPI de insumo hoje; não suportada → erro explícito, AC-206).
    // 6g: no Lucro Real, as alíquotas do crédito de PIS/COFINS na compra (fonte única REAL-LEI-9430) — o
    // crédito passa a ser pela base legal, e não pelo PIS/COFINS destacado pelo fornecedor.
    vendedorComNaturezas: {
      ...caso.vendedor,
      naturezas: caso.naturezas,
      ...(caso.vendedor.regime === 'REAL' && prov.pisCofinsCreditoVendedor
        ? { aliquotasCreditoPisCofins: prov.pisCofinsCreditoVendedor }
        : {}),
      // 6h (D-6h-1): venda isenta de ICMS — estorno do crédito de ICMS de toda linha (LC 87 art. 21 I)
      ...(saida.estornaIcms ? { estornaCreditoIcms: true } : {}),
    },
    simples: contexto.simples,
    aliqSimples: contexto.aliqSimples,
    regimeDaReceita: prevalente,
    naoReformados,
    // §5.2: st (ICMS retido na compra) e isento zeram o ICMS da saída; monofásico zera o PIS/COFINS da saída
    // 6h: na fabricação o `st` é o SUBSTITUTO (ICMS próprio normal) e o `monofasico` o FABRICANTE (alíquotas
    // concentradas) — `resolverSaida` já devolve o prevalente 'normal' e as alíquotas próprias nesses casos
    icmsSaida: prevalente === 'st' || prevalente === 'isento' ? RATE_ZERO : caso.icmsSaida,
    pisCofinsSaida: prov.pisCofinsHoje === undefined
      ? undefined
      : saida.pisCofinsMonofasico ?? (prevalente === 'monofasico' ? RATE_ZERO : prov.pisCofinsHoje),
    ...(caso.pisCofinsSemIcmsSt === true && stTemEfeito ? { icmsStForaDaBasePisCofins: icmsStDaCompra } : {}),
    avisoMistura,
    saida,
  }

  const hoje = colunaHoje(plano)
  const anosCalculados = await Promise.all(
    [...anos].map(async (ano): Promise<ColunaAno> => {
      try {
        return novoCompensavel(ano) ? coluna2026(plano, ano) : await colunaReforma(plano, ano)
      } catch (e) {
        // §17.9: separa "quebrou" de "a lei ainda não fixou". `instanceof`, não casamento de texto —
        // a frase do erro é redação e muda; a classe é contrato. Qualquer outra exceção é `falha`,
        // que é o lado ALTO: o desconhecido grita, nunca é silenciado por omissão.
        const causa = e instanceof AliquotaNaoFixadaError ? 'aguardando_lei' : 'falha'
        return { lado: 'reforma', ano, erro: true, motivo: (e as Error).message, causa }
      }
    }),
  )
  anosCalculados.sort((a, b) => (a.ano ?? 0) - (b.ano ?? 0))

  // União dos avisos de caso (sem duplicatas, ordem de aparição); o de ano-teste é só da coluna 2026
  const avisos: string[] = []
  const acumular = (a: string) => {
    if (a !== AVISO_ANO_TESTE && !avisos.includes(a)) avisos.push(a)
  }
  if (avisoMistura) acumular(avisoMistura)
  saida.avisos.forEach(acumular)
  if (avisoSegregacao) acumular(avisoSegregacao)
  // 6g: caso ST com a opção do Tema 1.125 desligada — a pessoa precisa saber que ela existe; e ligada sem
  // efeito, que ela não tirou nada
  if (stTemEfeito && caso.pisCofinsSemIcmsSt !== true) acumular(AVISO_ICMS_ST_NA_BASE)
  if (!stTemEfeito && caso.pisCofinsSemIcmsSt === true) {
    // 6h (D-6h-1): com o regime da venda no caso, o porquê é dito por ele; sem ele, a frase da 6g, byte a byte
    acumular(caso.regimeDaSaida === undefined
      ? AVISO_ICMS_ST_SEM_EFEITO
      : stAplicavel ? AVISO_ICMS_ST_SEM_EFEITO_SEM_VALOR : AVISO_ICMS_ST_SEM_EFEITO_REGIME)
  }
  // §14.2/DP-S3: prestador no Lucro Real — declara a premissa da não-cumulatividade (ver a constante).
  // Vale p/ TODAS as colunas (é do enquadramento da receita, não do ano), por isso nasce no nível do caso.
  // §22.5 (6d): o aviso deixou de ser "limitação declarada" e virou PEDIDO DE RESPOSTA — some
  // quando o contador respondeu, dos dois jeitos. `pisCofinsCumulativo === undefined` é 'ninguém
  // olhou'; `false` é 'olhei e é não-cumulativo'. Os dois calculam igual e só um ainda pergunta.
  if (
    ehServico(caso) && caso.vendedor.regime === 'REAL'
    && caso.vendedor.pisCofinsCumulativo === undefined
  ) acumular(AVISO_REAL_SERVICO_CUMULATIVO)
  hoje.avisos.forEach(acumular)
  for (const col of anosCalculados) {
    if (!ehColunaErro(col)) col.avisos.forEach(acumular)
  }

  return { hoje, anos: anosCalculados, avisos }
}

// ─── S4 (§15) — OPERAÇÕES MISTAS: decompor, rodar puro, somar ─────────────────────────────────────
// `calcularColunas` passa a ser TRANSPARENTE: caso puro segue o caminho acima byte a byte; caso misto é
// decomposto em N casos puros (mistas.ts), cada um roda o pipeline que já está em produção, e o consolidado é
// a Σ por grandeza. O motor profundo não muda — `resolverEixo` continua rejeitando natureza mista e passa a
// ser a guarda que PROVA que a decomposição aconteceu.

/** Provedores DESTA parcela (§15.4/§15.6): a família do catálogo é a da natureza do item (a estrutura de
 *  tributos da mercadoria não é a do serviço) e o Simples roda com o ANEXO do item (segregação por atividade,
 *  LC 123 art. 18 §4º). Ausentes os resolvedores por natureza/anexo, cai nos do caso — compat 1a/2a/3a. */
function provedoresDaParcela(prov: ProvedoresColunas, parcela: Parcela): ProvedoresColunas {
  return {
    ...prov,
    regrasDoAno: prov.regrasDoAnoPorNatureza?.(parcela.natureza) ?? prov.regrasDoAno,
    simples: parcela.simplesAnexo && prov.simplesPorAnexo ? prov.simplesPorAnexo(parcela.simplesAnexo) : prov.simples,
  }
}

function rotuloDoItem(p: Parcela): string {
  return `item ${p.ordem} (${p.natureza}) ${p.descricao}`.trimEnd()
}

/** Os subitens da LC 116 informados pelo usuário, VERBATIM — é a defesa do enquadramento em fiscalização. */
function subitensInformados(parcelas: Parcela[]): string {
  const distintos = [...new Set(parcelas.map((p) => p.lc116Subitem).filter((s): s is string => !!s))]
  return distintos.length === 0 ? '' : ` — LC 116 subitem ${distintos.join(', ')}`
}

/**
 * §15.2 — o enquadramento SÓ tem domínio quando serviço encontra mercadoria: é aí que existem duas bases
 * possíveis (ICMS × ISS) e a licitude de separá-las depende da ressalva da LC 116. Fora daí ele não governa
 * nada, e aplicá-lo mesmo assim CALCULA ERRADO: um {revenda, fabricacao} com `icms_total` colapsava numa
 * parcela só e devolvia 29.988,47 no lugar dos 29.147,08 decompostos.
 *
 * Aqui o motor IGNORA (com aviso) em vez de recusar. A escolha é deliberada: a tela, a zod e a RPC já anulam
 * o valor fora de domínio, então o único jeito de ele chegar até aqui é um dado ANTIGO — e o desfecho certo
 * para dado antigo é calcular o caso corretamente avisando, não deixar de calcular. É a mesma disciplina da
 * D1: informação fora do seu domínio é INERTE (a alíquota herdada de outra família também é), nunca fatal.
 */
function enquadramentoAplicavel(caso: CasoPrecificacao): CasoPrecificacao['enquadramentoMisto'] {
  return exigeEnquadramentoMisto(caso) ? caso.enquadramentoMisto : undefined
}

/** O enquadramento respondido pelo usuário vira AVISO com o subitem citado: o sistema não classifica, ele
 *  pergunta e registra (§15.2). Sem isso a memória não defende a escolha de repartir (nem a de não repartir).
 *  Recebe o enquadramento APLICÁVEL (já filtrado por domínio), nunca o campo cru do caso. */
function avisoEnquadramento(enquadramento: CasoPrecificacao['enquadramentoMisto'], parcelas: Parcela[]): string {
  const sub = subitensInformados(parcelas)
  switch (enquadramento) {
    case 'bases_separadas_lc116_ressalva':
      return `enquadramento bases_separadas_lc116_ressalva: bases separadas por item — serviço da lista da LC 116 COM ressalva (exceto o fornecimento de mercadorias)${sub}`
    case 'contratos_autonomos':
      return `enquadramento contratos_autonomos: bases separadas por item — negócios juridicamente distintos na mesma proposta${sub}`
    case 'icms_total':
      return `enquadramento icms_total: base ÚNICA de ICMS sobre o total — serviço fora da lista, absorvido como despesa acessória (LC 87 art. 13 §1º II)${sub}`
    case 'iss_total':
      return `enquadramento iss_total: base ÚNICA de ISS sobre o total — item da lista SEM ressalva, a mercadoria é absorvida na base do serviço${sub}`
    default:
      // Inalcançável pelos chamadores: os dois só chamam com `enquadramentoMisto` definido (quem não
      // respondeu e precisava responder já parou em ENQUADRAMENTO_OBRIGATORIO; quem não precisava não
      // recebe nota nem aviso de enquadramento). Fica como rede — nunca como texto que o usuário lê.
      return 'enquadramento misto não informado'
  }
}

/** Σ dos valores informados (ausentes ignorados); nenhum informado → undefined. */
function somaOpcional(valores: Array<Money | undefined>): Money | undefined {
  const presentes = valores.filter((v): v is Money => v !== undefined)
  return presentes.length === 0 ? undefined : sumMoney(presentes)
}

/**
 * §15.2 — `icms_total`/`iss_total` COLAPSAM o caso numa natureza PURA: a operação tem UMA base só e o custo do
 * outro item é absorvido (entra inteiro, sem rateio). O caso puro nasce do PRIMEIRO item da natureza que
 * governa — dele vêm as alíquotas de saída — e o preço/lucro-alvo do agregado é a Σ dos itens (`preco_hoje` do
 * caso é derivado, §15.3). Daí em diante é o caminho de hoje, sem `porParcela`.
 */
function colapsarParaPuro(
  caso: CasoPrecificacao,
  parcelas: Parcela[],
  enquadramento: 'icms_total' | 'iss_total',
): { caso: CasoPrecificacao; parcela: Parcela; avisos: string[] } {
  const alvo: Natureza[] = enquadramento === 'iss_total' ? ['servico'] : ['revenda', 'fabricacao']
  const governante = parcelas.find((p) => alvo.includes(p.natureza))
  if (!governante) {
    // Invariante, não caminho de usuário: só se chega aqui com o enquadramento DENTRO do domínio dele
    // (serviço E mercadoria entre os itens), e aí o item que governa existe por construção — nas duas
    // direções. Fica como rede: se um dia o filtro de domínio sair, a falha é ruidosa e não um número.
    throw new ColunasInvalidas(
      'ENQUADRAMENTO_INCOMPATIVEL',
      `enquadramento ${enquadramento} exige um item de natureza [${alvo.join(' | ')}] no orçamento`,
    )
  }
  const avisos = [avisoEnquadramento(enquadramento, parcelas)]
  const irmaos = parcelas.filter((p) => alvo.includes(p.natureza))
  if (irmaos.length > 1) {
    // A base é única, mas os itens dessa natureza podem ter alíquotas próprias: o usuário precisa saber qual
    // prevaleceu (repartir é o OUTRO enquadramento — aqui, por decisão dele, há um tributo só).
    avisos.push(
      `enquadramento ${enquadramento}: ${irmaos.length} itens da mesma natureza — prevalecem as alíquotas do ${rotuloDoItem(governante)}`,
    )
  }
  return {
    caso: {
      ...casoDaParcela(caso, governante),
      precoHoje: caso.precoHoje ?? somaOpcional(parcelas.map((p) => p.precoHoje)),
      lucroAlvo: caso.lucroAlvo ?? somaOpcional(parcelas.map((p) => p.lucroAlvo)),
    },
    parcela: governante,
    avisos,
  }
}

/**
 * §15.6 — sublimite nos DOIS eixos, detectado pela ESTRUTURA do resultado, não pelo TEXTO do aviso.
 * A linha sintética do sublimite (LC 123 art. 13-A) carrega `ruleVersion === RULE_SUBLIMITE` e o código do
 * tributo que saiu do DAS ('ICMS' no eixo mercadoria, 'ISS' no de serviço) — contrato de auditoria (NFR-002).
 * Casar duas strings de aviso funcionava, mas quebraria EM SILÊNCIO (nenhum teste falharia, o aviso apenas
 * sumiria) na primeira vez que alguém reescrevesse o texto de `AVISO_SUBLIMITE`/`AVISO_SUBLIMITE_ISS`; a
 * ruleVersion e o código do tributo não mudam sem que os dourados 1a/2a/3a apontem.
 */
function eixosComSublimite(porParcela: ResultadoParcela[]): Set<string> {
  const codigos = new Set<string>()
  for (const p of porParcela) {
    for (const t of p.colunas.hoje.preco.tributosNoPreco) {
      if (t.ruleVersion === RULE_SUBLIMITE) codigos.add(t.codigo)
    }
  }
  return codigos
}

/** Caso com ITENS DE ORÇAMENTO que REPARTE (§15.4): um caso puro por item, cada um com a sua família de
 *  catálogo e o seu anexo, e o consolidado é a Σ por grandeza com `porParcela` preenchido. Sequencial de
 *  propósito: a ordem do orçamento é a ordem da memória e dos avisos — resultado idêntico em toda rodada. */
async function calcularColunasMistas(
  caso: CasoPrecificacao,
  componentes: Componente[],
  prov: ProvedoresColunas,
  anos: readonly number[],
  parcelas: Parcela[],
  enquadramento: CasoPrecificacao['enquadramentoMisto'],
): Promise<ResultadoColunas> {
  const criterio = pesosDeRateio(componentes, parcelas, caso.objetivo)
  const porParcela: ResultadoParcela[] = []
  for (const parcela of parcelas) {
    const colunas = await calcularColunasPuras(
      casoDaParcela(caso, parcela),
      componentesDaParcela(componentes, parcela, parcelas),
      provedoresDaParcela(prov, parcela),
      anos,
    )
    porParcela.push({ ordem: parcela.ordem, natureza: parcela.natureza, descricao: parcela.descricao, colunas })
  }

  // Há rateio a explicar só a partir de DOIS itens: com um item todo custo é dele, e a nota viraria ruído.
  const temRateio = parcelas.length > 1
  const misturaDeFato = ehMistoDeFato(caso)
  const notas: PassoMemoria[] = [
    ...(enquadramento ? [{ rotulo: 'Enquadramento (§15.2)', valor: avisoEnquadramento(enquadramento, parcelas) }] : []),
    ...(temRateio ? [{ rotulo: 'Rateio dos custos comuns (Lei 10.833 art. 3º §8º)', valor: criterio.criterio }] : []),
  ]
  const res = somarColunas(porParcela, notas)

  // 6g: o "ligada sem efeito" de uma parcela (a de serviço, por exemplo) não vale para a operação quando outra
  // parcela tirou o ICMS-ST da base — no consolidado ele sai, e o item continua com o seu aviso
  const stSaiuEmAlgumItem = porParcela.some((p) =>
    p.colunas.hoje.preco.memoria.some((m) => m.rotulo.includes(ROTULO_ICMS_ST_DA_COMPRA)))
  // 6h: pelo começo da frase — as variantes da 6h (regime da venda) só trocam o porquê
  const avisos = res.avisos.filter((a) => !(stSaiuEmAlgumItem && a.startsWith(PREFIXO_ICMS_ST_SEM_EFEITO)))
  const acumular = (a: string) => {
    if (!avisos.includes(a)) avisos.push(a)
  }
  if (enquadramento) acumular(avisoEnquadramento(enquadramento, parcelas))
  // Enquadramento fora do domínio dele: ignorado, e dito em voz alta (silêncio aqui seria o número mudar
  // sem ninguém saber por quê — foi assim que o {revenda, fabricacao} com icms_total colapsava).
  else if (caso.enquadramentoMisto) acumular(AVISO_ENQUADRAMENTO_FORA_DE_DOMINIO)
  // §15.4: proxy pelo custo é APROXIMAÇÃO DECLARADA — repartir a receita pelo custo é justamente o que a
  // definição do produto proíbe; quando é o único critério disponível, o usuário tem de ver que foi ele.
  if (temRateio && criterio.aproximado) acumular(`rateio dos custos comuns: ${criterio.criterio}`)
  // Avisos da MISTURA (não da mera existência de itens): numa nota de duas mercadorias eles seriam ruído.
  if (misturaDeFato) {
    acumular(AVISO_RETENCOES_FORA)
    if (caso.vendedor.regime === 'SIMPLES') acumular(AVISO_RBT12_UNICA)
  }
  // §15.6: os dois eixos estourando o sublimite ao mesmo tempo — lido da ESTRUTURA (ver eixosComSublimite)
  const eixos = eixosComSublimite(porParcela)
  if (eixos.has('ICMS') && eixos.has('ISS')) acumular(AVISO_SUBLIMITE_DUPLO)

  return { ...res, avisos }
}

/**
 * Calcula a coluna HOJE + uma coluna por ano de `anos` (default: a transição completa 2026→2033).
 * Cada ano roda isolado: falha vira `ColunaErro {ano, erro, motivo}` sem derrubar os demais (AC-110);
 * 2026 nunca consulta a Calculadora. `ResultadoColunas.avisos` = união sem duplicatas dos avisos de caso.
 *
 * S4 (§15): o gatilho da decomposição é HAVER ITENS DE ORÇAMENTO (`parcelas` não-vazio), não a contagem de
 * naturezas — duas mercadorias com NCM/ST diferentes são dois itens com alíquotas próprias (§15.3), e contar
 * naturezas as descartava em silêncio. `enquadramentoMisto` é exigido — e SÓ é aplicado — quando serviço se
 * mistura a mercadoria (§15.2): `icms_total`/`iss_total` COLAPSAM para um caso puro (uma base só) e os demais
 * REPARTEM em N casos puros somados por grandeza, com `porParcela` preenchido. Fora desse domínio o campo é
 * IGNORADO com aviso (nunca colapsa um {revenda, fabricacao}, que são duas bases de ICMS).
 * Caso SEM parcelas: caminho 1a/2a/3a intocado, byte a byte.
 */
export async function calcularColunas(
  caso: CasoPrecificacao,
  componentes: Componente[],
  prov: ProvedoresColunas,
  anos: readonly number[] = ANOS_TRANSICAO,
): Promise<ResultadoColunas> {
  if (!temItensDeOrcamento(caso)) return calcularColunasPuras(caso, componentes, prov, anos)

  const parcelas = parcelasOrdenadas(caso)
  if (exigeEnquadramentoMisto(caso) && !caso.enquadramentoMisto) {
    throw new ColunasInvalidas(
      'ENQUADRAMENTO_OBRIGATORIO',
      'operação mista exige enquadramento_misto (bases_separadas_lc116_ressalva | contratos_autonomos | icms_total | iss_total): '
      + 'mista NÃO implica repartir — a separação de bases só é lícita com serviço da lista da LC 116 COM ressalva (§15.2)',
    )
  }
  // O enquadramento só COLAPSA dentro do domínio dele (serviço + mercadoria): fora, é ignorado e o caso
  // reparte normalmente, com o aviso dizendo que a resposta antiga não foi aplicada.
  const enquadramento = enquadramentoAplicavel(caso)
  if (enquadramento === 'icms_total' || enquadramento === 'iss_total') {
    const colapso = colapsarParaPuro(caso, parcelas, enquadramento)
    const res = await calcularColunasPuras(colapso.caso, componentes, provedoresDaParcela(prov, colapso.parcela), anos)
    const avisos = [...res.avisos]
    for (const a of [...colapso.avisos, AVISO_RETENCOES_FORA]) if (!avisos.includes(a)) avisos.push(a)
    return { ...res, avisos }
  }
  return calcularColunasMistas(caso, componentes, prov, anos, parcelas, enquadramento)
}
