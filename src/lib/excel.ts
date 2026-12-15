import type * as XLSXTipo from 'xlsx'

export type Celula = string | number | null | undefined | { t: 'n'; v: number; z: string }
export type Tabela = Celula[][] // a primeira linha são os nomes das colunas

export const dinheiro = (centimos: number | undefined): Celula => ({ t: 'n', v: (centimos ?? 0) / 100, z: '#,##0.00 "€"' })
export const percentagem = (n: number): Celula => ({ t: 'n', v: n / 100, z: '0.0%' }) // 12 = 12%
export const dia = (data: string | undefined) => (data ? new Date(data).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' }) : '')

/** Um texto do ecrã (1234,5 · 12 345 · 803,84 € · 12%) passa a número, para o Excel o somar; o resto fica como está. Os milhares vêm com um espaço próprio (\u00a0): "912 345 678" é um telefone. */
export function doEcra(texto: string): Celula {
  const limpo = texto.trim().replace(/\s*\n\s*/g, ' · ') // células com duas linhas
  const [, n, sinal] = limpo.match(/^(-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:[\u00a0\u202f]\d{3})+)(?:,\d+)?)\s?([€%]?)$/) ?? []
  if (n === undefined) return limpo === '·' ? 0 : limpo === '—' ? null : limpo
  const v = Number(n.replace(/\s/g, '').replace(',', '.'))
  return sinal === '€' ? dinheiro(Math.round(v * 100)) : sinal === '%' ? percentagem(v) : v
}

/** A folha, com setas de filtro e colunas à largura do texto. As datas AAAA-MM-DD passam a datas do Excel, para se ordenarem. */
export function fazerFolha(XLSX: typeof XLSXTipo, tabela: Tabela) {
  const folha = XLSX.utils.aoa_to_sheet(tabela.map(l => l.map(v => {
    if (v === '') return null
    const serie = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v) / 86_400_000 + 25_569 : 0 // 25569 = 1/1/1970 no Excel
    return serie > 0 ? { t: 'n', v: serie, z: 'dd/mm/yyyy' } : v
  })))
  const largura = (v: Celula) => (v && typeof v === 'object' ? 12 : String(v ?? '').length)
  folha['!cols'] = tabela[0].map((_, i) => ({ wch: Math.min(50, Math.max(...tabela.map(l => largura(l[i])))) + 3 }))
  folha['!autofilter'] = { ref: folha['!ref']! }
  return folha
}

/** Lê uma listagem com páginas até ao fim: o Excel leva tudo o que passa nos filtros, e não só o que está no ecrã. */
export async function lerTudo<T>(url: string, campo: string): Promise<T[]> {
  const tudo: T[] = []
  for (let pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
    const r = await fetch(`${url}&por=1000&pagina=${pagina}`)
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    const d = await r.json()
    tudo.push(...d[campo])
    paginas = d.paginas
  }
  return tudo
}
