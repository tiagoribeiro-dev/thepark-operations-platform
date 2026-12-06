'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { MinusIcon, PlusIcon, XMarkIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, paraCentimos } from './textos'

// Escolher produtos e carrinho: usado na Nova reserva e na Venda.
export type Produto = { _id: string; nome: string; categoria: string; precoCentimos: number; porPessoa: boolean; duracaoMinutos: number; posId?: number; subcategoria?: string }
type Item = { produto: Produto; quantidade: number; auto: boolean } // auto = acompanha o nº de pessoas

export const ATIVIDADES = ['experience', 'party', 'teambuilding', 'school', 'room']
export const BALCAO = ['snacks', 'drinks', 'food', 'ice_cream', 'chocolates', 'gift_card', 'other']
export const METODOS = ['cash', 'card', 'mbway'] as const
export const caixa = 'w-full px-4 py-3 text-base border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-park-500'

export function useCarrinho(pessoasInicial = 1) {
  const [produtos, setProdutos] = useState<Produto[] | null>(null)
  const [stock, setStock] = useState<Record<string, number>>({}) // id no Cloudware -> quantidade
  const [itens, setItens] = useState<Item[]>([])
  const [pessoas, setPessoas] = useState(pessoasInicial)
  const [desconto, setDesconto] = useState('')
  const [emPercentagem, setEmPercentagem] = useState(true)
  const [faturacao, setFaturacao] = useState<{ pronta: boolean; modo: string } | null>(null)

  const lerStock = () => { fetch('/api/crm/produtos/stock').then(r => (r.ok ? r.json() : {})).then(setStock).catch(() => {}) }
  useEffect(() => {
    fetch('/api/crm/produtos?ativos=1').then(r => (r.ok ? r.json() : [])).then(setProdutos)
    lerStock()
    fetch('/api/crm/faturacao').then(r => (r.ok ? r.json() : null)).then(setFaturacao).catch(() => {})
  }, [])

  const juntar = (p: Produto) =>
    setItens(lista => {
      const i = lista.findIndex(x => x.produto._id === p._id)
      if (i >= 0) return lista.map((x, j) => (j === i ? { ...x, quantidade: x.quantidade + (p.porPessoa ? 0 : 1) } : x))
      return [...lista, { produto: p, quantidade: p.porPessoa ? pessoas : 1, auto: p.porPessoa }]
    })
  const mudarQtd = (id: string, delta: number) =>
    setItens(lista => lista.flatMap(x => (x.produto._id !== id ? [x] : x.quantidade + delta <= 0 ? [] : [{ ...x, quantidade: x.quantidade + delta, auto: false }])))
  const mudarPessoas = (n: number) => {
    const v = Math.max(1, Math.min(500, n))
    setPessoas(v)
    setItens(lista => lista.map(x => (x.auto ? { ...x, quantidade: v } : x)))
  }

  const subtotal = itens.reduce((s, x) => s + x.quantidade * x.produto.precoCentimos, 0)
  const valorDesconto = Number(desconto.replace(',', '.'))
  const descontoCentimos = !(valorDesconto > 0)
    ? 0
    : Math.min(subtotal, emPercentagem ? Math.round((subtotal * Math.min(valorDesconto, 100)) / 100) : paraCentimos(desconto))
  const total = subtotal - descontoCentimos
  const limpar = () => { setItens([]); setDesconto(''); lerStock() }

  return { produtos, stock, itens, pessoas, desconto, setDesconto, emPercentagem, setEmPercentagem, faturacao, juntar, mudarQtd, mudarPessoas, subtotal, descontoCentimos, total, limpar }
}
type Carrinho = ReturnType<typeof useCarrinho>

export function EscolherProdutos({ carrinho, permitidas }: { carrinho: Carrinho; permitidas: string[] }) {
  const t = useTextosBooking()
  const { produtos, stock, itens, juntar } = carrinho
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState(permitidas[0])
  const [subcategoria, setSubcategoria] = useState('') // ex. Vinhos, Cerveja; vazio = todas

  const porCategoria = useMemo(() => {
    // Procura sem ligar a acentos nem maiúsculas, no nome ou na categoria (ex. "festa", "menu", "cafe")
    const simples = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const palavras = simples(busca).split(/\s+/).filter(Boolean)
    const g: Record<string, Produto[]> = {}
    for (const p of produtos ?? []) {
      const texto = simples(`${p.nome} ${t.categorias[p.categoria] ?? ''} ${p.subcategoria ?? ''}`)
      if (palavras.every(w => texto.includes(w))) (g[p.categoria] ??= []).push(p)
    }
    return permitidas.filter(c => g[c]?.length).map(c => [c, g[c]] as const)
  }, [produtos, busca, permitidas, t])
  const categorias = permitidas.filter(c => produtos?.some(p => p.categoria === c))
  // Com pesquisa mostra tudo o que encontrar; sem pesquisa só a categoria escolhida
  const aMostrar = busca.trim()
    ? porCategoria
    : porCategoria.filter(([c]) => c === categoria).map(([c, l]) => [c, l.filter(p => !subcategoria || p.subcategoria === subcategoria)] as const)
  const subcategorias = Array.from(new Set((produtos ?? []).filter(p => p.categoria === categoria && p.subcategoria).map(p => p.subcategoria!))).sort((a, b) => a.localeCompare(b, 'pt'))

  return (
    <div className="space-y-5">
      <div className="space-y-2">
          {categorias.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-2">
              {categorias.map(c => {
                const ativa = !busca.trim() && c === categoria
                return (
                  <button
                    key={c}
                    onClick={() => { setCategoria(c); setSubcategoria(''); setBusca('') }}
                    aria-pressed={ativa}
                    className={`font-semibold text-sm sm:text-base rounded-2xl min-h-[4rem] px-2 shadow-sm transition border-2 ${
                      ativa ? 'bg-park-600 border-park-600 text-white' : 'bg-white border-park-200 text-park-800 hover:border-park-500 hover:bg-park-50'
                    }`}
                  >
                    {t.categorias[c]}
                  </button>
                )
              })}
            </div>
          )}
          {!busca.trim() && subcategorias.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {['', ...subcategorias].map(s => (
                <button
                  key={s || 'todas'}
                  onClick={() => setSubcategoria(s)}
                  aria-pressed={subcategoria === s}
                  className={`px-4 py-2 text-sm font-semibold rounded-full border ${subcategoria === s ? 'bg-park-800 border-park-800 text-white' : 'bg-white border-park-200 text-park-800 hover:bg-park-50'}`}
                >
                  {s || t.p_todas}
                </button>
              ))}
            </div>
          )}
          <label className="relative block">
            <MagnifyingGlassIcon className="h-5 w-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder={t.w_procurar}
              className="w-full pl-12 pr-4 py-3 text-base rounded-2xl border border-gray-200 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-park-500"
            />
          </label>
      </div>
        {produtos === null ? (
          <p className="text-center text-gray-400 py-10">{t.a_carregar}</p>
        ) : produtos.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center text-gray-500">
            {t.w_sem_produtos} <Link href="/bookings/products" className="text-park-700 font-medium hover:underline">{t.p_titulo}</Link>
          </div>
        ) : aMostrar.length === 0 ? (
          <p className="text-center text-gray-500 py-10">{t.w_nada.replace('{q}', busca)}</p>
        ) : (
          aMostrar.map(([cat, lista]) => (
            <div key={cat}>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{t.categorias[cat]}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {lista.map(p => {
                  const no = itens.find(x => x.produto._id === p._id)
                  const ha = p.posId === undefined ? undefined : stock[p.posId]
                  return (
                    <button
                      key={p._id}
                      onClick={() => juntar(p)}
                      className={`flex flex-col justify-between min-h-[7.5rem] text-left rounded-2xl border p-3 transition shadow-sm ${
                        no ? 'border-park-500 bg-park-50 ring-2 ring-park-200' : 'border-gray-100 bg-white hover:border-park-300 hover:shadow'
                      }`}
                    >
                      <p className="font-semibold text-gray-900 text-sm leading-snug">{p.nome}</p>
                      <div className="mt-2">
                        {p.precoCentimos ? (
                          <p className="leading-tight">
                            <span className="text-xl font-bold text-park-700">{euros(p.precoCentimos)}</span>
                            <span className="block text-xs text-gray-500">{p.porPessoa ? t.w_por_pessoa : t.w_por_unidade}</span>
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-amber-700">{t.w_a_combinar}</p>
                        )}
                        {ha !== undefined && (
                          <p className={`mt-1 text-xs font-medium ${ha < (no?.quantidade ?? 1) ? 'text-red-600' : 'text-gray-500'}`}>
                            {ha > 0 ? t.st_stock.replace('{n}', String(ha)) : t.st_sem_stock}
                          </p>
                        )}
                        {no && (
                          <p className="mt-1.5 inline-block rounded-full bg-park-600 text-white text-xs font-semibold px-2 py-0.5">
                            {no.quantidade} × {euros(p.precoCentimos)} = {euros(no.quantidade * p.precoCentimos)}
                          </p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
    </div>
  )
}

export function ResumoCarrinho({ carrinho }: { carrinho: Carrinho }) {
  const t = useTextosBooking()
  const { itens, mudarQtd, desconto, setDesconto, emPercentagem, setEmPercentagem, subtotal, descontoCentimos, total } = carrinho
  return (
    <div>
          {itens.length === 0 ? (
            <p className="text-sm text-gray-400">{t.w_vazio}</p>
          ) : (
            <ul className="space-y-2">
              {itens.map(x => (
                <li key={x.produto._id} className="flex items-center gap-2 text-sm">
                  <div className="flex items-center gap-1">
                    <button onClick={() => mudarQtd(x.produto._id, -1)} className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center"><MinusIcon className="h-3 w-3" /></button>
                    <span className="w-6 text-center font-semibold">{x.quantidade}</span>
                    <button onClick={() => mudarQtd(x.produto._id, 1)} className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center"><PlusIcon className="h-3 w-3" /></button>
                  </div>
                  <span className="flex-1 text-gray-800 truncate">{x.produto.nome}</span>
                  <span className="text-gray-900 font-medium">{euros(x.quantidade * x.produto.precoCentimos)}</span>
                  <button onClick={() => mudarQtd(x.produto._id, -x.quantidade)} className="text-gray-300 hover:text-red-500"><XMarkIcon className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 mt-3 pt-3 text-sm">
            <span className="text-gray-500">{t.desconto}</span>
            <div className="flex items-center gap-1">
              <input
                value={desconto}
                onChange={e => setDesconto(e.target.value.replace(/[^\d.,]/g, ''))}
                inputMode="decimal"
                placeholder="0"
                aria-label={t.desconto}
                className="w-20 px-2 py-1 text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500"
              />
              <div className="flex rounded-lg border border-gray-200 overflow-hidden">
                {[true, false].map(p => (
                  <button
                    key={String(p)}
                    onClick={() => setEmPercentagem(p)}
                    className={`px-2.5 py-1 font-semibold ${emPercentagem === p ? 'bg-park-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    {p ? '%' : '€'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {descontoCentimos > 0 && (
            <div className="flex justify-between text-sm mt-1">
              <span className="text-gray-400 line-through">{euros(subtotal)}</span>
              <span className="text-red-600 font-medium">−{euros(descontoCentimos)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-sm text-gray-500">Total</span>
            <span className="text-2xl font-bold text-gray-900">{euros(total)}</span>
          </div>
    </div>
  )
}

export function Metodos({ valor, aoMudar, comAindaNao = false }: { valor: string; aoMudar: (m: string) => void; comAindaNao?: boolean }) {
  const t = useTextosBooking()
  return (
    <div className={`grid gap-2 ${comAindaNao ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {[...METODOS, ...(comAindaNao ? [''] : [])].map(m => (
        <button
          key={m || 'nao'}
          onClick={() => aoMudar(m)}
          aria-pressed={valor === m}
          className={`min-h-[3.5rem] px-2 rounded-xl border-2 font-semibold ${valor === m ? 'bg-park-600 text-white border-park-600' : 'bg-white border-park-200 text-park-800 hover:border-park-500'}`}
        >
          {m ? t.metodos[m] : t.w_ainda_nao}
        </button>
      ))}
    </div>
  )
}

/** Visto "Emitir fatura" + NIF. Só aparece quando já dá para faturar. */
export function OpcaoFatura({ modo, quer, aoQuerer, nif, aoNif }: { modo?: string; quer: boolean; aoQuerer: (v: boolean) => void; nif: string; aoNif: (v: string) => void }) {
  const t = useTextosBooking()
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={quer} onChange={e => aoQuerer(e.target.checked)} className="h-4 w-4 accent-park-600" />
        {t.w_faturar}
      </label>
      {quer && <input value={nif} onChange={e => aoNif(e.target.value)} inputMode="numeric" maxLength={15} placeholder={t.fat_nif} aria-label={t.fat_nif} className={caixa} />}
      {quer && modo !== 'normal' && <p className="rounded-lg bg-amber-50 text-amber-800 px-3 py-2 text-xs">{t.fat_teste}</p>}
    </div>
  )
}

export const postJSON = (url: string, corpo: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
