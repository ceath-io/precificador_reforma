/** @jest-environment jsdom */
/**
 * "Onde abro um cálculo que já fiz?" — feedback do primeiro uso (03-nov-2026). A tela:
 *  - a linha da lista abre o caso clicando em qualquer ponto dela (era só o nome, que não parecia link);
 *  - o caso calculado mostra o último cálculo NO TOPO, com atalho para o resultado, o PDF e o histórico;
 *  - datas no fuso do escritório (o servidor em Docker roda em UTC).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'

const push = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
import { LinhaClicavel } from '@/components/LinhaClicavel'
import { fmtData, fmtDataHora } from '@/app/(app)/precificacao/_lib/format'

function tabela(href = '/precificacao/c1') {
  return render(
    <table>
      <tbody>
        <LinhaClicavel href={href}>
          <td>célula comum</td>
          <td><a href={href}>Nome do produto</a></td>
          <td><button type="button">Copiar CNPJ</button></td>
        </LinhaClicavel>
      </tbody>
    </table>,
  )
}

describe('LinhaClicavel — a linha inteira abre o registro', () => {
  afterEach(() => jest.clearAllMocks())

  it('clique numa célula comum navega para o caso', () => {
    tabela()
    fireEvent.click(screen.getByText('célula comum'))
    expect(push).toHaveBeenCalledWith('/precificacao/c1')
  })

  it('clique num botão da linha (copiar CNPJ) NÃO navega', () => {
    tabela()
    fireEvent.click(screen.getByText('Copiar CNPJ'))
    expect(push).not.toHaveBeenCalled()
  })

  it('clique no link segue o link — a linha não navega de novo por cima', () => {
    tabela()
    fireEvent.click(screen.getByText('Nome do produto'))
    expect(push).not.toHaveBeenCalled()
  })

  it('Ctrl+clique abre em outra aba, como num link', () => {
    const abrir = jest.spyOn(window, 'open').mockImplementation(() => null)
    tabela()
    fireEvent.click(screen.getByText('célula comum'), { ctrlKey: true })
    expect(abrir).toHaveBeenCalledWith('/precificacao/c1', '_blank', 'noopener')
    expect(push).not.toHaveBeenCalled()
    abrir.mockRestore()
  })
})

describe('datas no fuso do escritório', () => {
  it('cálculo às 22h30 de Brasília NÃO vira o dia seguinte (o ISO em UTC já é dia 4)', () => {
    expect(fmtData('2026-11-04T01:30:00.000Z')).toBe('03/11/2026')
    expect(fmtDataHora('2026-11-04T01:30:00.000Z')).toBe('03/11/2026 às 22:30')
  })

  it('data pura (AAAA-MM-DD) não sofre fuso nenhum', () => {
    expect(fmtData('2026-08-15')).toBe('15/08/2026')
  })

  it('vazio ou lixo vira traço, nunca "Invalid Date"', () => {
    expect(fmtData(null)).toBe('—')
    expect(fmtDataHora(undefined)).toBe('—')
    expect(fmtDataHora('não é data')).toBe('—')
  })
})

describe('página do caso — o último cálculo no topo', () => {
  const editor = fs.readFileSync(path.join(process.cwd(), 'app/(app)/precificacao/_components/CasoEditor.tsx'), 'utf-8')

  it('o atalho "Ver resultado" aponta para o bloco 4, que tem a âncora', () => {
    expect(editor).toContain('href="#resultado"')
    expect(editor).toMatch(/<section id="resultado"/)
  })

  it('o resumo do topo segue a MESMA regra da lista (sem número honesto, chip — nunca número velho)', () => {
    expect(editor).toMatch(/resumoParaLista\(/)
    expect(editor).toMatch(/resumo\?\.mostraNumero \?/)
  })

  it('o PDF do topo obedece ao mesmo gate do bloco 4', () => {
    expect(editor).toMatch(/const exportaPdf = podeExportar && decisaoExport\.podeExportar/)
    expect(editor).toMatch(/\{exportaPdf && \(/)
  })
})
