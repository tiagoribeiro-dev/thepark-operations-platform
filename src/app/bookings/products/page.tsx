'use client'
import { useCallback, useEffect, useState } from 'react'
import { categoriaDaLinha } from '@/lib/crm/comissoes'
import { PlusIcon, ArrowDownTrayIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { descontoValido, precoUnitario, type Escalao } from '@/lib/crm/precos'
import { useTextosBooking, euros, paraCentimos } from '../textos'
import Categorias, { NomeCategoria } from './Categorias'
import { dinheiro, percentagem, type Tabela } from '@/lib/excel'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import BotaoExcel from '@/app/components/BotaoExcel'
import Descontos, { CamposDesconto, comDesconto, paraCampos, paraDesconto, type Produto } from './Descontos'

const VAZIO: Produto = { nome: '', categoria: 'experience', precoCentimos: 0, taxaIva: 23, duracaoMinutos: 0, porPessoa: false, ativo: true, codigo: '' }

// As colunas de comissão, pela ordem da equipa; cada produto conta só num destes (lib/crm/comissoes)
const COMISSOES = ['experiencias', 'teambuilding', 'bar', 'festas', 'play_again']

const SEM_STOCK = ['experience', 'party', 'teambuilding', 'school', 'room', 'gift_card', 'other'] // o bar tem stock; experiências, festas e salas não

export default function Products() {
  const t = useTextosBooking()
  const [lista, setLista] = useState<Produto[]>([])
  const [atual, setAtual] = useState<Produto | null>(null)
  const [preco, setPreco] = useState('')
  const [desconto, setDesconto] = useState(paraCampos())
  const [aba, setAba] = useState<'produtos' | 'descontos' | 'categorias'>('produtos')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [busca, setBusca] = useState('')
  const [{ categoria: gravada }, mudarFiltro] = useFiltroGuardado('produtos', { categoria: '' })
  const [nossas, setNossas] = useState<string[]>([]) // categorias criadas pela equipa
  const [novaCategoria, setNovaCategoria] = useState(false)
  const [soPouco, setSoPouco] = useState(false)
  useEffect(() => setSoPouco(new URLSearchParams(window.location.search).get('stock') === 'pouco'), [])
  const [stock, setStock] = useState<Record<string, number>>({})
  const [categoriasPos, setCategoriasPos] = useState<{ id: number; nome: string }[]>([])
  const [noPos, setNoPos] = useState(true)
  const [categoriaPos, setCategoriaPos] = useState('')
  const [temStock, setTemStock] = useState(false)
  const [stockInicial, setStockInicial] = useState('')
  const [aGuardar, setAGuardar] = useState(false)
  const [aMudar, setAMudar] = useState('') // produto cuja comissão está a gravar

  const carregar = useCallback(async () => {
    const r = await fetch('/api/crm/produtos')
    if (r.ok) setLista(await r.json())
    fetch('/api/crm/categorias').then(x => (x.ok ? x.json() : [])).then(setNossas).catch(() => {})
    fetch('/api/crm/produtos/stock').then(x => (x.ok ? x.json() : {})).then(setStock).catch(() => {})
  }, [])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { fetch('/api/crm/produtos/categorias-pos').then(r => (r.ok ? r.json() : [])).then(setCategoriasPos).catch(() => {}) }, [])

  const simples = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const pouco = (p: Produto) => p.ativo && p.posId !== undefined && stock[p.posId] < (p.stockMinimo || -Infinity)
  // O stock baixo mostra os de todas as categorias; uma categoria gravada que já não tem produtos não esconde os outros
  const categoria = !soPouco && lista.some(p => p.categoria === gravada) ? gravada : ''
  const aMostrar = lista.filter(p => (!soPouco || pouco(p)) && (!categoria || p.categoria === categoria) && simples(p.nome).includes(simples(busca.trim())))
  const criarNoPos = !!atual && !atual._id && noPos && categoriasPos.length > 0

  const abrir = (p: Produto) => {
    setAtual(p)
    setAba('produtos')
    setDesconto(paraCampos(p.desconto))
    setPreco(p._id ? (p.precoCentimos / 100).toFixed(2).replace('.', ',') : '')
    setErro('')
    setAviso('')
    setNoPos(true)
    setCategoriaPos('')
    setNovaCategoria(false)
    setTemStock(!SEM_STOCK.includes(p.categoria))
    setStockInicial('')
  }

  const guardar = async () => {
    if (!atual || aGuardar) return
    const centimos = paraCentimos(preco)
    if (!atual.nome.trim() || !Number.isFinite(centimos) || centimos < 0) return setErro(t.erro)
    const oDesconto = paraDesconto(desconto)
    if (oDesconto && !descontoValido(oDesconto, centimos)) return setErro(t.k_desc_mau)
    if (criarNoPos && !categoriaPos) return setErro(t.p_escolha_cat)
    setErro('')
    setAGuardar(true)
    const r = await fetch(atual._id ? `/api/crm/produtos/${atual._id}` : '/api/crm/produtos', {
      method: atual._id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...atual, precoCentimos: centimos, desconto: oDesconto,
        ...(criarNoPos ? { pos: { categoriaId: Number(categoriaPos), controlarStock: temStock, stock: temStock ? Number(stockInicial) || 0 : 0 } } : {}),
      }),
    }).catch(() => null)
    const j = await r?.json().catch(() => null)
    setAGuardar(false)
    if (!r?.ok) return setErro(j?.error && j.error !== 'Erro' && j.error !== 'obrigatorio' ? j.error : t.erro)
    if (!atual._id) setAviso((criarNoPos ? t.p_criado_pos : t.p_criado).replace('{n}', atual.nome.trim()) + (j?.stockOk === false ? ` ${t.p_stock_falhou}` : ''))
    setAtual(null)
    carregar()
  }

  // O mínimo muda-se logo na lista, sem abrir o produto
  const guardarMinimo = async (p: Produto, campo: HTMLInputElement) => {
    const stockMinimo = Number(campo.value) || null
    if (stockMinimo === (p.stockMinimo || null)) return
    setErro('')
    const r = await fetch(`/api/crm/produtos/${p._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, stockMinimo }) }).catch(() => null)
    if (r?.ok) return setLista(l => l.map(x => (x._id === p._id ? { ...x, stockMinimo } : x)))
    campo.value = String(p.stockMinimo || '')
    setErro(`${p.nome}: ${t.erro}`)
  }

  // A comissão muda-se logo na lista: carregar na marcada tira-a (o produto deixa de dar comissão)
  const mudarComissao = async (p: Produto, c: string) => {
    const comissao = categoriaDaLinha(p) === c ? 'nenhuma' : c
    setErro('')
    setAMudar(p._id!)
    const r = await fetch(`/api/crm/produtos/${p._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, comissao }) }).catch(() => null)
    setAMudar('')
    if (r?.ok) return setLista(l => l.map(x => (x._id === p._id ? { ...x, comissao } : x)))
    setErro(`${p.nome}: ${t.erro}`)
  }

  // Bebidas, snacks e comida do POS, com os preços de lá
  const importarPos = async () => {
    setErro('')
    const r = await fetch('/api/crm/produtos/importar-pos', { method: 'POST' })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return setErro(typeof j.error === 'string' ? j.error : t.erro)
    setAviso(t.p_importados_pos.replace('{n}', String(j.criados)).replace('{m}', String(j.atualizados)))
    carregar()
  }

  // Cria os produtos que se vendem no site (thepark.pt), com os mesmos nomes e preços
  const importarSite = async () => {
    setErro('')
    const r = await fetch('/api/crm/produtos/importar-site', { method: 'POST' })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return setErro(typeof j.error === 'string' ? j.error : t.erro)
    setAviso(t.p_importados.replace('{n}', String(j.criados)).replace('{m}', String(j.jaExistiam)))
    carregar()
  }

  const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  const mudarCategoria = (c: string) => { mudar('categoria', c); setTemStock(!SEM_STOCK.includes(c)) }
  const mudar = <K extends keyof Produto>(k: K, v: Produto[K]) => setAtual(a => (a ? { ...a, [k]: v } : a))

  const nomeCategoria = (c: string) => t.categorias[c] ?? c
  // O Excel leva o separador que está aberto
  const paraExcel = (): Tabela =>
    aba === 'descontos'
      ? [[t.produto, t.k_desc_normal, t.desconto, t.k_desc_final, t.k_desc_de, t.k_cod_ate, t.p_ativo], ...lista.filter(p => p.desconto).map(p => {
          const d = p.desconto!
          return [p.nome, dinheiro(p.precoCentimos), d.emPercentagem ? percentagem(d.valor) : dinheiro(d.valor), dinheiro(comDesconto(p, d)), d.de, d.ate, p.ativo ? t.sim : t.nao]
        })]
      : aba === 'categorias'
        ? [[t.p_categoria, t.p_titulo], ...[...nossas, ...Object.keys(t.categorias)].map(c => [nomeCategoria(c), lista.filter(p => p.categoria === c).length])]
        : [[t.p_nome, t.p_categoria, t.p_preco, t.p_porPessoa, t.p_taxa, t.p_stock, t.k_minimo, t.p_duracao, t.p_codigo, t.k_comissoes, t.p_ativo], ...aMostrar.map(p => [
            p.nome, nomeCategoria(p.categoria), dinheiro(precoUnitario(p, 1)), p.porPessoa ? t.sim : t.nao, percentagem(p.taxaIva), p.posId ? stock[p.posId] : null, p.stockMinimo, p.duracaoMinutos || null, p.codigo, t.k_cat_curto[categoriaDaLinha(p)], p.ativo ? t.sim : t.nao,
          ])]

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900 mr-auto">{t.p_titulo}</h1>
        <BotaoExcel nome={aba === 'descontos' ? t.k_desc_aba.replace(' ({n})', '') : aba === 'categorias' ? t.cat_aba : t.p_titulo} tabela={paraExcel} className="px-3 py-1.5 text-sm border border-gray-200 rounded-full text-gray-700 hover:bg-gray-50" />
        <button onClick={importarPos} className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-200 rounded-full text-gray-700 hover:bg-gray-50">
          <ArrowDownTrayIcon className="h-4 w-4" />
          {t.p_importar_pos}
        </button>
        <button onClick={importarSite} className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-200 rounded-full text-gray-700 hover:bg-gray-50">
          <ArrowDownTrayIcon className="h-4 w-4" />
          {t.p_importar_site}
        </button>
        <button onClick={() => abrir({ ...VAZIO })} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-lg hover:bg-park-700">
          <PlusIcon className="h-4 w-4" />
          {t.p_novo}
        </button>
      </div>

      <div className="px-4 flex gap-6 border-b border-gray-200">
        {(['produtos', 'descontos', 'categorias'] as const).map(a => (
          <button key={a} onClick={() => { setAba(a); setAtual(null); setErro(''); setAviso('') }} aria-pressed={aba === a} className={`-mb-px py-2.5 font-semibold border-b-2 ${aba === a ? 'border-park-600 text-park-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {a === 'produtos' ? t.p_titulo : a === 'categorias' ? t.cat_aba : t.k_desc_aba.replace('{n}', String(lista.filter(p => p.desconto).length))}
          </button>
        ))}
      </div>

      {aviso && <p className="px-4 py-2 text-sm text-emerald-800 bg-emerald-50 border-b border-emerald-100">{aviso}</p>}
      {!atual && erro && <p className="px-4 py-2 text-sm text-red-700 bg-red-50 border-b border-red-100">{erro}</p>}

      {atual && (
        <div className="p-4 border-b border-gray-200 bg-gray-50 space-y-3">
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block sm:col-span-2">
              <span className="block text-xs text-gray-600 mb-1">{t.p_nome}</span>
              <input value={atual.nome} onChange={e => mudar('nome', e.target.value)} maxLength={150} className={campo} />
            </label>
            <div>
              <label className="block">
                <span className="block text-xs text-gray-600 mb-1">{t.p_categoria}</span>
                <select value={atual.categoria} onChange={e => mudarCategoria(e.target.value)} className={campo}>
                  {[...Object.keys(t.categorias), ...nossas].map(c => <option key={c} value={c}>{t.categorias[c] ?? c}</option>)}
                </select>
              </label>
              {novaCategoria ? (
                <div className="mt-2">
                  <NomeCategoria aoCancelar={() => setNovaCategoria(false)} aoGuardar={nome => { setNossas(l => [...l, nome]); mudarCategoria(nome); setNovaCategoria(false) }} />
                </div>
              ) : (
                <button type="button" onClick={() => setNovaCategoria(true)} className="mt-1 text-sm text-park-700 font-medium hover:underline">+ {t.cat_criar}</button>
              )}
            </div>
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.p_preco}</span>
              <input value={preco} onChange={e => setPreco(e.target.value)} inputMode="decimal" placeholder="0,00" className={campo} />
            </label>
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.p_taxa}</span>
              <select value={atual.taxaIva} onChange={e => mudar('taxaIva', Number(e.target.value))} className={campo}>
                {[23, 13, 6, 0].map(x => <option key={x} value={x}>{x}%</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.p_duracao}</span>
              <input type="number" min={0} max={1440} value={atual.duracaoMinutos || ''} onChange={e => mudar('duracaoMinutos', Number(e.target.value) || 0)} className={campo} />
            </label>
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.p_codigo}</span>
              <input value={atual.codigo} onChange={e => mudar('codigo', e.target.value)} maxLength={50} className={campo} />
            </label>
            {(atual.posId || temStock) && (
              <label className="block">
                <span className="block text-xs text-gray-600 mb-1">{t.k_minimo}</span>
                <input type="number" min={0} max={100000} value={atual.stockMinimo || ''} onChange={e => mudar('stockMinimo', Number(e.target.value) || null)} className={campo} />
                <span className="block text-xs text-gray-500 mt-1">{t.k_minimo_desc}</span>
              </label>
            )}
          </div>
          <div className="text-sm text-gray-700 space-y-1">
            <p className="text-xs text-gray-600">{t.k_escaloes}</p>
            {(atual.escaloes ?? []).map((x, i) => {
              const por = (n: Partial<Escalao>) => mudar('escaloes', atual.escaloes!.map((y, j) => (j === i ? { ...y, ...n } : y)))
              return (
                <div key={i} className="flex items-center gap-2">
                  <span>{t.k_a_partir}</span>
                  <input type="number" min={2} value={x.de || ''} onChange={e => por({ de: Number(e.target.value) })} aria-label={t.k_a_partir} className={`${campo} !w-20`} />
                  <span>:</span>
                  <input type="number" min={0} step="0.01" value={x.precoCentimos / 100 || ''} onChange={e => por({ precoCentimos: Math.round(Number(e.target.value) * 100) })} aria-label={t.p_preco} className={`${campo} !w-24`} />
                  <span>{t.k_cada}</span>
                  <button type="button" onClick={() => mudar('escaloes', atual.escaloes!.filter((_, j) => j !== i))} className="text-xs text-gray-400 hover:text-red-600">{t.tirar}</button>
                </div>
              )
            })}
            <button type="button" onClick={() => mudar('escaloes', [...(atual.escaloes ?? []), { de: 0, precoCentimos: 0 }])} className="text-park-700 font-medium hover:underline">+ {t.k_mais_escalao}</button>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-gray-600">{t.k_desc_so}</p>
            <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600"><CamposDesconto v={desconto} aoMudar={setDesconto} /></div>
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-gray-700">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={atual.porPessoa} onChange={e => mudar('porPessoa', e.target.checked)} className="h-4 w-4 accent-park-600" />
              {t.p_porPessoa}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={atual.ativo} onChange={e => mudar('ativo', e.target.checked)} className="h-4 w-4 accent-park-600" />
              {t.p_ativo}
            </label>
          </div>
          {atual.posId && <p className="text-xs text-gray-500">{t.p_ligado}</p>}
          {!atual._id && categoriasPos.length > 0 && (
            <div className="rounded-xl border border-park-200 bg-white p-3 space-y-3 text-sm text-gray-700">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={noPos} onChange={e => setNoPos(e.target.checked)} className="h-4 w-4 accent-park-600" />
                {t.p_no_cloudware}
              </label>
              {noPos && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <label className="block">
                    <span className="block text-xs text-gray-600 mb-1">{t.p_cat_cloudware}</span>
                    <select value={categoriaPos} onChange={e => setCategoriaPos(e.target.value)} className={campo}>
                      <option value="">{t.fat_escolher}</option>
                      {categoriasPos.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 py-1.5">
                    <input type="checkbox" checked={temStock} onChange={e => setTemStock(e.target.checked)} className="h-4 w-4 accent-park-600" />
                    {t.p_tem_stock}
                  </label>
                  {temStock && (
                    <label className="block">
                      <span className="block text-xs text-gray-600 mb-1">{t.p_stock_inicial}</span>
                      <input type="number" min={0} max={100000} value={stockInicial} onChange={e => setStockInicial(e.target.value)} placeholder="0" className={campo} />
                    </label>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={() => setAtual(null)} className="px-4 py-1.5 text-sm border border-gray-300 rounded-lg bg-white">{t.cancelar}</button>
            <button onClick={guardar} disabled={aGuardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-40">{aGuardar ? t.p_a_guardar : t.guardar}</button>
          </div>
        </div>
      )}

      {aba === 'descontos' ? <Descontos lista={lista} aoGuardar={carregar} /> : aba === 'categorias' ? (
        <Categorias lista={lista} nossas={nossas} aoMudar={carregar} aoAbrir={c => { mudarFiltro({ categoria: c }); setSoPouco(false); setBusca(''); setAba('produtos') }} />
      ) : lista.length === 0 ? (
        <p className="p-6 text-sm text-gray-400 text-center">{t.p_vazio}</p>
      ) : (
        <>
        <div className="p-4 space-y-3 border-b border-gray-200">
          <label className="relative block">
            <MagnifyingGlassIcon className="h-5 w-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder={t.w_procurar} className={`${campo} pl-10`} />
          </label>
          <div className="flex flex-wrap gap-2">
            {['', ...[...Object.keys(t.categorias), ...nossas].filter(c => lista.some(p => p.categoria === c))].map(c => (
              <button key={c || 'todas'} onClick={() => { mudarFiltro({ categoria: c }); setSoPouco(false) }} aria-pressed={categoria === c} className={`px-3 py-1 text-sm rounded-full border ${categoria === c ? 'bg-park-600 border-park-600 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                {c ? t.categorias[c] ?? c : t.p_todas} ({c ? lista.filter(p => p.categoria === c).length : lista.length})
              </button>
            ))}
          </div>
          {(soPouco || lista.some(pouco)) && (
            <button onClick={() => setSoPouco(!soPouco)} aria-pressed={soPouco} className={`px-3 py-1 text-sm rounded-full border ${soPouco ? 'bg-amber-600 border-amber-600 text-white' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
              {t.k_stock_baixo.replace('{n}', String(lista.filter(pouco).length))}
            </button>
          )}
          {aMostrar.length === 0 && <p className="text-sm text-gray-500">{t.w_nada.replace('{q}', busca)}</p>}
        </div>
        <p className="px-4 pt-2 text-xs text-gray-600">{t.p_comissao_explica}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <td colSpan={7} />
                <th colSpan={COMISSOES.length} scope="colgroup" className="px-2 pt-3 pb-1 text-center text-sm normal-case bg-park-50 text-park-800 border-b border-park-200">{t.k_comissoes}</th>
              </tr>
              <tr>
                <th className="px-4 py-2">{t.p_nome}</th>
                <th className="px-4 py-2">{t.p_categoria}</th>
                <th className="px-4 py-2 text-right">{t.p_preco}</th>
                <th className="px-4 py-2">{t.p_taxa}</th>
                <th className="px-4 py-2 text-right">{t.p_stock}</th>
                <th className="px-4 py-2 text-right" title={t.k_minimo_desc}>{t.k_minimo}</th>
                <th className="px-4 py-2">{t.p_duracao}</th>
                {COMISSOES.map(c => <th key={c} className="px-2 py-2 text-center normal-case bg-park-50 text-park-800">{t.k_cat_curto[c]}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {aMostrar.map(p => (
                <tr key={p._id} className="hover:bg-gray-50 cursor-pointer" onClick={() => abrir(p)}>
                  <td className="px-4 py-2 font-medium text-park-700">
                    {p.nome}
                    {!p.ativo && <span className="ml-2 text-xs text-amber-700">({t.p_inativo})</span>}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{t.categorias[p.categoria] ?? p.categoria}</td>
                  <td className="px-4 py-2 text-right text-gray-900 whitespace-nowrap">{precoUnitario(p, 1) < p.precoCentimos && <s className="mr-1.5 text-gray-400">{euros(p.precoCentimos)}</s>}{euros(precoUnitario(p, 1))}{p.porPessoa ? ' /pp' : ''}</td>
                  <td className="px-4 py-2 text-gray-700">{p.taxaIva}%</td>
                  <td className={`px-4 py-2 text-right ${p.posId && stock[p.posId] <= 0 ? 'text-red-600 font-medium' : pouco(p) ? 'text-amber-700 font-medium' : 'text-gray-700'}`}>{p.posId ? stock[p.posId] ?? '' : ''}</td>
                  <td className="px-4 py-1 text-right" onClick={e => e.stopPropagation()}>
                    {p.posId && stock[p.posId] !== undefined && (
                      <input
                        key={p.stockMinimo ?? ''}
                        type="number" min={0} max={100000} defaultValue={p.stockMinimo || ''} placeholder="—"
                        aria-label={t.k_minimo_de.replace('{n}', p.nome)}
                        onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
                        onBlur={e => guardarMinimo(p, e.target)}
                        className="w-20 px-2 py-1 text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500"
                      />
                    )}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{p.duracaoMinutos || ''}</td>
                  {COMISSOES.map(c => (
                    <td key={c} className="px-2 py-2 text-center bg-park-50/40" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={categoriaDaLinha(p) === c} disabled={aMudar === p._id} onChange={() => mudarComissao(p, c)}
                        aria-label={`${p.nome}: ${t.k_cat_curto[c]}`} className="h-4 w-4 accent-park-600 disabled:opacity-50 cursor-pointer disabled:cursor-default" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  )
}
