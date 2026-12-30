'use client'
import { useRef, useState, type ReactNode } from 'react'
import { doEcra } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'
import { useTextosDados } from './textosDados'

// Peças dos dashboards. Duas cores que se distinguem bem (também por daltónicos): verde-azulado e laranja.
const CORES = ['#009e9a', '#d97706']

export const num = (n: number | null | undefined, casas = 0) => (n === null || n === undefined ? '—' : n.toLocaleString('pt-PT', { maximumFractionDigits: casas }))
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${num(n * 100, n && n < 0.1 ? 1 : 0)}%`)

export function Cartao({ titulo, nota, children, className = '' }: { titulo: string; nota?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-lg border border-gray-200 p-4 min-w-0 ${className}`}>
      <h2 className="font-semibold text-gray-900">{titulo}</h2>
      {nota && <p className="text-xs text-gray-500">{nota}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Um número grande. Com "antes" compara com o período anterior; subirEBom = false quando é melhor descer. */
export function Numero({ titulo, valor, n, antes, subirEBom = true, nota }: { titulo: string; valor: string; n?: number | null; antes?: number | null; subirEBom?: boolean; nota?: string }) {
  const t = useTextosDados()
  const delta = n !== undefined && n !== null && antes ? (n - antes) / antes : null
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className="text-2xl font-semibold text-gray-900">{valor}</p>
      {delta !== null && Math.abs(delta) >= 0.005 && (
        <p className={`text-xs font-medium ${delta > 0 === subirEBom ? 'text-green-700' : 'text-red-700'}`}>{delta > 0 ? '▲' : '▼'} {pct(Math.abs(delta))} <span className="font-normal text-gray-500">{t.vs_antes}</span></p>
      )}
      {nota && <p className="text-xs text-gray-500">{nota}</p>}
    </div>
  )
}

/** Barras deitadas: nome, valor e (se "total") a parte do total */
export function Barras({ dados, formato = num, percentagem = false, vazio }: { dados: { nome: string; valor: number; nota?: string }[]; formato?: (n: number) => string; percentagem?: boolean; vazio?: string }) {
  const t = useTextosDados()
  const max = Math.max(0, ...dados.map(d => d.valor))
  const total = dados.reduce((s, d) => s + d.valor, 0)
  if (max <= 0) return <p className="text-sm text-gray-400">{vazio ?? t.sem_dados}</p>
  return (
    <ul className="space-y-2">
      {dados.map(d => (
        <li key={d.nome}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-gray-700 truncate" title={d.nome}>{d.nome}</span>
            <span className="text-gray-900 font-medium tabular-nums whitespace-nowrap">
              {formato(d.valor)}
              {(percentagem || d.nota) && <span className="ml-2 font-normal text-gray-500">{d.nota ?? pct(d.valor / total)}</span>}
            </span>
          </div>
          <div className="mt-0.5 h-2 rounded bg-park-50"><div className="h-2 rounded-r" style={{ width: `${(d.valor / max) * 100}%`, background: CORES[0] }} /></div>
        </li>
      ))}
    </ul>
  )
}

/** Colunas ao longo do tempo (1 ou 2 séries na mesma escala). Os valores veem-se ao passar o rato ou em "Ver números".
 *  extra = mais um número só para ler, que não cabe na escala das colunas (ex. euros ao lado de contagens). */
export function Colunas({ dados, series, formato = num, rotulos = false, extra }: { dados: { nome: string; valores: number[]; extra?: string }[]; series: string[]; extra?: string; formato?: (n: number) => string; rotulos?: boolean }) {
  const t = useTextosDados()
  const [tabela, setTabela] = useState(false)
  const max = Math.max(0, ...dados.flatMap(d => d.valores))
  if (max <= 0) return <p className="text-sm text-gray-400">{t.sem_dados}</p>
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 text-xs text-gray-600 mb-2">
        {series.length > 1 && series.map((s, j) => <span key={s} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: CORES[j] }} />{s}</span>)}
        <button type="button" onClick={() => setTabela(!tabela)} className="ml-auto text-park-700 hover:underline">{tabela ? t.ver_grafico : t.ver_numeros}</button>
      </div>
      {tabela ? <Tabela cabecas={['', ...series, ...(extra ? [extra] : [])]} linhas={dados.map(d => [d.nome, ...d.valores.map(formato), ...(extra ? [d.extra] : [])])} /> : (
        <div className="flex gap-1">
          {dados.map((d, i) => (
            <div key={d.nome} className="flex-1 min-w-0">
              <div tabIndex={0} role="img" aria-label={`${d.nome}: ${d.valores.map((v, j) => `${series[j]} ${formato(v)}`).join(', ')}${extra ? `, ${extra} ${d.extra}` : ''}`} className="group relative h-40 flex items-end justify-center gap-0.5 border-b border-gray-200 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none">
                {d.valores.map((v, j) => (
                  <span key={j} className="relative w-full max-w-[22px] rounded-t" style={{ height: `${(v / max) * 86}%`, background: CORES[j] }}>
                    {rotulos && v > 0 && <span className="absolute bottom-full inset-x-0 text-center text-[11px] text-gray-600">{formato(v)}</span>}
                  </span>
                ))}
                {/* Nas pontas encosta-se à coluna, para não sair do ecrã no telemóvel */}
                <div className={`pointer-events-none absolute z-10 top-0 ${i < dados.length / 3 ? 'left-0' : i >= (dados.length * 2) / 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'} hidden group-hover:block group-focus:block rounded-md bg-white border border-gray-200 shadow-lg px-2.5 py-1.5 text-xs whitespace-nowrap`}>
                  <p className="text-gray-500">{d.nome}</p>
                  {d.valores.map((v, j) => <p key={j} className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: CORES[j] }} /><b className="text-gray-900">{formato(v)}</b><span className="text-gray-500">{series[j]}</span></p>)}
                  {extra && <p className="mt-1 pt-1 border-t border-gray-200"><b className="text-gray-900">{d.extra}</b> <span className="text-gray-500">{extra}</span></p>}
                </div>
              </div>
              <p className="mt-1 text-center text-[11px] text-gray-500 truncate">{d.nome}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Grelha dia x hora: quanto mais escuro, mais gente */
export function MapaCalor({ linhas, colunas, valor }: { linhas: string[]; colunas: string[]; valor: (l: number, c: string) => number }) {
  const t = useTextosDados()
  const max = Math.max(0, ...linhas.flatMap((_, l) => colunas.map(c => valor(l, c))))
  if (max <= 0) return <p className="text-sm text-gray-400">{t.sem_dados}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-center border-separate border-spacing-0.5">
        <thead><tr><th />{colunas.map(c => <th key={c} scope="col" className="font-normal text-gray-500">{c}h</th>)}</tr></thead>
        <tbody>
          {linhas.map((nome, l) => (
            <tr key={nome}>
              <th scope="row" className="pr-2 text-left font-normal text-gray-600">{nome}</th>
              {colunas.map(c => {
                const v = valor(l, c)
                const f = v / max
                return <td key={c} title={`${nome}, ${c}h: ${v}`} className="h-8 min-w-[2rem] rounded tabular-nums" style={{ background: v ? `rgba(25, 100, 99, ${0.08 + f * 0.82})` : '#f9fafb', color: f > 0.5 ? '#fff' : '#374151' }}>{v || ''}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** excel = o nome do ficheiro que o botão gera; sem ele, não há botão */
export function Tabela({ cabecas, linhas, total, excel }: { cabecas: string[]; linhas: ReactNode[][]; total?: ReactNode[]; excel?: string }) {
  const t = useTextosDados()
  const tabela = useRef<HTMLTableElement>(null)
  if (!linhas.length) return <p className="text-sm text-gray-400">{t.sem_dados}</p>
  const lado = (i: number) => (i ? 'text-right tabular-nums' : 'text-left')
  return (
    <div className="overflow-x-auto">
      {excel && <BotaoExcel nome={excel} tabela={() => Array.from(tabela.current!.rows, r => Array.from(r.cells, c => doEcra(c.innerText)))} className="ml-auto mb-1 text-xs font-medium text-park-700 hover:underline" />}
      <table ref={tabela} className="w-full text-sm">
        <thead><tr className="border-b border-gray-200 text-xs text-gray-500">{cabecas.map((c, i) => <th key={i} scope="col" className={`py-1.5 px-2 first:pl-0 last:pr-0 font-medium ${lado(i)}`}>{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-100">
          {linhas.map((l, j) => <tr key={j} className="hover:bg-gray-50">{l.map((v, i) => <td key={i} className={`py-1.5 px-2 first:pl-0 last:pr-0 ${lado(i)} ${i ? 'text-gray-700 whitespace-nowrap' : 'text-gray-900'}`}>{v}</td>)}</tr>)}
        </tbody>
        {total && <tfoot><tr className="border-t-2 border-gray-200 font-semibold text-gray-900">{total.map((v, i) => <td key={i} className={`py-1.5 px-2 first:pl-0 last:pr-0 whitespace-nowrap ${lado(i)}`}>{v}</td>)}</tr></tfoot>}
      </table>
    </div>
  )
}
