'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MinusIcon, PlusIcon, XMarkIcon, BoltIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO } from '../textos'

type Produto = { _id: string; nome: string; categoria: string; precoCentimos: number; porPessoa: boolean; duracaoMinutos: number }
type Item = { produto: Produto; quantidade: number; auto: boolean } // auto = acompanha o nº de pessoas

const ORDEM_CATEGORIAS = ['experience', 'party', 'food', 'drinks', 'teambuilding', 'school', 'room', 'gift_card', 'other']
const TIPO_POR_CATEGORIA: Record<string, string> = { party: 'kids_party', teambuilding: 'teambuilding', school: 'school', room: 'room_rental' }
const METODOS = ['cash', 'card', 'mbway'] as const

const agoraArredondado = () => {
  const d = new Date()
  const m = Math.ceil(d.getMinutes() / 5) * 5
  d.setMinutes(m, 0, 0)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function WalkIn() {
  const t = useTextosBooking()
  const router = useRouter()
  const [produtos, setProdutos] = useState<Produto[] | null>(null)
  const [itens, setItens] = useState<Item[]>([])
  const [pessoas, setPessoas] = useState(2)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [data, setData] = useState(hojeISO())
  const [hora, setHora] = useState(agoraArredondado())
  const [metodo, setMetodo] = useState<string>('')
  const [mensagem, setMensagem] = useState('')
  const [aCriar, setACriar] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/crm/produtos?ativos=1').then(r => (r.ok ? r.json() : [])).then(setProdutos)
  }, [])

  const porCategoria = useMemo(() => {
    const g: Record<string, Produto[]> = {}
    for (const p of produtos ?? []) (g[p.categoria] ??= []).push(p)
    return ORDEM_CATEGORIAS.filter(c => g[c]?.length).map(c => [c, g[c]] as const)
  }, [produtos])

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

  const total = itens.reduce((s, x) => s + x.quantidade * x.produto.precoCentimos, 0)
  const tipo = TIPO_POR_CATEGORIA[itens[0]?.produto.categoria ?? ''] ?? 'experience'
  const horas = Math.max(0.25, Math.max(0, ...itens.map(x => x.produto.duracaoMinutos || 0)) / 60 || 1)

  const criar = async () => {
    setErro('')
    setACriar(true)
    const post = (url: string, corpo: unknown) =>
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    try {
      const r = await post('/api/crm/bookings', {
        estado: 'booked', tipo, origem: 'walk_in', data, hora, horas, pessoas,
        nomeCliente: nome.trim() || t.walkin, telefoneCliente: telefone, emailCliente: email,
        descricao: itens.map(x => `${x.quantidade}x ${x.produto.nome}`).join(', ').slice(0, 500),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error === 'email' ? t.erro : t.erro)
      for (const x of itens) await post(`/api/crm/bookings/${j._id}/linhas`, { produtoId: x.produto._id, quantidade: x.quantidade, hora })
      if (metodo && total > 0) await post(`/api/crm/bookings/${j._id}/pagamentos`, { valorCentimos: total, metodo, nota: t.walkin })
      if (mensagem.trim()) await post(`/api/crm/bookings/${j._id}/mensagens`, { texto: mensagem.trim(), importante: true })
      router.push(`/bookings/${j._id}`)
    } catch {
      setErro(t.erro)
      setACriar(false)
    }
  }

  const caixa = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-park-500'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Produtos */}
      <section className="lg:col-span-2 space-y-5">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><BoltIcon className="h-6 w-6 text-amber-500" />{t.w_titulo}</h1>
          <p className="text-sm text-gray-500 mt-1">{t.w_desc}</p>
        </div>
        {produtos === null ? (
          <p className="text-center text-gray-400 py-10">{t.a_carregar}</p>
        ) : produtos.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center text-gray-500">
            {t.w_sem_produtos} <Link href="/bookings/products" className="text-park-700 font-medium hover:underline">{t.p_titulo}</Link>
          </div>
        ) : (
          porCategoria.map(([cat, lista]) => (
            <div key={cat}>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{t.categorias[cat]}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {lista.map(p => {
                  const no = itens.find(x => x.produto._id === p._id)
                  return (
                    <button
                      key={p._id}
                      onClick={() => juntar(p)}
                      className={`text-left rounded-2xl border p-3 transition shadow-sm ${
                        no ? 'border-park-500 bg-park-50 ring-2 ring-park-200' : 'border-gray-100 bg-white hover:border-park-300 hover:shadow'
                      }`}
                    >
                      <p className="font-semibold text-gray-900 text-sm leading-snug">{p.nome}</p>
                      <p className="text-sm text-park-700 mt-1">
                        {p.precoCentimos ? euros(p.precoCentimos) : '—'}
                        {p.porPessoa && p.precoCentimos ? <span className="text-xs text-gray-400"> /pp</span> : null}
                      </p>
                      {no && <p className="text-xs font-semibold text-park-700 mt-1">× {no.quantidade}</p>}
                    </button>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Resumo + dados */}
      <aside className="lg:sticky lg:top-4 self-start bg-white rounded-2xl shadow-md border border-gray-100 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">{t.pessoas}</span>
          <div className="flex items-center gap-2">
            <button onClick={() => mudarPessoas(pessoas - 1)} className="h-9 w-9 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50"><MinusIcon className="h-4 w-4" /></button>
            <input value={pessoas} onChange={e => mudarPessoas(Number(e.target.value) || 1)} inputMode="numeric" className="w-14 text-center text-xl font-bold border-0 focus:ring-0" />
            <button onClick={() => mudarPessoas(pessoas + 1)} className="h-9 w-9 rounded-full border border-gray-200 flex items-center justify-center hover:bg-gray-50"><PlusIcon className="h-4 w-4" /></button>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{t.w_carrinho}</p>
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
          <div className="flex items-baseline justify-between border-t border-gray-100 mt-3 pt-3">
            <span className="text-sm text-gray-500">Total</span>
            <span className="text-2xl font-bold text-gray-900">{euros(total)}</span>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{t.w_pago}</p>
          <div className="grid grid-cols-2 gap-2">
            {[...METODOS, ''].map(m => (
              <button
                key={m || 'nao'}
                onClick={() => setMetodo(m)}
                className={`py-2 text-sm rounded-xl border font-medium ${metodo === m ? 'bg-park-600 text-white border-park-600' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
              >
                {m ? t.metodos[m] : t.w_ainda_nao}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t.w_quem}</p>
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder={t.w_nome_ph} maxLength={160} className={caixa} />
          <div className="grid grid-cols-2 gap-2">
            <input value={telefone} onChange={e => setTelefone(e.target.value)} placeholder={t.telefoneCliente} maxLength={30} className={caixa} />
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" maxLength={200} className={caixa} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t.w_quando}</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={data} onChange={e => setData(e.target.value)} className={caixa} />
            <input type="time" value={hora} onChange={e => setHora(e.target.value)} className={caixa} />
          </div>
        </div>

        <textarea value={mensagem} onChange={e => setMensagem(e.target.value)} rows={2} maxLength={2000} placeholder={t.w_mensagem_ph} className={caixa} />

        {erro && <p className="text-sm text-red-700">{erro}</p>}
        <button
          onClick={criar}
          disabled={aCriar || itens.length === 0 || !hora || !data}
          className="w-full py-3 text-base font-bold rounded-full bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow"
        >
          {aCriar ? t.w_a_criar : `${t.w_criar}${total ? ` · ${euros(total)}` : ''}`}
        </button>
      </aside>
    </div>
  )
}
