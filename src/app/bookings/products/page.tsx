'use client'
import { useCallback, useEffect, useState } from 'react'
import { PlusIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, paraCentimos } from '../textos'

type Produto = {
  _id?: string; nome: string; categoria: string; precoCentimos: number; taxaIva: number
  duracaoMinutos: number; porPessoa: boolean; ativo: boolean; codigo: string
}
const VAZIO: Produto = { nome: '', categoria: 'experience', precoCentimos: 0, taxaIva: 23, duracaoMinutos: 0, porPessoa: false, ativo: true, codigo: '' }

export default function Products() {
  const t = useTextosBooking()
  const [lista, setLista] = useState<Produto[]>([])
  const [atual, setAtual] = useState<Produto | null>(null)
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    const r = await fetch('/api/crm/produtos')
    if (r.ok) setLista(await r.json())
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const abrir = (p: Produto) => {
    setAtual(p)
    setPreco(p._id ? (p.precoCentimos / 100).toFixed(2).replace('.', ',') : '')
    setErro('')
  }

  const guardar = async () => {
    if (!atual) return
    const centimos = paraCentimos(preco)
    if (!atual.nome.trim() || !Number.isFinite(centimos) || centimos < 0) return setErro(t.erro)
    const r = await fetch(atual._id ? `/api/crm/produtos/${atual._id}` : '/api/crm/produtos', {
      method: atual._id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...atual, precoCentimos: centimos }),
    })
    if (!r.ok) return setErro(t.erro)
    setAtual(null)
    carregar()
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
  const mudar = <K extends keyof Produto>(k: K, v: Produto[K]) => setAtual(a => (a ? { ...a, [k]: v } : a))

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-900 mr-auto">{t.p_titulo}</h1>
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
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.p_categoria}</span>
              <select value={atual.categoria} onChange={e => mudar('categoria', e.target.value)} className={campo}>
                {Object.entries(t.categorias).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            </label>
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
          <div className="flex justify-end gap-2">
            <button onClick={() => setAtual(null)} className="px-4 py-1.5 text-sm border border-gray-300 rounded-lg bg-white">{t.cancelar}</button>
            <button onClick={guardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-lg hover:bg-park-700">{t.guardar}</button>
          </div>
        </div>
      )}

      {lista.length === 0 ? (
        <p className="p-6 text-sm text-gray-400 text-center">{t.p_vazio}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">{t.p_nome}</th>
                <th className="px-4 py-2">{t.p_categoria}</th>
                <th className="px-4 py-2 text-right">{t.p_preco}</th>
                <th className="px-4 py-2">{t.p_taxa}</th>
                <th className="px-4 py-2">{t.p_duracao}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lista.map(p => (
                <tr key={p._id} className="hover:bg-gray-50 cursor-pointer" onClick={() => abrir(p)}>
                  <td className="px-4 py-2 font-medium text-park-700">
                    {p.nome}
                    {!p.ativo && <span className="ml-2 text-xs text-amber-700">({t.p_inativo})</span>}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{t.categorias[p.categoria]}</td>
                  <td className="px-4 py-2 text-right text-gray-900">{euros(p.precoCentimos)}{p.porPessoa ? ' /pp' : ''}</td>
                  <td className="px-4 py-2 text-gray-700">{p.taxaIva}%</td>
                  <td className="px-4 py-2 text-gray-700">{p.duracaoMinutos || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
