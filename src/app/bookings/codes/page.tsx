'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { useTextosBooking, euros, dataPT, hojeISO, paraCentimos } from '../textos'
import { postJSON } from '../Loja'

type Codigo = { _id: string; codigo: string; emPercentagem: boolean; valor: number; categorias: string[]; ate: string; ativo: boolean; nota?: string; criadoPor?: { nome?: string } }
const VAZIO = { codigo: '', valor: '', emPercentagem: true, categorias: [] as string[], ate: '', nota: '' }

// Códigos promocionais das reservas e vendas. Todos veem; só o admin cria e desliga.
export default function Codigos() {
  const t = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [lista, setLista] = useState<Codigo[] | null>(null)
  const [n, setN] = useState(VAZIO)
  const [erro, setErro] = useState('')
  const [nossas, setNossas] = useState<string[]>([])
  useEffect(() => { fetch('/api/crm/categorias').then(r => (r.ok ? r.json() : [])).then(setNossas).catch(() => {}) }, [])

  const carregar = useCallback(() => fetch('/api/crm/codigos').then(r => (r.ok ? r.json() : [])).then(setLista), [])
  useEffect(() => { carregar() }, [carregar])

  const criar = async (e: FormEvent) => {
    e.preventDefault()
    const valor = n.emPercentagem ? Number(n.valor.replace(',', '.')) : paraCentimos(n.valor)
    const r = await postJSON('/api/crm/codigos', { ...n, valor }).catch(() => null)
    if (!r?.ok) return setErro(r?.status === 409 ? t.k_cod_existe : r?.status === 400 ? t.k_cod_mau : t.erro)
    setErro('')
    setN(VAZIO)
    carregar()
  }
  const ligar = async (c: Codigo) => {
    await fetch('/api/crm/codigos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c._id, ativo: !c.ativo }) })
    carregar()
  }

  const campo = 'px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">{t.k_cod_titulo}</h1>
      {admin && (
        <form onSubmit={criar} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-3">
          <p className="font-semibold text-gray-800">{t.k_cod_novo}</p>
          <div className="flex flex-wrap gap-3 items-end text-xs text-gray-600">
            <label>{t.p_codigo}<input required value={n.codigo} onChange={e => setN({ ...n, codigo: e.target.value.toUpperCase().replace(/\s/g, '') })} maxLength={30} placeholder="PARK10" className={`${campo} block w-40`} /></label>
            <label>{t.k_cod_valor}<input required value={n.valor} onChange={e => setN({ ...n, valor: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" className={`${campo} block w-24`} /></label>
            <select value={n.emPercentagem ? '%' : '€'} onChange={e => setN({ ...n, emPercentagem: e.target.value === '%' })} aria-label="% / €" className={campo}><option>%</option><option>€</option></select>
            <label>{t.k_cod_ate}<input type="date" min={hojeISO()} value={n.ate} onChange={e => setN({ ...n, ate: e.target.value })} className={`${campo} block`} /></label>
            <label className="flex-1 min-w-[10rem]">{t.nota}<input value={n.nota} onChange={e => setN({ ...n, nota: e.target.value })} maxLength={200} className={`${campo} block w-full`} /></label>
            <button className="px-5 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700">{t.juntar}</button>
          </div>
          <fieldset>
            <legend className="text-xs text-gray-600 mb-1">{t.k_cod_onde}</legend>
            <div className="flex flex-wrap gap-2">
              {[...Object.keys(t.categorias), ...nossas].map(k => {
                const tem = n.categorias.includes(k)
                return <button key={k} type="button" aria-pressed={tem} onClick={() => setN({ ...n, categorias: tem ? n.categorias.filter(x => x !== k) : [...n.categorias, k] })} className={`px-3 py-1 text-sm rounded-full border ${tem ? 'bg-park-600 border-park-600 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>{t.categorias[k] ?? k}</button>
              })}
            </div>
          </fieldset>
          {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        </form>
      )}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
        {lista === null ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : lista.length === 0 ? <p className="p-6 text-center text-gray-400">{t.k_cod_vazio}</p> : (
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {lista.map(c => {
                const acabou = !!c.ate && c.ate < hojeISO()
                return (
                  <tr key={c._id} className={c.ativo && !acabou ? '' : 'text-gray-400'}>
                    <td className="px-4 py-3 font-bold">{c.codigo}</td>
                    <td className="px-4 py-3">−{c.emPercentagem ? `${c.valor}%` : euros(c.valor)}</td>
                    <td className="px-4 py-3">{c.categorias.length ? c.categorias.map(x => t.categorias[x] ?? x).join(', ') : t.k_cod_tudo}</td>
                    <td className="px-4 py-3">{c.ate ? `${t.k_cod_ate} ${dataPT(c.ate)}` : t.k_cod_sempre}</td>
                    <td className="px-4 py-3">{[c.nota, c.criadoPor?.nome].filter(Boolean).join(' · ')}</td>
                    <td className="px-4 py-3 text-right">{admin && <button onClick={() => ligar(c)} className="text-park-700 hover:underline">{c.ativo ? t.k_cod_desligar : t.k_cod_ligar}</button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
