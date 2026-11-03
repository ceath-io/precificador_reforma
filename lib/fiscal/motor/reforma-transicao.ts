// Precificação na TRANSIÇÃO da Reforma, ano a ano (2026→2033) — para SERVIÇOS em regime REGULAR
// (Presumido/Real). PURO/determinístico: a alíquota IBS/CBS de cada ano (o lado NOVO, com toda a rampa) é
// INJETADA (na prática vem da Calculadora oficial — conector #187); aqui só modelamos o lado VELHO que
// desmonta e compomos o tributo de saída do ano, reusando o motor de precificação (P1).
//
// Cronograma (LC 214/2025, EC 132/2023 ADCT arts. 128/129 — ver reference_reforma_transicao):
//   • PIS/COFINS: plenos em 2026; EXTINTOS a partir de 2027.
//   • ISS: pleno 2026-2028; ×0,9/0,8/0,7/0,6 em 2029-2032; extinto em 2033.
//   • IBS/CBS: vem da Calculadora por ano; em 2026 é ano-teste COMPENSÁVEL → custo novo ≈ 0 (não conta).
//   • Comprador B2B credita só o IBS/CBS (lado novo) efetivamente cobrado; ISS/PIS-COFINS (cumulativos) não.

import { Money, Rate, RATE_SCALE, divRound } from './money'
import {
  precificarServico, margemHoje, type DepsPrecificacao, type ResultadoPrecificacao,
} from './precificacao'

const RATE_UNIT = BigInt(10) ** RATE_SCALE

export const ANOS_TRANSICAO = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033] as const

/** Fração do ISS ainda vigente no ano (ADCT art. 128): pleno até 2028; 0,9/0,8/0,7/0,6 em 2029-2032; 0 de 2033. */
export function fracaoIssVigente(ano: number): Rate {
  if (ano <= 2028) return Rate.fromFractionString('1')
  if (ano >= 2033) return Rate.fromFractionString('0')
  const tabela: Record<number, string> = { 2029: '0.9', 2030: '0.8', 2031: '0.7', 2032: '0.6' }
  return Rate.fromFractionString(tabela[ano])
}

/** PIS/COFINS vigentes só até 2026 (extintos a partir de 2027). */
export function pisCofinsVigente(ano: number): boolean {
  return ano <= 2026
}

/**
 * Fração do ICMS ainda vigente no ano — MESMA tabela do ISS (ADCT art. 128 reduz ICMS e ISS juntos:
 * 0,9/0,8/0,7/0,6 em 2029-2032, extintos em 2033; spec v2 §5.3). Delega a `fracaoIssVigente` de propósito:
 * uma tabela só, sem duas fontes de verdade. Uso na v2: parcela do Simples POR FORA (§5.2) — nunca em cima do
 * `fatorVigencia` do catálogo (§8: não aplicar as duas reduções).
 */
export function fracaoIcmsVigente(ano: number): Rate {
  return fracaoIssVigente(ano)
}

/** IPI vigente só até 2026: ZERADO a partir de 2027 (exceto ZFM — fora do escopo; spec v2 §4.3/§5.3). */
export function ipiVigente(ano: number): boolean {
  return ano <= 2026
}

/** IBS/CBS de 2026 é ano-teste COMPENSÁVEL (custo líquido ≈ 0) → não conta como custo novo na precificação. */
export function novoCompensavel(ano: number): boolean {
  return ano === 2026
}

/** Combina duas frações (Rate × Rate) em uma só, com arredondamento — p/ ISS efetivo = issRate × fração. */
function combinarRate(a: Rate, b: Rate): Rate {
  return Rate.fromScaled(divRound(a.scaled * b.scaled, RATE_UNIT))
}

export interface EntradaTransicao {
  custoLiquido: Money // custo econômico líquido do vendedor
  precoHoje: Money // preço financeiro atual (base da margem a preservar)
  issRate: Rate // ISS sobre a venda, hoje (ex.: 0,05)
  pisCofinsRate: Rate // PIS/COFINS sobre a venda, hoje (Presumido cumulativo 0,0365; Real conforme apuração)
  clienteTipo: 'b2b' | 'b2c' // B2B credita o IBS/CBS; B2C não
  // Fração do IBS/CBS que o comprador B2B credita (LC 214 art. 47): 1,0 = crédito CHEIO (regime regular ou
  // Simples "POR FORA"); < 1,0 = Simples "POR DENTRO" (crédito LIMITADO ao embutido no DAS — nº pendente CGSN,
  // por isso é ENTRADA, não hard-code). Ausente = 1,0. Ignorado em B2C (não credita).
  creditoCompradorFrac?: Rate
}

export interface LinhaTransicao {
  ano: number
  erro: boolean
  motivo?: string
  aliqNova?: Rate // alíquota efetiva IBS/CBS do ano (da Calculadora); undefined em erro/2026
  resultado?: ResultadoPrecificacao // preço/margem/lucro (vendedor) + custo líquido do comprador
}

export interface ProjecaoTransicao {
  margemAlvo: Rate // margem do vendedor HOJE, preservada ano a ano
  linhas: LinhaTransicao[]
}

/** Compõe o tributo de saída do ano: IBS/CBS (novo, exceto 2026 compensável) + ISS×fração + PIS/COFINS. */
export function depsTransicaoAno(
  ano: number,
  aliqNova: Rate,
  issRate: Rate,
  pisCofinsRate: Rate,
  clienteTipo: 'b2b' | 'b2c',
  creditoCompradorFrac?: Rate, // fração creditável ao B2B (por dentro < 1,0); default 1,0 (regular/por fora)
): DepsPrecificacao {
  const issEfetivo = combinarRate(issRate, fracaoIssVigente(ano))
  const fracCredito = clienteTipo === 'b2c'
    ? Rate.fromFractionString('0')
    : (creditoCompradorFrac ?? Rate.fromFractionString('1'))
  const novoValido = !novoCompensavel(ano)
  return {
    tributoSaida: (preco) => {
      const novo = novoValido ? preco.applyRate(aliqNova) : Money.zero()
      const iss = preco.applyRate(issEfetivo)
      const pisCofins = pisCofinsVigente(ano) ? preco.applyRate(pisCofinsRate) : Money.zero()
      return novo.add(iss).add(pisCofins)
    },
    // comprador credita só o IBS/CBS efetivamente cobrado no ano (não os tributos velhos, cumulativos)
    creditoComprador: (preco) => (novoValido ? preco.applyRate(aliqNova).applyRate(fracCredito) : Money.zero()),
  }
}

/**
 * Precifica um serviço ano a ano na transição, preservando a MARGEM DE HOJE do vendedor. `aliqNovaDoAno`
 * é injetada (consulta a Calculadora oficial e devolve a alíquota efetiva IBS/CBS do ano) — pura/testável.
 * Robusta: um ano cuja consulta falhe vira linha `erro` (com motivo), sem derrubar os demais.
 */
export async function precificarTransicao(
  entrada: EntradaTransicao,
  anos: readonly number[],
  aliqNovaDoAno: (ano: number) => Promise<Rate>,
): Promise<ProjecaoTransicao> {
  const { custoLiquido, precoHoje, issRate, pisCofinsRate, clienteTipo, creditoCompradorFrac } = entrada
  // margem de HOJE = base a preservar. Tributo de hoje = ISS + PIS/COFINS plenos (sem IBS/CBS).
  const tributoHoje = precoHoje.applyRate(issRate).add(precoHoje.applyRate(pisCofinsRate))
  const margemAlvo = margemHoje(precoHoje, tributoHoje, custoLiquido)

  const linhas = await Promise.all(
    anos.map(async (ano): Promise<LinhaTransicao> => {
      try {
        // 2026 é ano-teste COMPENSÁVEL: o IBS/CBS não entra no custo → nem consultamos a Calculadora (deixa
        // 2026 imune a uma indisponibilidade da API) e aliqNova fica undefined, honrando o contrato.
        const aliqNova = novoCompensavel(ano) ? undefined : await aliqNovaDoAno(ano)
        const deps = depsTransicaoAno(ano, aliqNova ?? Rate.fromFractionString('0'), issRate, pisCofinsRate, clienteTipo, creditoCompradorFrac)
        const resultado = precificarServico(
          { custoLiquido, objetivo: 'keep_margin_percent', margemAlvo, precoHoje },
          deps,
        )
        return { ano, erro: false, aliqNova, resultado }
      } catch (e) {
        return { ano, erro: true, motivo: (e as Error).message }
      }
    }),
  )
  linhas.sort((a, b) => a.ano - b.ano)
  return { margemAlvo, linhas }
}
