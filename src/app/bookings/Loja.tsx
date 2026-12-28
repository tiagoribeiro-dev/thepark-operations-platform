'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { MinusIcon, PlusIcon, XMarkIcon, MagnifyingGlassIcon, TagIcon, BanknotesIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { imprimirJa } from '@/app/components/Impressora'
import { useTextosBooking, euros, paraCentimos } from './textos'
import { categoriaDaLinha, ganho, type Bases } from '@/lib/crm/comissoes'
import { foraDoHorario } from '@/lib/permissoes'
import { PAISES } from '@/lib/crm/paises'
import { ESPUMANTE } from '@/lib/crm/grupos'
import { estadoDesconto, precoSemDesconto, precoUnitario, repartirDesconto, repartirPagamento, totais, type Desconto, type Escalao } from '@/lib/crm/precos'

// Escolher produtos, carrinho e pagamento: usado na Nova reserva e na Venda.
export type Produto = {
  _id: string; nome: string; categoria: string; precoCentimos: number; taxaIva: number; porPessoa: boolean; duracaoMinutos: number
  posId?: number; subcategoria?: string; codigo?: string; escaloes?: Escalao[]; desconto?: Desconto | null; stockMinimo?: number | null; vendas?: number
}
type Item = { produto: Produto; quantidade: number; auto: boolean } // auto = acompanha o nº de pessoas
type Codigo = { codigo: string; emPercentagem: boolean; valor: number; categorias: string[]; maxDescontoCentimos?: number | null }
type Faturacao = { pronta: boolean; modo: string; conta?: boolean } | null

export const ATIVIDADES = ['experience', 'party', 'teambuilding', 'school', 'room']
export const BALCAO = ['snacks', 'drinks', 'food', 'ice_cream', 'chocolates', 'gift_card', 'other']
export const caixa = 'w-full px-4 py-3 text-base border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-park-500'

const eAtividade = (x: Item) => x.produto.porPessoa && ATIVIDADES.includes(x.produto.categoria)

// servir = registar bebidas de um pack, sem vender; seguir = a página pergunta quantas pessoas são, e uma experiência sozinha é sempre para todas
export function useCarrinho(pessoasInicial = 1, servir = false, seguir = false) {
  const [produtos, setProdutos] = useState<Produto[] | null>(null)
  const [stock, setStock] = useState<Record<string, number>>({}) // id no Cloudware -> quantidade
  const [itens, setItens] = useState<Item[]>([])
  const [pessoas, setPessoas] = useState(pessoasInicial)
  const [desconto, setDesconto] = useState('')
  const [emPercentagem, setEmPercentagem] = useState(true)
  const [fora, setFora] = useState<string[]>([]) // produtos a que o desconto não se aplica
  const [codigo, setCodigo] = useState<Codigo | null>(null)
  const [faturacao, setFaturacao] = useState<Faturacao>(null)
  const [minha, setMinha] = useState<{ percentagem: number } | null>(null) // a percentagem em que o mês vai

  // Começar com produtos já escolhidos (ex. os da pré-reserva): espera que os produtos cheguem
  const [porEncher, encher] = useState<{ produtoId: string; quantidade: number }[] | null>(null)
  useEffect(() => {
    if (!produtos || !porEncher) return
    setItens(porEncher.flatMap(i => produtos.filter(p => p._id === i.produtoId).map(p => ({ produto: p, quantidade: i.quantidade, auto: p.porPessoa && i.quantidade === pessoas }))))
    encher(null)
  }, [produtos, porEncher])

  const lerStock = () => { fetch('/api/crm/produtos/stock').then(r => (r.ok ? r.json() : {})).then(setStock).catch(() => {}) }
  const lerComissao = () => { fetch('/api/crm/comissao').then(r => (r.ok ? r.json() : null)).then(setMinha).catch(() => {}) }
  useEffect(() => {
    lerComissao()
    fetch('/api/crm/produtos?ativos=1').then(r => (r.ok ? r.json() : [])).then((l: Produto[]) => setProdutos(servir ? l : l.filter(p => p.codigo !== ESPUMANTE)))
    lerStock()
    fetch('/api/crm/faturacao').then(r => (r.ok ? r.json() : null)).then(setFaturacao).catch(() => {})
  }, [])

  // Duas experiências dividem o grupo; tirando uma, a que fica volta a ser para todos
  const tirar = (lista: Item[], id: string) => {
    const nova = lista.filter(x => x.produto._id !== id)
    const ficam = nova.filter(eAtividade)
    return seguir && ficam.length === 1 && lista.filter(eAtividade).length > 1 ? nova.map(x => (x === ficam[0] ? { ...x, quantidade: pessoas, auto: true } : x)) : nova
  }
  // Carregar num produto escolhe-o; carregar outra vez tira-o (a quantidade muda-se no resumo)
  const alternar = (p: Produto) =>
    setItens(lista => lista.some(x => x.produto._id === p._id)
      ? tirar(lista, p._id)
      : [...lista, { produto: p, quantidade: p.porPessoa ? pessoas : 1, auto: p.porPessoa }])
  const trocar = (id: string, p: Produto) => setItens(lista => lista.map(x => (x.produto._id === id ? { ...x, produto: p } : x)))
  const mudarQtd = (id: string, delta: number) =>
    setItens(lista => {
      const n = (lista.find(x => x.produto._id === id)?.quantidade ?? 0) + delta
      return n <= 0 ? tirar(lista, id) : lista.map(x => (x.produto._id === id ? { ...x, quantidade: n, auto: seguir && x.produto.porPessoa && n === pessoas } : x))
    })
  const mudarPessoas = (n: number) => {
    const v = Math.max(1, Math.min(500, n))
    setPessoas(v)
    setItens(lista => lista.map(x => (x.auto ? { ...x, quantidade: v } : x)))
  }
  const paraTodos = (x: Item) => seguir && x.auto && eAtividade(x) && itens.filter(eAtividade).length === 1
  const paraAlguns = (x: Item) => seguir && x.produto.porPessoa && x.quantidade < pessoas
  const usarCodigo = (c: Codigo | null) => {
    setCodigo(c)
    setEmPercentagem(c ? c.emPercentagem : true)
    setDesconto(!c ? '' : c.emPercentagem ? String(c.valor).replace('.', ',') : (c.valor / 100).toFixed(2).replace('.', ','))
  }
  // Os descontos não se acumulam: um grupo que já tem os 10% não leva código, nem o leva um produto em promoção
  const precoDeGrupo = itens.some(x => precoSemDesconto(x.produto, x.quantidade) < x.produto.precoCentimos)
  // O código pode só valer para algumas categorias; nas outras nem se escolhe
  const podeDesconto = (p: Produto) => p.categoria !== 'gift_card' && (!codigo || (!precoDeGrupo && !(p.desconto && estadoDesconto(p.desconto) === 'ativo') && (!codigo.categorias.length || codigo.categorias.includes(p.categoria))))
  const temDesconto = (p: Produto) => podeDesconto(p) && !fora.includes(p._id)
  const mudarDesconto = (p: Produto) => setFora(l => (l.includes(p._id) ? l.filter(x => x !== p._id) : [...l, p._id]))

  const preco = (x: Item) => precoUnitario(x.produto, x.quantidade)
  const valorDesconto = emPercentagem ? Number(desconto.replace(',', '.')) : paraCentimos(desconto)
  const linhasDesconto = itens.map(x => ({ valor: preco(x) * x.quantidade, entra: temDesconto(x.produto) }))
  const semMaximo = repartirDesconto(linhasDesconto, valorDesconto, emPercentagem)
  // O código pode ter um desconto máximo: passando dele, fica esse máximo repartido pelas mesmas linhas
  const maximo = codigo?.maxDescontoCentimos ?? 0
  const descontos = maximo && semMaximo.reduce((s, d) => s + d, 0) > maximo ? repartirDesconto(linhasDesconto, maximo, false) : semMaximo
  const conta = totais({ linhas: itens.map((x, i) => ({ quantidade: x.quantidade, precoCentimos: preco(x), taxaIva: x.produto.taxaIva, descontoCentimos: descontos[i] })) })
  const paraGravar = itens.map((x, i) => ({ produtoId: x.produto._id, quantidade: x.quantidade, descontoCentimos: descontos[i] }))
  const limpar = () => { setItens([]); usarCodigo(null); setFora([]); lerStock(); lerComissao() }
  // Quanto ganha quem vende, sobre o valor sem IVA. As experiências podem ser a dividir (leads) ou não dar comissão (reservas do site); o bar e o Play Again são sempre de quem os vende
  const bases: Bases = {}
  itens.forEach((x, i) => { const c = categoriaDaLinha(x.produto); bases[c] = (bases[c] ?? 0) + totais({ linhas: [{ quantidade: x.quantidade, precoCentimos: preco(x), taxaIva: x.produto.taxaIva, descontoCentimos: descontos[i] }] }).liquido })
  const ganhoVenda = minha ? ganho(bases, minha.percentagem) : 0
  const ganhoSozinho = minha ? ganho({ bar: bases.bar, play_again: bases.play_again }, minha.percentagem) : 0
  const temExperiencias = !!(bases.experiencias || bases.festas || bases.teambuilding)

  return {
    produtos, stock, itens, pessoas, desconto, setDesconto, haDesconto: valorDesconto > 0, emPercentagem, setEmPercentagem, codigo, usarCodigo, precoDeGrupo, podeDesconto, temDesconto, mudarDesconto,
    faturacao, alternar, trocar, mudarQtd, mudarPessoas, paraTodos, paraAlguns, preco, conta, total: conta.bruto, paraGravar, limpar, ganhoVenda, ganhoSozinho, temExperiencias, encher,
  }
}
export type Carrinho = ReturnType<typeof useCarrinho>

/** Cartões de produtos: toca-se para escolher e outra vez para tirar */
export function Cartoes({ carrinho, lista }: { carrinho: Carrinho; lista: Produto[] }) {
  const t = useTextosBooking()
  const { stock, itens, alternar, preco } = carrinho
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3">
      {lista.map(p => {
        const no = itens.find(x => x.produto._id === p._id)
        const ha = p.posId === undefined ? undefined : stock[p.posId]
        const pouco = ha !== undefined && ha < (p.stockMinimo || -Infinity)
        const agora = precoUnitario(p, 1)
        const menor = p.escaloes?.length ? Math.min(...p.escaloes.map(e => precoUnitario(p, e.de))) : 0
        return (
          <button
            key={p._id}
            type="button"
            onClick={() => alternar(p)}
            aria-pressed={!!no}
            className={`flex flex-col justify-between min-h-[6.5rem] text-left rounded-2xl border p-3 transition shadow-sm ${
              no ? 'border-park-500 bg-park-50 ring-2 ring-park-200' : 'border-gray-100 bg-white hover:border-park-300 hover:shadow'
            }`}
          >
            <p className="font-semibold text-gray-900 text-sm leading-snug">{p.nome}</p>
            <div className="mt-2">
              <p className="leading-tight">
                {agora < p.precoCentimos && <s className="mr-1.5 text-sm text-gray-500">{euros(p.precoCentimos)}</s>}
                <span className="text-xl font-bold text-park-700">{euros(agora)}</span>
                <span className="block text-xs text-gray-500">
                  {p.porPessoa ? t.w_por_pessoa : t.w_por_unidade} · {t.k_iva.replace('{t}', String(p.taxaIva))}
                  {menor > 0 && menor < agora ? ` · ${t.k_desde.replace('{v}', euros(menor))}` : ''}
                </span>
              </p>
              {ha !== undefined && (
                <p className={`mt-1 text-xs font-medium ${ha < (no?.quantidade ?? 1) ? 'text-red-600' : pouco ? 'text-amber-700' : 'text-gray-500'}`}>
                  {ha > 0 ? t.st_stock.replace('{n}', String(ha)) : t.st_sem_stock}{pouco ? ` · ${t.k_comprar}` : ''}
                </p>
              )}
              {no && (
                <p className="mt-1.5 inline-block rounded-full bg-park-600 text-white text-xs font-semibold px-2 py-0.5">
                  {no.quantidade} × {euros(preco(no))} = {euros(no.quantidade * preco(no))}
                </p>
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}

/** Pesquisa + categorias + cartões. Sem categoria inicial começa pelos mais usados. so = esconder alguns produtos; depois = o que aparece a seguir à categoria escolhida; nomes = outro nome para uma categoria. */
export function EscolherProdutos({ carrinho, permitidas: fixas, aoCategoria, inicial, so, depois, nomes }: {
  carrinho: Carrinho; permitidas: string[]; aoCategoria?: (c: string) => void; inicial?: string; so?: (p: Produto) => boolean; depois?: (categoria: string) => ReactNode; nomes?: Record<string, string>
}) {
  const t = useTextosBooking()
  const { produtos } = carrinho
  const [busca, setBusca] = useState('')
  const [escolhida, setCategoria] = useState(inicial ?? '')
  const [subcategoria, setSubcategoria] = useState('') // ex. Vinhos, Cerveja; vazio = todas
  useEffect(() => { if (inicial) setCategoria(inicial) }, [inicial])

  // As categorias criadas pela equipa vendem-se como as do balcão
  const permitidas = useMemo(
    () => (fixas.includes('other') ? Array.from(new Set([...fixas, ...(produtos ?? []).map(p => p.categoria).filter(c => !(c in t.categorias))])) : fixas),
    [fixas, produtos, t],
  )

  const porCategoria = useMemo(() => {
    // Procura sem ligar a acentos nem maiúsculas, no nome ou na categoria (ex. "festa", "menu", "cafe")
    const simples = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const palavras = simples(busca).split(/\s+/).filter(Boolean)
    const g: Record<string, Produto[]> = {}
    for (const p of produtos ?? []) {
      if (so && !so(p)) continue
      const texto = simples(`${p.nome} ${t.categorias[p.categoria] ?? p.categoria} ${p.subcategoria ?? ''}`)
      if (palavras.every(w => texto.includes(w))) (g[p.categoria] ??= []).push(p)
    }
    return permitidas.filter(c => g[c]?.length).map(c => [c, g[c]] as const)
  }, [produtos, busca, permitidas, so, t])
  // Os que mais se venderam nos últimos meses, para não ser preciso andar à procura
  const maisUsados = inicial ? [] : (produtos ?? []).filter(p => p.vendas && permitidas.includes(p.categoria) && (!so || so(p))).sort((a, b) => b.vendas! - a.vendas!).slice(0, 12)
  const categorias = [...(maisUsados.length >= 4 ? ['mais'] : []), ...permitidas.filter(c => produtos?.some(p => p.categoria === c))]
  const categoria = escolhida || categorias[0]
  // Com pesquisa mostra tudo o que encontrar; sem pesquisa só a categoria escolhida
  const aMostrar = busca.trim()
    ? porCategoria
    : categoria === 'mais' ? [['mais', maisUsados] as const]
    : porCategoria.filter(([c]) => c === categoria).map(([c, l]) => [c, l.filter(p => !subcategoria || p.subcategoria === subcategoria)] as const)
  const subcategorias = Array.from(new Set((produtos ?? []).filter(p => p.categoria === categoria && p.subcategoria).map(p => p.subcategoria!))).sort((a, b) => a.localeCompare(b, 'pt'))

  if (produtos === null) {
    return (
      <div role="status" aria-label={t.a_carregar} className="space-y-4 animate-pulse">
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-14 rounded-2xl bg-gray-200" />)}</div>
        <div className="h-12 rounded-2xl bg-gray-100" />
        <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-28 rounded-2xl bg-gray-100" />)}</div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="relative block">
          <MagnifyingGlassIcon className="h-5 w-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder={t.w_procurar}
            aria-label={t.w_procurar}
            className="w-full pl-12 pr-4 py-2.5 text-base rounded-2xl border border-gray-200 bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-park-500"
          />
        </label>
        {categorias.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-2">
            {categorias.map(c => {
              const ativa = !busca.trim() && c === categoria
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => { setCategoria(c); setSubcategoria(''); setBusca(''); aoCategoria?.(c) }}
                  aria-pressed={ativa}
                  className={`font-semibold text-sm sm:text-base rounded-2xl min-h-[3.5rem] px-2 shadow-sm transition border-2 ${
                    ativa ? 'bg-park-600 border-park-600 text-white' : 'bg-white border-park-200 text-park-800 hover:border-park-500 hover:bg-park-50'
                  }`}
                >
                  {c === 'mais' ? t.mais_usados : nomes?.[c] ?? t.categorias[c] ?? c}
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
                type="button"
                onClick={() => setSubcategoria(s)}
                aria-pressed={subcategoria === s}
                className={`px-4 py-2 text-sm font-semibold rounded-full border ${subcategoria === s ? 'bg-park-800 border-park-800 text-white' : 'bg-white border-park-200 text-park-800 hover:bg-park-50'}`}
              >
                {s || t.p_todas}
              </button>
            ))}
          </div>
        )}
      </div>
      {produtos.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center text-gray-500">
          {t.w_sem_produtos} <Link href="/bookings/products" className="text-park-700 font-medium hover:underline">{t.p_titulo}</Link>
        </div>
      ) : aMostrar.length === 0 ? (
        <p className="text-center text-gray-500 py-10">{t.w_nada.replace('{q}', busca)}</p>
      ) : (
        aMostrar.map(([cat, lista]) => (
          <div key={cat}>
            {busca.trim() && <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{nomes?.[cat] ?? t.categorias[cat] ?? cat}</h2>}
            <Cartoes carrinho={carrinho} lista={lista} />
          </div>
        ))
      )}
      {!busca.trim() && depois?.(categoria)}
    </div>
  )
}

/** semComissao: ninguém ganha com isto (ex. autoconsumo). doSite: reserva feita no site, as experiências não dão comissão. dividida: por quem se divide a das experiências (ver textoDivisao). quando: dia e hora da visita, para as regras dos códigos (sem isto, agora). */
export function ResumoCarrinho({ carrinho, semComissao = false, doSite = false, dividida = '', quando }: { carrinho: Carrinho; semComissao?: boolean; doSite?: boolean; dividida?: string; quando?: { data: string; hora: string } }) {
  const t = useTextosBooking()
  const { itens, pessoas, mudarQtd, paraTodos, paraAlguns, desconto, setDesconto, haDesconto, emPercentagem, setEmPercentagem, codigo, usarCodigo, precoDeGrupo, podeDesconto, temDesconto, mudarDesconto, preco, conta, ganhoVenda, ganhoSozinho, temExperiencias } = carrinho
  const role = useSession().data?.user?.role
  const meu = foraDoHorario(role) ? 0 : dividida || doSite ? ganhoSozinho : ganhoVenda // admins, managers e marketing não recebem comissão
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [aVer, setAVer] = useState(false)
  const [pedePin, setPedePin] = useState(false) // o código precisa do PIN de um gestor
  const [gestores, setGestores] = useState<{ id: string; name: string }[]>([])
  const [gerenteId, setGerenteId] = useState('')
  const [pin, setPin] = useState('')

  const aplicar = async () => {
    setErro('')
    setAVer(true)
    const r = await postJSON('/api/crm/codigos/usar', { codigo: texto.trim(), ...quando, ...(pedePin ? { gerenteId, pin } : {}) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setAVer(false)
    if (r?.ok) {
      usarCodigo(j)
      setTexto('')
      setPedePin(false)
      setPin('')
      return
    }
    if (j?.error === 'pin') {
      setPedePin(true)
      if (!gestores.length) fetch('/api/employees').then(x => (x.ok ? x.json() : [])).then((l: any[]) => setGestores(l.filter(e => ['admin', 'manager'].includes(e.role)))).catch(() => {})
      return
    }
    setPin('')
    setErro(t.k_cod_motivos[j?.error] ?? t.k_codigo_mau)
  }

  return (
    <div className="space-y-3">
      {itens.length === 0 ? (
        <p className="text-sm text-gray-400">{t.w_vazio}</p>
      ) : (
        <ul className="space-y-2">
          {itens.map(x => (
            <li key={x.produto._id} className="text-sm">
              <div className="flex items-center gap-2">
                {paraTodos(x) ? <span className="font-semibold whitespace-nowrap">{x.quantidade} ×</span> : (
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => mudarQtd(x.produto._id, -1)} aria-label={`-1 ${x.produto.nome}`} className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center"><MinusIcon className="h-3 w-3" /></button>
                    <span className="w-6 text-center font-semibold">{x.quantidade}</span>
                    <button type="button" onClick={() => mudarQtd(x.produto._id, 1)} aria-label={`+1 ${x.produto.nome}`} className="h-6 w-6 rounded-full bg-gray-100 flex items-center justify-center"><PlusIcon className="h-3 w-3" /></button>
                  </div>
                )}
                <span className="flex-1 min-w-0 text-gray-800 truncate" title={x.produto.nome}>{x.produto.nome}</span>
                <span className="text-xs text-gray-400">{x.produto.taxaIva}%</span>
                <span className="text-gray-900 font-medium">
                  {preco(x) < precoSemDesconto(x.produto, x.quantidade) && <s className="mr-1 text-xs font-normal text-gray-500">{euros(x.quantidade * precoSemDesconto(x.produto, x.quantidade))}</s>}
                  {euros(x.quantidade * preco(x))}
                </span>
                <button type="button" onClick={() => mudarQtd(x.produto._id, -x.quantidade)} aria-label={`${t.tirar} ${x.produto.nome}`} className="text-gray-300 hover:text-red-500"><XMarkIcon className="h-4 w-4" /></button>
              </div>
              {paraAlguns(x) && <p className="ml-[5.5rem] text-xs text-gray-500">{t.k_para_alguns.replace('{n}', String(x.quantidade)).replace('{p}', String(pessoas))}</p>}
              {haDesconto && (
                <label className={`ml-[4.75rem] flex items-center gap-1.5 text-xs ${podeDesconto(x.produto) ? 'text-gray-600' : 'text-gray-300'}`}>
                  <input type="checkbox" checked={temDesconto(x.produto)} disabled={!podeDesconto(x.produto)} onChange={() => mudarDesconto(x.produto)} className="h-3.5 w-3.5 accent-park-600" />
                  {t.k_desc_em}
                </label>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-gray-100 pt-3 space-y-2 text-sm">
        {codigo ? (
          <p className="flex flex-wrap items-center gap-2 rounded-lg bg-park-50 text-park-800 px-3 py-1.5 font-semibold">
            <TagIcon className="h-4 w-4" /><span className="mr-auto">{codigo.codigo}</span>
            <button type="button" onClick={() => usarCodigo(null)} aria-label={t.tirar}><XMarkIcon className="h-4 w-4" /></button>
            {precoDeGrupo && <span className="w-full font-normal text-amber-800">{t.k_codigo_grupo}</span>}
          </p>
        ) : (
          <form onSubmit={e => { e.preventDefault(); if (texto.trim()) aplicar() }} className="space-y-2">
            <div className="flex gap-2">
              <input value={texto} onChange={e => { setTexto(e.target.value.toUpperCase()); setPedePin(false) }} maxLength={30} placeholder={t.codigoPromocional} aria-label={t.codigoPromocional} className="flex-1 min-w-0 px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500" />
              {!pedePin && (
                <button disabled={!texto.trim() || aVer} className="flex items-center gap-1.5 px-3 rounded-lg border border-park-200 text-park-800 font-semibold hover:bg-park-50 disabled:opacity-40">
                  {aVer && <span className="h-3.5 w-3.5 rounded-full border-2 border-park-200 border-t-park-700 animate-spin" aria-hidden />}{aVer ? t.k_cod_a_ver : t.k_aplicar}
                </button>
              )}
            </div>
            {pedePin && (
              <div className="rounded-lg bg-amber-50 p-2 space-y-2">
                <p className="text-amber-800">{t.k_cod_pin_pede}</p>
                <div className="flex gap-2">
                  <select required value={gerenteId} onChange={e => setGerenteId(e.target.value)} aria-label={t.k_cod_gestor} className="flex-1 min-w-0 px-2 py-1.5 border border-gray-200 rounded-lg bg-white">
                    <option value="">{t.k_cod_gestor}</option>
                    {gestores.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <input required type="password" inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} placeholder={t.k_cod_pin} aria-label={t.k_cod_pin} className="w-20 px-2 py-1.5 border border-gray-200 rounded-lg" />
                  <button disabled={aVer || !gerenteId || pin.length !== 4} className="flex items-center gap-1.5 px-3 rounded-lg bg-park-600 text-white font-semibold disabled:opacity-40">
                    {aVer && <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}{aVer ? t.k_cod_a_ver : t.k_cod_confirmar}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
        {erro && <p role="alert" className="text-red-700">{erro}</p>}
        <div className="flex items-center justify-between gap-2">
          <span className="text-gray-500">{t.desconto}</span>
          <div className="flex items-center gap-1">
            <input
              value={desconto}
              onChange={e => setDesconto(e.target.value.replace(/[^\d.,]/g, ''))}
              disabled={!!codigo}
              inputMode="decimal"
              placeholder="0"
              aria-label={t.desconto}
              className="w-20 px-2 py-1 text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500 disabled:bg-gray-50"
            />
            <div className="flex rounded-lg border border-gray-200 overflow-hidden">
              {[true, false].map(p => (
                <button key={String(p)} type="button" disabled={!!codigo} aria-pressed={emPercentagem === p} onClick={() => setEmPercentagem(p)} className={`px-2.5 py-1 font-semibold ${emPercentagem === p ? 'bg-park-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                  {p ? '%' : '€'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {conta.bruto > 0 && (
        <dl className="text-xs text-gray-500 space-y-0.5 border-t border-gray-100 pt-2">
          <div className="flex justify-between"><dt>{t.k_base}</dt><dd>{euros(conta.liquido)}</dd></div>
          {conta.porTaxa.map(x => <div key={x.taxa} className="flex justify-between"><dt>{t.k_iva.replace('{t}', String(x.taxa))}</dt><dd>{euros(x.iva)}</dd></div>)}
        </dl>
      )}
      {conta.desconto > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-gray-400 line-through">{euros(conta.subtotal)}</span>
          <span className="text-red-600 font-medium">−{euros(conta.desconto)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-gray-500">Total</span>
        <span className="text-2xl font-bold text-gray-900">{euros(conta.bruto)}</span>
      </div>
      {dividida && temExperiencias && !doSite && !semComissao && <p className="rounded-xl bg-park-50 text-park-800 px-3 py-2 text-sm">{t.k_dividida}: <b>{dividida}</b></p>}
      {meu > 0 && !semComissao && (
        <p className="flex items-center gap-2 rounded-xl bg-park-50 text-park-800 px-3 py-2 text-sm">
          <BanknotesIcon className="h-5 w-5" />
          <span className="mr-auto">{t.k_vai_ganhar}</span>
          <b className="text-base">{euros(meu)}</b>
        </p>
      )}
    </div>
  )
}

/** Parte de um pagamento (ex. 20 € em cartão e o resto em dinheiro); valor vazio = o resto */
export type Parte = { metodo: string; valor: string }
export const valorDasPartes = (partes: Parte[], total: number) => repartirPagamento(partes.map(p => (p.valor.trim() ? paraCentimos(p.valor) : null)), total)

/** Como pagou (num ou em vários métodos), troco e fatura. Sem método ('') quer dizer que ainda não pagou. */
export function usePagamento(faturacao: Faturacao, total: number, parcial = false) {
  const t = useTextosBooking()
  const [partes, mudarPartes] = useState<Parte[]>([{ metodo: '', valor: '' }])
  const setPartes = (l: Parte[]) => mudarPartes(l.length === 1 ? [{ ...l[0], valor: '' }] : l) // um método só paga tudo
  const setMetodo = (metodo: string) => setPartes([{ metodo, valor: '' }])
  const metodo = partes[0].metodo
  const valores = valorDasPartes(partes, total)
  const bate = valores.every(v => v > 0) && valores.reduce((s, v) => s + v, 0) === total
  const pagamentos = partes.map((p, i) => ({ metodo: p.metodo, valorCentimos: valores[i] }))
  const resumo = partes.length === 1 ? t.metodos[metodo] : pagamentos.map(p => `${t.metodos[p.metodo]} ${euros(p.valorCentimos)}`).join(' + ')
  const [recebido, setRecebido] = useState('')
  const [querFatura, setQuerFatura] = useState(true)
  const podeFaturar = !parcial || !!faturacao?.conta // em conta-corrente um sinal sai com a fatura do total e o recibo
  const saiJa = podeFaturar && querFatura
  const falta = partes.length > 1 && !bate ? t.k_partes_mal.replace('{v}', euros(total)) : ''
  const limpar = () => { setMetodo(''); setRecebido('') }
  return { faturacao, total, partes, setPartes, pagamentos, resumo, metodo, setMetodo, recebido, setRecebido, querFatura, setQuerFatura, podeFaturar, saiJa, falta, limpar }
}
export type Pagar = ReturnType<typeof usePagamento>

export const METODOS = ['cash', 'card', 'mbway', 'transfer']

/** As partes de um pagamento, uma por método, e o botão para juntar mais um */
export function Partes({ partes, aoMudar, total, metodos = METODOS }: { partes: Parte[]; aoMudar: (l: Parte[]) => void; total: number; metodos?: string[] }) {
  const t = useTextosBooking()
  const valores = valorDasPartes(partes, total)
  const mudar = (i: number, x: Partial<Parte>) => aoMudar(partes.map((p, j) => (j === i ? { ...p, ...x } : p)))
  const juntar = () => aoMudar([...partes, { metodo: metodos.find(m => !partes.some(p => p.metodo === m)) ?? metodos[0], valor: '' }])
  const campo = 'min-w-0 px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
  return (
    <div className="space-y-2">
      {partes.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <select value={p.metodo} onChange={e => mudar(i, { metodo: e.target.value })} aria-label={t.metodo} className={`${campo} flex-1`}>
            {metodos.map(m => <option key={m} value={m}>{t.metodos[m]}</option>)}
          </select>
          <input value={p.valor} onChange={e => mudar(i, { valor: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder={((valores[i] || 0) / 100).toFixed(2).replace('.', ',')} aria-label={t.valor} className={`${campo} w-28 text-right font-semibold`} />
          <span className="text-gray-500">€</span>
          {partes.length > 1 && <button type="button" onClick={() => aoMudar(partes.filter((_, j) => j !== i))} aria-label={`${t.tirar} ${t.metodos[p.metodo]}`} className="text-gray-400 hover:text-red-600"><XMarkIcon className="h-5 w-5" /></button>}
        </div>
      ))}
      <MaisUmMetodo aoClicar={juntar} />
    </div>
  )
}
const MaisUmMetodo = ({ aoClicar }: { aoClicar: () => void }) => {
  const t = useTextosBooking()
  return <button type="button" onClick={aoClicar} className="flex items-center gap-1.5 text-sm font-semibold text-park-700 hover:text-park-900"><PlusIcon className="h-4 w-4" />{t.k_outro_metodo}</button>
}

/** extras: outras opções além dos métodos, ex. [['', 'Ainda não']] */
export function Pagamento({ p, extras = [] }: { p: Pagar; extras?: [string, string][] }) {
  const t = useTextosBooking()
  const real = METODOS.includes(p.metodo)
  const dinheiro = p.pagamentos.find(x => x.metodo === 'cash')?.valorCentimos ?? 0
  const troco = paraCentimos(p.recebido) - dinheiro
  return (
    <div className="space-y-3">
      {p.partes.length > 1 ? <Partes partes={p.partes} aoMudar={p.setPartes} total={p.total} /> : <div className="grid grid-cols-2 gap-2">
        {[...METODOS.map(m => [m, t.metodos[m]]), ...extras].map(([m, n]) => (
          <button key={m || 'nao'} type="button" onClick={() => p.setMetodo(p.metodo === m ? '' : m)} aria-pressed={p.metodo === m} className={`min-h-[3.25rem] px-2 rounded-xl border-2 font-semibold ${p.metodo === m ? 'bg-park-600 text-white border-park-600' : 'bg-white border-park-200 text-park-800 hover:border-park-500'}`}>
            {n}
          </button>
        ))}
      </div>}
      {real && p.partes.length === 1 && <MaisUmMetodo aoClicar={() => p.setPartes([...p.partes, { metodo: p.metodo === 'cash' ? 'card' : 'cash', valor: '' }])} />}
      {dinheiro > 0 && (
        <div className="rounded-xl bg-gray-50 p-3 space-y-2">
          <label className="flex items-center justify-between gap-3 text-sm text-gray-700">
            {t.k_recebido}
            <input value={p.recebido} onChange={e => p.setRecebido(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder={(dinheiro / 100).toFixed(2).replace('.', ',')} className="w-32 px-3 py-2 text-right text-lg font-semibold border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500" />
          </label>
          {Number.isFinite(troco) && (
            <p className={`flex items-baseline justify-between ${troco < 0 ? 'text-red-700' : 'text-park-800'}`}>
              <span className="text-sm">{troco < 0 ? t.k_faltam : t.k_troco}</span><span className="text-2xl font-bold">{euros(Math.abs(troco))}</span>
            </p>
          )}
        </div>
      )}
      {real && p.podeFaturar && (
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={p.querFatura} onChange={e => p.setQuerFatura(e.target.checked)} className="h-4 w-4 accent-park-600" />
          {t.w_faturar}
        </label>
      )}
      {real && p.saiJa && <EscolherImpressora />}
      {real && p.podeFaturar && p.querFatura && p.faturacao?.modo === 'tests' && <p className="rounded-lg bg-amber-50 text-amber-800 px-3 py-2 text-xs">{t.fat_teste}</p>}
    </div>
  )
}

export type Fiscal = { nome: string; nif: string; po: string; pais: string; morada: string; codigoPostal: string; cidade: string; email: string }
export const FISCAL_VAZIO: Fiscal = { nome: '', nif: '', po: '', pais: 'PT', morada: '', codigoPostal: '', cidade: '', email: '' }

/** Contribuinte e morada para a fatura (pode ser outra pessoa ou empresa). Sempre opcional. */
export function DadosFatura({ v, aoMudar, copiar }: { v: Fiscal; aoMudar: (f: Fiscal) => void; copiar?: Partial<Fiscal> }) {
  const t = useTextosBooking()
  const [procura, setProcura] = useState('') // o NIF que se acabou de escrever
  const [achados, setAchados] = useState<Omit<Fiscal, 'nif' | 'pais' | 'po'>[] | 'erro' | null>(null)
  const mudar = (k: keyof Fiscal) => (e: { target: { value: string } }) => aoMudar({ ...v, [k]: e.target.value })
  const campo = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'

  // Ao escrever o NIF, procura de quem é; os dados só se preenchem quando se carrega no nome
  const mudarNif = (m: Partial<Fiscal>) => {
    const novo = { ...v, ...m }
    aoMudar(novo)
    setProcura(novo.nif.replace(/[^a-z0-9]/gi, '').length < (novo.pais === 'PT' ? 9 : 5) ? '' : String(new URLSearchParams({ pais: novo.pais, nif: novo.nif })))
  }
  useEffect(() => {
    setAchados(null)
    if (!procura) return
    let atual = true
    const id = setTimeout(() => {
      fetch(`/api/crm/vies?${procura}`)
        .then(r => (r.ok ? r.json() : Promise.reject()))
        .then(j => atual && setAchados(j.achados))
        .catch(() => atual && setAchados('erro'))
    }, 400)
    return () => { atual = false; clearTimeout(id) }
  }, [procura])

  return (
    <div className="space-y-2">
      {copiar && <button type="button" onClick={() => aoMudar({ ...v, ...copiar })} className="text-sm font-semibold text-park-700 hover:underline">{t.k_copiar}</button>}
      <div className="flex gap-2">
        <select value={v.pais} onChange={e => mudarNif({ pais: e.target.value })} aria-label={t.k_pais} className={`${campo} !w-20`}>{PAISES.map(p => <option key={p}>{p}</option>)}</select>
        <input value={v.nif} onChange={e => mudarNif({ nif: e.target.value })} maxLength={20} placeholder="NIF" aria-label="NIF" className={campo} />
      </div>
      {procura && (Array.isArray(achados) && achados.length ? (
        <ul className="rounded-lg border border-gray-200 bg-white shadow-md divide-y divide-gray-100 overflow-hidden">
          {achados.map(a => (
            <li key={a.nome}>
              <button type="button" onClick={() => { aoMudar({ ...v, ...a, email: a.email || v.email }); setProcura('') }} className="block w-full px-3 py-2 text-left text-sm hover:bg-park-50">
                <span className="block font-semibold text-gray-900">{a.nome}</span>
                <span className="block text-xs text-gray-500">{[a.morada, a.codigoPostal, a.cidade].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-xs text-gray-700 bg-gray-50 rounded-lg px-3 py-2">{!achados ? t.k_nif_a_ver : achados === 'erro' ? t.k_nif_erro : t.k_nif_nada}</p>
      ))}
      <input value={v.po} onChange={mudar('po')} maxLength={50} placeholder={t.empresaPo} aria-label={t.empresaPo} className={campo} />
      <input value={v.nome} onChange={mudar('nome')} maxLength={200} placeholder={t.empresaNome} aria-label={t.empresaNome} className={campo} />
      <input value={v.morada} onChange={mudar('morada')} maxLength={300} placeholder={t.empresaMorada} aria-label={t.empresaMorada} className={campo} />
      <div className="grid grid-cols-2 gap-2">
        <input value={v.codigoPostal} onChange={mudar('codigoPostal')} maxLength={20} placeholder={t.empresaCP} aria-label={t.empresaCP} className={campo} />
        <input value={v.cidade} onChange={mudar('cidade')} maxLength={80} placeholder={t.empresaCidade} aria-label={t.empresaCidade} className={campo} />
      </div>
      <input type="email" value={v.email} onChange={mudar('email')} maxLength={200} placeholder={t.empresaEmail} aria-label={t.empresaEmail} className={campo} />
    </div>
  )
}

/** Segunda confirmação. O foco começa no "Não", para um Enter sem querer não confirmar. */
export function Confirmar({ texto, aoSim, aoNao }: { texto: string; aoSim: () => void; aoNao: () => void }) {
  const t = useTextosBooking()
  return (
    <div role="alertdialog" aria-modal="true" aria-label={t.k_confirmar} onKeyDown={e => e.key === 'Escape' && aoNao()} className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-6 text-center space-y-4">
        <p className="text-xl font-bold text-gray-900">{t.k_confirmar}</p>
        <p className="text-gray-700">{texto}</p>
        <div className="grid grid-cols-2 gap-3">
          <button autoFocus type="button" onClick={aoNao} className="py-3 rounded-2xl bg-park-600 text-white font-bold hover:bg-park-700 focus:ring-4 focus:ring-park-200">{t.nao}</button>
          <button type="button" onClick={aoSim} className="py-3 rounded-2xl border-2 border-park-200 text-park-800 font-bold hover:bg-park-50">{t.k_sim}</button>
        </div>
      </div>
    </div>
  )
}

export const postJSON = (url: string, corpo: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })

const IMPRESSORA = 'impressora'
export const impressoraEscolhida = () => localStorage.getItem(IMPRESSORA)

/** Onde sai o talão (ex. Receção ou Bar). Cada aparelho lembra-se da sua; só aparece se houver mais do que uma. */
export function EscolherImpressora() {
  const t = useTextosBooking()
  const [lista, setLista] = useState<{ ip: string; nome: string }[]>([])
  const [ip, setIp] = useState('')
  useEffect(() => {
    fetch('/api/crm/impressoras').then(r => (r.ok ? r.json() : null)).then(j => setLista(j?.lista ?? [])).catch(() => {})
    const ler = () => setIp(impressoraEscolhida() ?? '')
    ler()
    window.addEventListener('storage', ler) // noutro sítio da página ou noutro separador
    return () => window.removeEventListener('storage', ler)
  }, [])
  if (lista.length < 2) return null
  const atual = lista.find(x => x.ip === ip) ?? lista[0]
  const escolher = (x: string) => {
    localStorage.setItem(IMPRESSORA, x)
    window.dispatchEvent(new Event('storage'))
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
      <PrinterIcon className="h-5 w-5 text-gray-400" aria-hidden />{t.imp_onde}
      {lista.map(x => (
        <button key={x.ip} type="button" onClick={() => escolher(x.ip)} aria-pressed={x === atual} className={`px-4 py-2 rounded-full border font-semibold ${x === atual ? 'bg-park-600 text-white border-park-600' : 'bg-white border-park-200 text-park-800 hover:border-park-500'}`}>{x.nome}</button>
      ))}
    </div>
  )
}

/** Emite a fatura da reserva e manda-a imprimir. */
export async function emitirFatura(id: string, dados: object): Promise<{ numero: string; impressora: boolean; erro?: undefined } | { erro: string }> {
  const r = await postJSON(`/api/crm/bookings/${id}/fatura`, { ...dados, impressora: impressoraEscolhida() }).catch(() => null)
  const j = await r?.json().catch(() => null)
  if (!r?.ok) return { erro: j?.error ?? '' }
  imprimirJa()
  return j.falhou ? { erro: `${j.numero}. ${j.falhou}` } : j // saiu a fatura, mas não o recibo
}
