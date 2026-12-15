'use client'
import { useState, type FormEvent } from 'react'
import { descontoValido, estadoDesconto, precoUnitario, type Desconto, type Escalao } from '@/lib/crm/precos'
import { useTextosBooking, euros, dataPT, paraCentimos } from '../textos'

export type Produto = {
  _id?: string; nome: string; categoria: string; precoCentimos: number; taxaIva: number
  duracaoMinutos: number; porPessoa: boolean; ativo: boolean; comissao?: string; codigo: string; posId?: number
  stockMinimo?: number | null; escaloes?: Escalao[]; desconto?: Desconto | null
}

export type Campos = { valor: string; emPercentagem: boolean; de: string; ate: string }
const VAZIO: Campos = { valor: '', emPercentagem: true, de: '', ate: '' }
export const paraCampos = (d?: Desconto | null): Campos =>
  d ? { valor: (d.emPercentagem ? String(d.valor) : (d.valor / 100).toFixed(2)).replace('.', ','), emPercentagem: d.emPercentagem, de: d.de ?? '', ate: d.ate ?? '' } : VAZIO
export const paraDesconto = (c: Campos): Desconto | null =>
  c.valor.trim() ? { ...c, valor: c.emPercentagem ? Number(c.valor.replace(',', '.')) : paraCentimos(c.valor) } : null

const campo = 'px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'

export function CamposDesconto({ v, aoMudar }: { v: Campos; aoMudar: (c: Campos) => void }) {
  const t = useTextosBooking()
  return (
    <>
      <label>{t.desconto}<input value={v.valor} onChange={e => aoMudar({ ...v, valor: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" className={`${campo} block w-24`} /></label>
      <select value={v.emPercentagem ? '%' : '€'} onChange={e => aoMudar({ ...v, emPercentagem: e.target.value === '%' })} aria-label="% / €" className={campo}><option>%</option><option>€</option></select>
      <label>{t.k_desc_de}<input type="date" value={v.de} onChange={e => aoMudar({ ...v, de: e.target.value })} className={`${campo} block`} /></label>
      <label>{t.k_cod_ate}<input type="date" min={v.de} value={v.ate} onChange={e => aoMudar({ ...v, ate: e.target.value })} className={`${campo} block`} /></label>
    </>
  )
}

// Preço com o desconto, mesmo que as datas ainda não tenham chegado
export const comDesconto = (p: Produto, d: Desconto) => precoUnitario({ precoCentimos: p.precoCentimos, desconto: { ...d, de: '', ate: '' } }, 1)

export default function Descontos({ lista, aoGuardar }: { lista: Produto[]; aoGuardar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [id, setId] = useState('')
  const [v, setV] = useState(VAZIO)
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const escolher = (p?: Produto) => { setId(p?._id ?? ''); setV(paraCampos(p?.desconto)); setErro('') }
  const produto = lista.find(p => p._id === id)
  const novo = paraDesconto(v)
  const valido = !!produto && !!novo && descontoValido(novo, produto.precoCentimos)

  const gravar = async (p: Produto, desconto: Desconto | null) => {
    setAGuardar(true)
    const r = await fetch(`/api/crm/produtos/${p._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, desconto }) }).catch(() => null)
    if (r?.ok) {
      escolher()
      await aoGuardar()
    } else setErro(t.erro)
    setAGuardar(false)
  }
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    if (!produto || !novo || !valido) return setErro(t.k_desc_mau)
    gravar(produto, novo)
  }

  const categorias = Array.from(new Set([...Object.keys(t.categorias), ...lista.map(p => p.categoria)])).map(c => ({ nome: t.categorias[c] ?? c, produtos: lista.filter(p => p.ativo && p.categoria === c) })).filter(g => g.produtos.length)
  const comEles = lista.filter(p => p.desconto)

  return (
    <div>
      <form onSubmit={guardar} className="p-4 border-b border-gray-200 bg-gray-50 space-y-3">
        <p className="text-sm text-gray-600">{t.k_desc_explica}</p>
        <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
          <label className="flex-1 min-w-[14rem]">
            {t.produto}
            <select required value={id} onChange={e => escolher(lista.find(p => p._id === e.target.value))} className={`${campo} block w-full`}>
              <option value="">{t.escolher_produto}</option>
              {categorias.map(g => (
                <optgroup key={g.nome} label={g.nome}>
                  {g.produtos.map(p => <option key={p._id} value={p._id}>{p.nome} — {euros(p.precoCentimos)}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <CamposDesconto v={v} aoMudar={c => { setV(c); setErro('') }} />
          <button disabled={aGuardar || !id || !v.valor} className="px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-40">{t.guardar}</button>
        </div>
        {produto && novo && valido && <p className="text-sm text-gray-700"><s className="text-gray-400">{euros(produto.precoCentimos)}</s> <strong className="text-park-700">{euros(comDesconto(produto, novo))}</strong></p>}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </form>

      {comEles.length === 0 ? <p className="p-6 text-sm text-gray-400 text-center">{t.k_desc_vazio}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">{t.produto}</th>
                <th className="px-4 py-2 text-right">{t.k_desc_normal}</th>
                <th className="px-4 py-2 text-right">{t.desconto}</th>
                <th className="px-4 py-2 text-right">{t.k_desc_final}</th>
                <th className="px-4 py-2">{t.k_desc_quando}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {comEles.map(p => {
                const d = p.desconto!
                const estado = estadoDesconto(d)
                return (
                  <tr key={p._id} className={estado === 'ativo' && p.ativo ? 'text-gray-900' : 'text-gray-400'}>
                    <td className="px-4 py-2 font-medium">{p.nome}{!p.ativo && ` (${t.p_inativo})`}</td>
                    <td className="px-4 py-2 text-right">{euros(p.precoCentimos)}</td>
                    <td className="px-4 py-2 text-right">−{d.emPercentagem ? `${String(d.valor).replace('.', ',')}%` : euros(d.valor)}</td>
                    <td className="px-4 py-2 text-right font-semibold">{euros(comDesconto(p, d))}</td>
                    <td className="px-4 py-2">
                      {estado === 'acabou' ? `${t.k_desc_acabou} (${dataPT(d.ate)})` : [d.de && `${t.k_desc_de} ${dataPT(d.de)}`, d.ate ? `${t.k_cod_ate} ${dataPT(d.ate)}` : t.k_cod_sempre].filter(Boolean).join(' · ')}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <button type="button" onClick={() => escolher(p)} className="text-park-700 hover:underline">{t.editar}</button>
                      <button type="button" disabled={aGuardar} onClick={() => gravar(p, null)} className="ml-4 text-red-700 hover:underline">{t.tirar}</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
