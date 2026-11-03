'use client'

// Criação de caso (1a comércio + 2a indústria + 3a serviço + 4a mista): empresa + produto + NATUREZA
// PRINCIPAL (radio revenda × fabricação × serviço, §13.4/§14.5) + as demais naturezas quando a operação
// é MISTA (§15.3) + regime (sugerido pelo cadastro, sobrescrevível) e, no SIMPLES, anexo/RBT12/modo na
// reforma. O caso nasce com UMA linha de custo placeholder do tipo coerente com a natureza principal
// (mercadoria × insumo × mão de obra; validation exige ≥ 1 componente) e, na mista, com UM ITEM DE
// ORÇAMENTO por natureza marcada — a edição fina (preços, alíquotas por item) é na tela do caso.

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { fmtCnpj } from '@/lib/empresa/doc'
import { salvarCaso } from '../actions'
import { NATUREZA_LABEL, REGIME_LABEL } from '../_lib/format'
import { ENQUADRAMENTO_MISTO_OPCOES } from '../_lib/types'
import type {
  EmpresaPrecificacaoPick, EnquadramentoMisto, Natureza, RegimeVendedor, SimplesAnexo, SimplesModoReforma,
} from '../_lib/types'

interface Props {
  empresas: EmpresaPrecificacaoPick[]
  /** empresaId → regime sugerido pelo cadastro (null = cadastro não define; obriga escolha). */
  regimeSugerido: Record<string, RegimeVendedor | null>
  /** ?empresa=<id> (vindo do cadastro da empresa): já chega selecionada. */
  empresaInicial?: string
}

const inputCls = 'campo'
const labelCls = 'rotulo'

const REGIMES: RegimeVendedor[] = ['SIMPLES', 'PRESUMIDO', 'REAL']
const ANEXOS: SimplesAnexo[] = ['I', 'II', 'III', 'IV', 'V']

// S3 (§14.5): naturezas criáveis — as 3. Extract<> quebra o build aqui se o enum do motor mudar, em
// vez de na RPC em runtime. S4: a mista é a combinação delas (a principal manda no anexo sugerido e no
// tipo da 1ª linha de custo; cada natureza marcada vira um ITEM do orçamento).
type NaturezaCriavel = Extract<Natureza, 'revenda' | 'fabricacao' | 'servico'>
const NATUREZAS_CRIAVEIS: Array<{ valor: NaturezaCriavel; rotulo: string }> = [
  { valor: 'revenda', rotulo: 'Comércio (revenda)' },
  { valor: 'fabricacao', rotulo: 'Indústria (fabricação)' },
  { valor: 'servico', rotulo: 'Serviço (prestação)' },
]

/** Descrição inicial do item do orçamento (o usuário renomeia na tela do caso). */
const DESCRICAO_ITEM: Record<NaturezaCriavel, string> = {
  revenda: 'Mercadoria (edite)',
  fabricacao: 'Produto fabricado (edite)',
  servico: 'Serviço (edite)',
}

/** §15.6: no Simples cada item do orçamento tem o SEU anexo (segregação por atividade, LC 123 art. 18
 *  §4º) — sem isso a instalação seria tributada no Anexo I do comércio. O caso nasce com o anexo
 *  coerente com a natureza de cada item (o do caso vale para a natureza principal), e a tela do caso
 *  deixa trocar (serviço pode ser IV, ou V com Fator R abaixo de 28%). */
const ANEXO_POR_NATUREZA: Record<NaturezaCriavel, SimplesAnexo> = {
  revenda: 'I',
  fabricacao: 'II',
  servico: 'III',
}

export function NovoCasoForm({ empresas, regimeSugerido, empresaInicial }: Props) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [erro, setErro] = useState<string | null>(null)

  const inicialValida = empresaInicial && empresas.some((e) => e.id === empresaInicial) ? empresaInicial : ''
  const [empresaId, setEmpresaId] = useState(inicialValida)
  const [nome, setNome] = useState('')
  const [unidade, setUnidade] = useState('')
  const [natureza, setNatureza] = useState<NaturezaCriavel>('revenda') // default = comércio (1a)
  // S4 (§15.3): as OUTRAS naturezas vendidas no mesmo orçamento — vazio = caso puro (1a/2a/3a).
  const [naturezasExtras, setNaturezasExtras] = useState<NaturezaCriavel[]>([])
  const [enquadramento, setEnquadramento] = useState<EnquadramentoMisto | ''>('')
  const [regime, setRegime] = useState<RegimeVendedor | ''>(inicialValida ? (regimeSugerido[inicialValida] ?? '') : '')
  // SIMPLES: a natureza sugere o anexo (I comércio, II indústria — §13.1); RBT12 e modo são obrigatórios.
  const [anexo, setAnexo] = useState<SimplesAnexo>('I')
  const [rbt12, setRbt12] = useState('')
  const [modo, setModo] = useState<SimplesModoReforma | ''>('')

  const semRegimeCadastral = empresaId !== '' && regimeSugerido[empresaId] == null

  function aoEscolherEmpresa(id: string) {
    setEmpresaId(id)
    setRegime(id ? (regimeSugerido[id] ?? '') : '')
  }

  /** Trocar a natureza re-sugere o anexo coerente (I × II × III) — sugestão: o select continua editável
   *  (serviço pode ser IV, ou V quando o Fator R fica abaixo de 28% — a nota fica no hint do anexo).
   *  A principal sai das extras: natureza repetida não cria item nenhum e a zod recusa. */
  function aoEscolherNatureza(n: NaturezaCriavel) {
    setNatureza(n)
    setAnexo(n === 'servico' ? 'III' : n === 'fabricacao' ? 'II' : 'I')
    setNaturezasExtras((prev) => prev.filter((x) => x !== n))
  }

  function alternarExtra(n: NaturezaCriavel) {
    setNaturezasExtras((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]))
  }

  // A principal PRIMEIRO: é ela que dá a ordem dos itens do orçamento e o tipo da 1ª linha de custo.
  const naturezasDoCaso: NaturezaCriavel[] = [natureza, ...naturezasExtras]
  const ehMisto = naturezasDoCaso.length > 1
  // §15.2: só a mistura de serviço com mercadoria pode ter duas bases — e aí o enquadramento é obrigatório.
  const exigeEnquadramento =
    naturezasDoCaso.includes('servico') &&
    (naturezasDoCaso.includes('revenda') || naturezasDoCaso.includes('fabricacao'))

  function validarLocal(): string | null {
    if (!empresaId) return 'Selecione uma empresa.'
    if (!nome.trim()) return 'Informe o nome do produto.'
    if (!regime) return 'Escolha o regime do vendedor.'
    if (exigeEnquadramento && !enquadramento) {
      return 'Escolha o enquadramento da operação mista (serviço + mercadoria na mesma nota).'
    }
    if (regime === 'SIMPLES') {
      if (!rbt12.trim()) return 'Informe a RBT12 do Simples.'
      if (!modo) return 'Escolha o modo do Simples na reforma (por dentro ou por fora).'
    }
    return null
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const v = validarLocal()
    if (v) return setErro(v)
    setErro(null)
    start(async () => {
      const r = await salvarCaso(null, {
        empresa_id: empresaId,
        regime_vendedor: regime,
        simples_anexo: regime === 'SIMPLES' ? anexo : null,
        simples_rbt12: regime === 'SIMPLES' ? rbt12.trim() : null,
        simples_modo_reforma: regime === 'SIMPLES' ? modo : null,
        nome: nome.trim(),
        unidade: unidade.trim() || null,
        // Município do fato gerador para a Calculadora: o do cadastro da empresa (premissa EXPLÍCITA,
        // editável na tela do caso) — sem ele o cálculo cairia no padrão da instalação.
        municipio_ibge: empresas.find((e) => e.id === empresaId)?.municipio_ibge ?? null,
        naturezas: naturezasDoCaso,
        // S4 (§15.3): na mista o caso já nasce com UM ITEM por natureza marcada — sem item não há o que
        // decompor (a zod recusa). Caso puro nasce sem item nenhum: é o caminho 1a/2a/3a, intocado.
        parcelas: ehMisto
          ? naturezasDoCaso.map((n, i) => ({
              ordem: i,
              natureza: n,
              descricao: DESCRICAO_ITEM[n],
              // no Simples o anexo do item é OBRIGATÓRIO (§15.6): o item da natureza principal nasce
              // com o anexo escolhido acima, os demais com o coerente com a sua atividade
              simples_anexo:
                regime === 'SIMPLES' ? (n === natureza ? anexo : ANEXO_POR_NATUREZA[n]) : null,
            }))
          : [],
        enquadramento_misto: exigeEnquadramento ? enquadramento : null,
        // validation exige ≥ 1 componente com valor > 0 — linha placeholder do TIPO coerente com a
        // natureza (S2: fabricação parte de um insumo; S3: serviço parte da mão de obra — o custo
        // dominante da prestação, e o tipo que NUNCA credita, BR-101)
        componentes: [
          {
            descricao:
              natureza === 'servico' ? 'Mão de obra (edite)'
              : natureza === 'fabricacao' ? 'Insumo (edite)'
              : 'Mercadoria (edite)',
            tipo:
              natureza === 'servico' ? 'mao_de_obra'
              : natureza === 'fabricacao' ? 'insumo'
              : 'mercadoria_revenda',
            valor_bruto: '1,00',
            observacao:
              'Linha inicial criada junto com o caso — edite a descrição, o valor e os tributos destacados na tela do caso.',
          },
        ],
      })
      // salvarCaso pode voltar ok + aviso (Calculadora indisponível): se o caso existe, segue pra tela dele.
      if (!r.casoId) return setErro(r.error ?? 'Falha ao criar o caso.')
      router.push(`/precificacao/${r.casoId}`)
    })
  }

  return (
    <form onSubmit={submit} className="cartao space-y-5 p-6 sm:p-8">
      <div>
        <label htmlFor="prec-empresa" className={labelCls}>
          Empresa
        </label>
        <select
          id="prec-empresa"
          className={inputCls}
          value={empresaId}
          onChange={(e) => aoEscolherEmpresa(e.target.value)}
        >
          <option value="">— Selecione —</option>
          {empresas.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.nome_empresa}
              {emp.cnpj ? ` — ${fmtCnpj(emp.cnpj)}` : ''}
            </option>
          ))}
        </select>
        {empresas.length === 0 && (
          <p className="mt-1 text-xs text-[var(--warn-fg)]">Nenhuma empresa ativa cadastrada. Cadastre em Empresas.</p>
        )}
      </div>

      <div>
        <span className={labelCls}>Natureza principal da operação</span>
        <div className="flex flex-wrap items-center gap-4">
          {NATUREZAS_CRIAVEIS.map((n) => (
            <label key={n.valor} className="flex items-center gap-1.5 text-sm text-[var(--fg)]">
              <input
                type="radio"
                name="prec-natureza"
                checked={natureza === n.valor}
                onChange={() => aoEscolherNatureza(n.valor)}
              />
              {n.rotulo}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[var(--muted)]">
          Manda no anexo sugerido do Simples e no tipo da primeira linha de custo.
        </p>
      </div>

      {/* S4 (§15.3): operação MISTA = itens separados na mesma proposta, cada um com a sua régua. */}
      <div>
        <span className={labelCls}>Operação mista (opcional)</span>
        <div className="flex flex-wrap items-center gap-4">
          {NATUREZAS_CRIAVEIS.filter((n) => n.valor !== natureza).map((n) => (
            <label key={n.valor} className="flex items-center gap-1.5 text-sm text-[var(--fg)]">
              <input
                type="checkbox"
                checked={naturezasExtras.includes(n.valor)}
                onChange={() => alternarExtra(n.valor)}
              />
              Também vende {NATUREZA_LABEL[n.valor].toLowerCase()} no mesmo orçamento
            </label>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-[var(--muted)]">
          Cada natureza marcada nasce como um ITEM do orçamento, precificado com a sua própria régua
          (ICMS na mercadoria, ISS no serviço) — o preço final é a soma dos itens.
        </p>
      </div>

      {exigeEnquadramento && (
        <div className="border border-[var(--border)] bg-[var(--surface)] p-3">
          <label htmlFor="prec-enquadramento" className={labelCls}>Enquadramento da operação mista</label>
          <select
            id="prec-enquadramento"
            className={inputCls}
            value={enquadramento}
            onChange={(e) => setEnquadramento(e.target.value as EnquadramentoMisto | '')}
          >
            <option value="">— Escolha —</option>
            {ENQUADRAMENTO_MISTO_OPCOES.map((o) => (
              <option key={o.valor} value={o.valor}>{o.rotulo}</option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            Misturar serviço e mercadoria não implica repartir: separar bases só é lícito com serviço da
            lista da LC 116 <strong>com ressalva</strong>. O sistema não classifica por você.
          </p>
          <ul className="mt-2 space-y-1.5">
            {ENQUADRAMENTO_MISTO_OPCOES.map((o) => (
              <li key={o.valor} className="text-[11px] text-[var(--muted)]">
                <span className="font-semibold text-[var(--fg)]">{o.rotulo}:</span> {o.explicacao}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="prec-nome" className={labelCls}>
            Nome do produto
          </label>
          <input
            id="prec-nome"
            className={inputCls}
            placeholder="Ex.: Parafuso sextavado 3/8"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={200}
          />
        </div>
        <div>
          <label htmlFor="prec-unidade" className={labelCls}>
            Unidade (opcional)
          </label>
          <input
            id="prec-unidade"
            className={inputCls}
            placeholder="Ex.: un, cx, kg"
            value={unidade}
            onChange={(e) => setUnidade(e.target.value)}
            maxLength={40}
          />
        </div>
      </div>

      {empresaId && (
        <div className="space-y-4">
          <div>
            <label htmlFor="prec-regime" className={labelCls}>
              Regime do vendedor
            </label>
            <select
              id="prec-regime"
              className={inputCls}
              value={regime}
              onChange={(e) => setRegime(e.target.value as RegimeVendedor | '')}
            >
              <option value="">— Escolha —</option>
              {REGIMES.map((r) => (
                <option key={r} value={r}>
                  {REGIME_LABEL[r]}
                </option>
              ))}
            </select>
            {semRegimeCadastral ? (
              <p className="mt-1 text-xs text-[var(--warn-fg)]">
                O cadastro da empresa não define o regime — escolha acima.
              </p>
            ) : (
              <p className="mt-1 text-xs text-[var(--muted)]">
                Sugerido pelo cadastro da empresa; pode ser trocado para simular.
              </p>
            )}
          </div>

          {regime === 'SIMPLES' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border border-[var(--border)] bg-[var(--surface)] p-3">
              <div>
                <label htmlFor="prec-simples-anexo" className={labelCls}>
                  Anexo do Simples
                </label>
                <select
                  id="prec-simples-anexo"
                  className={inputCls}
                  value={anexo}
                  onChange={(e) => setAnexo(e.target.value as SimplesAnexo)}
                >
                  {ANEXOS.map((a) => (
                    <option key={a} value={a}>
                      Anexo {a}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Comércio = Anexo I · indústria = Anexo II · serviço = Anexo III (Fator R &lt; 28% → Anexo V).
                </p>
              </div>
              <div>
                <label htmlFor="prec-simples-rbt12" className={labelCls}>
                  RBT12 (R$)
                </label>
                <input
                  id="prec-simples-rbt12"
                  inputMode="decimal"
                  placeholder="480000,00"
                  className={inputCls}
                  value={rbt12}
                  onChange={(e) => setRbt12(e.target.value)}
                />
                <p className="mt-1 text-[11px] text-[var(--muted)]">Receita bruta dos últimos 12 meses.</p>
              </div>
              <div>
                <label htmlFor="prec-simples-modo" className={labelCls}>
                  Modo na reforma
                </label>
                <select
                  id="prec-simples-modo"
                  className={inputCls}
                  value={modo}
                  onChange={(e) => setModo(e.target.value as SimplesModoReforma | '')}
                >
                  <option value="">— Escolha —</option>
                  <option value="por_dentro">Por dentro (DAS mantém IBS/CBS)</option>
                  <option value="por_fora">Por fora (IBS/CBS destacado na nota)</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  LC 214 art. 41: “por dentro” preserva a carga do DAS (o preço não muda); “por fora”
                  destaca IBS/CBS e dá crédito cheio ao comprador.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {erro && (
        <p role="alert" className="alerta alerta-erro">
          {erro}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="btn btn-primario"
        >
          {pending ? 'Criando…' : 'Criar caso'}
        </button>
      </div>
    </form>
  )
}
