'use client'
import Link from 'next/link'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { MinusIcon, PlusIcon, XMarkIcon, PlusCircleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO, paraCentimos } from '../textos'
import { verHora, horasLivres, hhmm, type Ocupacao } from '@/lib/crm/campos'

type Produto = { _id: string; nome: string; categoria: string; precoCentimos: number; porPessoa: boolean; duracaoMinutos: number; posId?: number; subcategoria?: string }
type Item = { produto: Produto; quantidade: number; auto: boolean } // auto = acompanha o nº de pessoas

const ORDEM_CATEGORIAS = ['experience', 'party', 'food', 'snacks', 'ice_cream', 'chocolates', 'drinks', 'teambuilding', 'school', 'room', 'gift_card', 'other']
const TIPO_POR_CATEGORIA: Record<string, string> = { party: 'kids_party', teambuilding: 'teambuilding', school: 'school', room: 'room_rental' }
const METODOS = ['cash', 'card', 'mbway'] as const
const ORIGENS = ['walk_in', 'phone', 'email', 'other'] as const
const HORAS = Array.from({ length: 56 }, (_, i) => hhmm(600 + i * 15)) // 10:00 .. 23:45
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
type ClienteCRM = { _id: string; nome: string; apelido?: string; email?: string; telefone?: string }

const agoraArredondado = () => {
  const d = new Date()
  const m = Math.ceil(d.getMinutes() / 15) * 15
  d.setMinutes(m, 0, 0)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function Pagina() {
  return (
    <Suspense>
      <NovaBooking />
    </Suspense>
  )
}

function NovaBooking() {
  const t = useTextosBooking()
  const router = useRouter()
  const params = useSearchParams()
  const [produtos, setProdutos] = useState<Produto[] | null>(null)
  const [stock, setStock] = useState<Record<string, number>>({}) // id no Cloudware -> quantidade
  const [itens, setItens] = useState<Item[]>([])
  const [pessoas, setPessoas] = useState(2)
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  // Vindo do Diário: já com o dia escolhido
  const [data, setData] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params.get('data') ?? '') ? params.get('data')! : hojeISO())
  const [hora, setHora] = useState(() => (HORAS.includes(agoraArredondado()) ? agoraArredondado() : '15:00'))
  const [origem, setOrigem] = useState<string>('walk_in')
  const [sugestoes, setSugestoes] = useState<ClienteCRM[]>([])
  const [doDia, setDoDia] = useState<Ocupacao[] | null>(null)
  const [metodo, setMetodo] = useState<string>('')
  const [mensagem, setMensagem] = useState('')
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('experience')
  const [subcategoria, setSubcategoria] = useState('') // ex. Vinhos, Cerveja; vazio = todas
  const [desconto, setDesconto] = useState('')
  const [emPercentagem, setEmPercentagem] = useState(true)
  const [faturacao, setFaturacao] = useState<{ pronta: boolean; modo: string } | null>(null)
  const [querFatura, setQuerFatura] = useState(true)
  const [nif, setNif] = useState('')
  const [aCriar, setACriar] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/crm/produtos?ativos=1').then(r => (r.ok ? r.json() : [])).then(setProdutos)
    fetch('/api/crm/produtos/stock').then(r => (r.ok ? r.json() : {})).then(setStock).catch(() => {})
    fetch('/api/crm/faturacao').then(r => (r.ok ? r.json() : null)).then(setFaturacao).catch(() => {})
  }, [])

  // Reservas do dia que ocupam campos (experiências VR) para ver a lotação
  useEffect(() => {
    let atual = true
    setDoDia(null)
    fetch(`/api/crm/bookings?de=${data}&ate=${data}&todas=1`)
      .then(r => (r.ok ? r.json() : { bookings: [] }))
      .then(j => {
        if (atual)
          setDoDia((j.bookings ?? []).filter((b: any) => b.tipo === 'experience' && b.estado !== 'cancelled' && b.estado !== 'no_show' && b.hora))
      })
    return () => { atual = false }
  }, [data])

  // Procura no CRM enquanto se escreve o nome, email ou telemóvel
  const procura = [email, telefone, nome].map(s => s.trim()).find(s => s.length >= 3) ?? ''
  useEffect(() => {
    if (!procura) return setSugestoes([])
    const id = setTimeout(() => {
      fetch(`/api/crm/clientes?q=${encodeURIComponent(procura)}`)
        .then(r => (r.ok ? r.json() : { clientes: [] }))
        .then(j => setSugestoes((j.clientes ?? []).slice(0, 4)))
    }, 300)
    return () => clearTimeout(id)
  }, [procura])
  const outros = sugestoes.filter(c => (c.email ?? '') !== email.trim().toLowerCase()) // o escolhido já não aparece
  const escolherCliente = (c: ClienteCRM) => {
    setNome([c.nome, c.apelido].filter(Boolean).join(' '))
    setEmail(c.email ?? '')
    setTelefone(c.telefone ?? '')
    setSugestoes([])
  }

  const porCategoria = useMemo(() => {
    // Procura sem ligar a acentos nem maiúsculas, no nome ou na categoria (ex. "festa", "menu", "cafe")
    const simples = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const palavras = simples(busca).split(/\s+/).filter(Boolean)
    const g: Record<string, Produto[]> = {}
    for (const p of produtos ?? []) {
      const texto = simples(`${p.nome} ${t.categorias[p.categoria] ?? ''} ${p.subcategoria ?? ''}`)
      if (palavras.every(w => texto.includes(w))) (g[p.categoria] ??= []).push(p)
    }
    return ORDEM_CATEGORIAS.filter(c => g[c]?.length).map(c => [c, g[c]] as const)
  }, [produtos, busca, t])
  const categorias = ORDEM_CATEGORIAS.filter(c => produtos?.some(p => p.categoria === c))
  // Com pesquisa mostra tudo o que encontrar; sem pesquisa só a categoria escolhida
  const aMostrar = busca.trim()
    ? porCategoria
    : porCategoria.filter(([c]) => c === categoria).map(([c, l]) => [c, l.filter(p => !subcategoria || p.subcategoria === subcategoria)] as const)
  const subcategorias = Array.from(new Set((produtos ?? []).filter(p => p.categoria === categoria && p.subcategoria).map(p => p.subcategoria!))).sort((a, b) => a.localeCompare(b, 'pt'))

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
  const tipo = itens.map(x => TIPO_POR_CATEGORIA[x.produto.categoria]).find(Boolean) ?? 'experience'
  const joga = tipo === 'experience' && itens.some(x => x.produto.categoria === 'experience')
  const campos = joga && doDia ? verHora(doDia, hora, pessoas) : null
  const livres = campos && campos.rondas !== 1 ? horasLivres(doDia!, hora, pessoas) : []
  const clienteOk = nome.trim() && telefone.trim() && EMAIL.test(email.trim())
  const horas = Math.max(0.25, Math.max(0, ...itens.map(x => x.produto.duracaoMinutos || 0)) / 60 || 1)

  const podeFaturar = !!faturacao?.pronta && !!metodo && total > 0
  const faturar = podeFaturar && querFatura

  const criar = async () => {
    setErro('')
    if (!clienteOk) return setErro(email.trim() && !EMAIL.test(email.trim()) ? t.w_email_mau : t.w_falta_cliente)
    setACriar(true)
    const post = (url: string, corpo: unknown) =>
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    try {
      const r = await post('/api/crm/bookings', {
        estado: 'booked', tipo, origem, data, hora, horas, pessoas, descontoCentimos,
        nomeCliente: nome.trim(), telefoneCliente: telefone.trim(), emailCliente: email.trim(),
        descricao: itens.map(x => `${x.quantidade}x ${x.produto.nome}`).join(', ').slice(0, 500),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error === 'email' ? t.erro : t.erro)
      for (const x of itens) await post(`/api/crm/bookings/${j._id}/linhas`, { produtoId: x.produto._id, quantidade: x.quantidade, hora })
      if (metodo && total > 0) await post(`/api/crm/bookings/${j._id}/pagamentos`, { valorCentimos: total, metodo, nota: '' })
      if (mensagem.trim()) await post(`/api/crm/bookings/${j._id}/mensagens`, { texto: mensagem.trim(), importante: true })
      if (faturar) {
        // Se a fatura falhar a reserva já existe: o motivo aparece na página dela, onde se tenta outra vez
        const f = await post(`/api/crm/bookings/${j._id}/fatura`, { nif, nome: nome.trim() }).catch(() => null)
        if (!f?.ok) sessionStorage.setItem(`fatura-${j._id}`, (await f?.json().catch(() => null))?.error ?? t.erro)
      }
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
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><PlusCircleIcon className="h-6 w-6 text-park-600" />{t.nova}</h1>
          <p className="text-sm text-gray-500 mt-1">{t.w_desc}</p>
        </div>
        <div className="sm:sticky top-0 z-10 -mx-1 px-1 py-1 bg-park-50/80 backdrop-blur rounded-2xl space-y-2">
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
          {podeFaturar && (
            <div className="mt-3 space-y-2">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={querFatura} onChange={e => setQuerFatura(e.target.checked)} className="h-4 w-4 accent-park-600" />
                {t.w_faturar}
              </label>
              {querFatura && <input value={nif} onChange={e => setNif(e.target.value)} inputMode="numeric" maxLength={15} placeholder={t.fat_nif} aria-label={t.fat_nif} className={caixa} />}
              {querFatura && faturacao?.modo !== 'normal' && <p className="rounded-lg bg-amber-50 text-amber-800 px-3 py-2 text-xs">{t.fat_teste}</p>}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t.w_quem}</p>
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder={`${t.w_nome_ph} *`} maxLength={160} required className={caixa} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
            <input type="tel" value={telefone} onChange={e => setTelefone(e.target.value)} placeholder={`${t.telefoneCliente} *`} maxLength={30} required className={caixa} />
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email *" maxLength={200} required className={caixa} />
          </div>
          {outros.length > 0 && (
            <div className="rounded-xl border border-park-100 bg-park-50/60 p-2">
              <p className="text-xs text-gray-500 mb-1">{t.w_existe}</p>
              {outros.map(c => (
                <button key={c._id} onClick={() => escolherCliente(c)} className="block w-full text-left px-2 py-1.5 rounded-lg hover:bg-white text-sm">
                  <span className="font-medium text-gray-900">{[c.nome, c.apelido].filter(Boolean).join(' ')}</span>
                  <span className="text-gray-500 text-xs"> · {[c.telefone, c.email].filter(Boolean).join(' · ')}</span>
                </button>
              ))}
            </div>
          )}
          <select value={origem} onChange={e => setOrigem(e.target.value)} aria-label={t.w_origem} className={caixa}>
            {ORIGENS.map(o => <option key={o} value={o}>{t.w_origem} {t.origens[o]}</option>)}
          </select>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t.w_quando}</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={data} onChange={e => setData(e.target.value)} className={caixa} />
            <select value={hora} onChange={e => setHora(e.target.value)} className={caixa}>
              {HORAS.map(h => <option key={h} value={h}>{h}</option>)}
            </select>
          </div>
          {campos && (
            <div className={`rounded-xl px-3 py-2 text-sm ${campos.rondas === 1 ? 'bg-green-50 text-green-800' : campos.rondas ? 'bg-amber-50 text-amber-900' : 'bg-red-50 text-red-800'}`}>
              <p className="font-medium">
                {campos.rondas === 1
                  ? t.c_ok.replace('{p}', String(pessoas)).replace('{c}', String(campos.precisa))
                  : campos.rondas
                    ? t.c_rondas.replace('{l}', String(campos.livres)).replace('{r}', String(campos.rondas))
                    : t.c_cheio.replace('{h}', hora)}
              </p>
              {livres.length > 0 && (
                <p className="mt-1 flex flex-wrap items-center gap-1">
                  <span>{t.c_sugestoes}</span>
                  {livres.map(h => (
                    <button key={h} onClick={() => setHora(h)} className="px-2 py-0.5 rounded-full bg-white border border-current/20 font-semibold hover:bg-gray-50">{h}</button>
                  ))}
                </p>
              )}
              {!campos.rondas && <p className="text-xs mt-1">{t.c_mesmo_assim}</p>}
            </div>
          )}
        </div>

        <textarea value={mensagem} onChange={e => setMensagem(e.target.value)} rows={2} maxLength={2000} placeholder={t.w_mensagem_ph} className={caixa} />

        {erro && <p className="text-sm text-red-700">{erro}</p>}
        <button
          onClick={criar}
          disabled={aCriar || itens.length === 0 || !hora || !data}
          className="w-full py-3 text-base font-bold rounded-full bg-park-600 text-white hover:bg-park-700 disabled:opacity-40 shadow"
        >
          {aCriar ? t.w_a_criar : `${faturar ? t.w_criar_faturar : t.w_criar}${total ? ` · ${euros(total)}` : ''}`}
        </button>
      </aside>
    </div>
  )
}
