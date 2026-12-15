'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { FunnelIcon } from '@heroicons/react/24/solid'
import { useTextosEnquiry } from './textos'

/** O filtro de uma coluna: uma lista de opções (várias ao mesmo tempo, ou só uma), ou de um dia até outro. */
export type Filtro = {
  nome: string
  valor: string // o que está filtrado, escrito ('' = sem filtro)
  opcoes?: [string, string][] // a primeira é a de "todos"
  escolhidas: string[]
  soUma?: boolean
  diferente?: boolean // mostra todas menos as escolhidas
  mudarOperador?: (diferente: boolean) => void // sem isto não se escolhe o operador
  datas?: { de: string; ate: string }
  escolher: (valor: string, qual?: 'De' | 'Ate') => void
  limpar: () => void
}

function Opcoes({ filtro: f }: { filtro: Filtro }) {
  const t = useTextosEnquiry()
  if (f.datas) {
    const dia = (qual: 'De' | 'Ate', nome: string, valor: string, min?: string, max?: string) => (
      <label className="flex items-center justify-between gap-2">{nome}<input type="date" value={valor} min={min} max={max} onChange={e => f.escolher(e.target.value, qual)} className="px-2 py-1 bg-white border border-gray-300 rounded-md" /></label>
    )
    return <div className="p-3 space-y-2 text-sm">{dia('De', t.f_de, f.datas.de, undefined, f.datas.ate || undefined)}{dia('Ate', t.f_ate, f.datas.ate, f.datas.de || undefined)}</div>
  }
  return (
    <div className="py-1 text-sm">
      {f.mudarOperador && (
        <label className="flex items-center gap-2 px-3 pt-1 pb-2 mb-1 border-b border-gray-200 text-gray-600">{t.f_operador}
          <select value={f.diferente ? 'diferente' : 'igual'} onChange={e => f.mudarOperador!(e.target.value === 'diferente')} className="flex-1 min-w-0 px-2 py-1 text-gray-900 bg-white border border-gray-300 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-park-500">
            <option value="igual">{t.f_igual}</option>
            <option value="diferente">{t.f_diferente}</option>
          </select>
        </label>
      )}
      {f.opcoes?.filter(([v]) => v || !f.diferente).map(([v, n]) => (
        <label key={v} className="flex items-center gap-2.5 px-3 py-1.5 cursor-pointer hover:bg-park-50">
          <input type={f.soUma ? 'radio' : 'checkbox'} checked={v ? f.escolhidas.includes(v) : !f.escolhidas.length} onChange={() => (v ? f.escolher(v) : f.limpar())} className="h-4 w-4 shrink-0 accent-park-600" />{n}
        </label>
      ))}
    </div>
  )
}

/** Cabeçalho de uma coluna, como no Salesforce: carregar no nome ordena, a seta do lado direito abre o filtro. */
export function Cabecalho({ nome, ordem, aoOrdenar, filtro }: { nome: string; ordem: '' | 'asc' | 'desc'; aoOrdenar: () => void; filtro?: Filtro }) {
  const t = useTextosEnquiry()
  const [onde, setOnde] = useState<{ top: number; left: number } | null>(null) // null = fechado
  const painel = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)

  // A tabela tem scroll próprio e cortava o menu: fica fixo no ecrã e fecha com um clique fora ou quando se faz scroll por trás
  const aberto = !!onde
  useEffect(() => {
    if (!aberto) return
    const fechar = ({ target: x }: Event) => { if (!(x instanceof Node) || (!painel.current?.contains(x) && !botao.current?.contains(x))) setOnde(null) } // no resize o alvo é a janela, que não é um Node
    const eventos = ['scroll', 'resize', 'pointerdown']
    eventos.forEach(n => window.addEventListener(n, fechar, true))
    return () => eventos.forEach(n => window.removeEventListener(n, fechar, true))
  }, [aberto])

  const abrir = () => {
    const r = botao.current!.getBoundingClientRect()
    setOnde({ top: r.bottom + 2, left: Math.max(8, Math.min(r.right - 256, window.innerWidth - 264)) })
  }
  const Seta = ordem === 'desc' ? ArrowDownIcon : ArrowUpIcon
  return (
    <div className={`flex items-stretch ${filtro?.valor ? 'bg-park-50 text-park-700' : ''}`} onKeyDown={e => { if (e.key === 'Escape' && onde) { setOnde(null); botao.current?.focus() } }}>
      <button type="button" onClick={aoOrdenar} title={t.ordenar.replace('{n}', nome)} className="flex-1 flex items-center gap-1 pl-2 pr-1 py-2 text-left font-semibold leading-tight hover:bg-gray-200 hover:text-park-700">
        {nome}{ordem && <Seta className="h-3.5 w-3.5 shrink-0 text-park-700" strokeWidth={3} />}
      </button>
      {filtro && (
        <button ref={botao} type="button" aria-expanded={aberto} aria-label={t.f_de_coluna.replace('{n}', nome)} title={t.f_de_coluna.replace('{n}', nome)} onClick={() => (onde ? setOnde(null) : abrir())} className="px-1.5 hover:bg-gray-200">
          {filtro.valor ? <FunnelIcon className="h-3.5 w-3.5" /> : <ChevronDownIcon className="h-3.5 w-3.5" strokeWidth={2.5} />}
        </button>
      )}
      {filtro && onde && (
        <div ref={painel} style={onde} className="fixed z-40 w-64 max-h-80 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg font-normal text-gray-800"><Opcoes filtro={filtro} /></div>
      )}
    </div>
  )
}

/** O painel do lado direito com todos os filtros, um cartão para cada um (como o do Salesforce). */
export function PainelFiltros({ filtros, aoLimpar, aoFechar }: { filtros: Filtro[]; aoLimpar: () => void; aoFechar: () => void }) {
  const t = useTextosEnquiry()
  const [aberto, setAberto] = useState('')
  const cartao = useRef<HTMLDivElement>(null)
  // O cartão que se abre sobe para o cimo do painel, para se verem logo as opções (só mexe no painel, não na página)
  useEffect(() => { const c = cartao.current, lista = c?.parentElement; if (c && lista) lista.scrollTop = c.offsetTop - lista.offsetTop - 12 }, [aberto])
  return (
    <aside aria-label={t.f_por} className="shrink-0 lg:w-80 bg-gray-50 border-b lg:border-b-0 lg:border-l border-gray-200 flex flex-col max-h-[60vh] lg:max-h-none">
      <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-200">
        <h2 className="text-base font-semibold text-gray-900">{t.f_por}</h2>
        <button type="button" onClick={aoFechar} aria-label={t.f_fechar} className="p-1.5 rounded-md text-gray-600 hover:bg-gray-100"><XMarkIcon className="h-5 w-5" /></button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {filtros.map(f => (
          <div key={f.nome} ref={aberto === f.nome ? cartao : undefined} className={`bg-white border rounded-md shadow-sm ${f.valor ? 'border-park-600' : 'border-gray-300'}`}>
            <div className="flex items-center">
              <button type="button" aria-expanded={aberto === f.nome} onClick={() => setAberto(aberto === f.nome ? '' : f.nome)} className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 text-left rounded-md hover:bg-gray-50">
                <span className="min-w-0">
                  <span className="block text-xs text-gray-600">{f.nome}</span>
                  <span className={`block text-sm ${f.valor ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>{f.valor || f.opcoes?.[0][1] || t.f_datas}</span>
                </span>
                <ChevronDownIcon className={`h-4 w-4 shrink-0 text-gray-500 ${aberto === f.nome ? 'rotate-180' : ''}`} />
              </button>
              {f.valor && <button type="button" onClick={f.limpar} aria-label={`${t.f_tirar}: ${f.nome}`} title={t.f_tirar} className="p-2 mr-1 rounded-md text-gray-600 hover:bg-red-50 hover:text-red-700"><TrashIcon className="h-4 w-4" /></button>}
            </div>
            {aberto === f.nome && <div className="border-t border-gray-200"><Opcoes filtro={f} /></div>}
          </div>
        ))}
      </div>
      <div className="px-4 py-2.5 bg-white border-t border-gray-200 text-right">
        <button type="button" disabled={!filtros.some(f => f.valor)} onClick={aoLimpar} className="text-sm font-semibold text-park-700 hover:underline disabled:text-gray-400 disabled:no-underline">{t.f_limpar}</button>
      </div>
    </aside>
  )
}
