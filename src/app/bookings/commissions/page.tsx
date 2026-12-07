'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { BanknotesIcon, ReceiptPercentIcon, ShoppingBagIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, paraCentimos } from '../textos'
import Caixa from '../Caixa'

type Escalao = { de: string; percentagem: string }
type Pessoa = { id: string; name: string }

// Cada um vê a percentagem e o que já ganhou este mês (nunca o dos outros); o admin define as percentagens de todos.
export default function Comissoes() {
  const t = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [minha, setMinha] = useState<{ base: number; valor: number; percentagem: number } | null | undefined>() // null = não tem comissão
  const [equipa, setEquipa] = useState<Pessoa[]>([])
  const [valores, setValores] = useState<Record<string, { de: number; percentagem: number }[]> | null>(null)

  useEffect(() => { fetch('/api/crm/comissao').then(r => (r.ok ? r.json() : null)).then(setMinha).catch(() => {}) }, [])
  useEffect(() => {
    if (!admin) return
    fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa)
    fetch('/api/crm/comissao?todas=1').then(r => (r.ok ? r.json() : {})).then(setValores)
  }, [admin])

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">{t.k_comissoes}</h1>
      {minha !== undefined && (
        <div className="grid sm:grid-cols-3 gap-3 sm:gap-4">
          <Caixa nome={t.k_percentagem} valor={`${String(minha?.percentagem ?? 0).replace('.', ',')}%`} icone={ReceiptPercentIcon} />
          <Caixa nome={t.k_comissao} valor={euros(minha?.valor ?? 0)} icone={BanknotesIcon} />
          <Caixa nome={t.k_comissao_base} valor={euros(minha?.base ?? 0)} icone={ShoppingBagIcon} />
        </div>
      )}
      {admin && <>
      <p className="text-gray-500 pt-2">{t.k_comissoes_desc}</p>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-100">
        {!valores ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : equipa.map(p => <LinhaPessoa key={p.id} pessoa={p} inicial={valores[p.id] ?? []} />)}
      </div>
      </>}
    </div>
  )
}

function LinhaPessoa({ pessoa, inicial }: { pessoa: Pessoa; inicial: { de: number; percentagem: number }[] }) {
  const t = useTextosBooking()
  const [lista, setLista] = useState<Escalao[]>(() => inicial.map(e => ({ de: String(e.de / 100).replace('.', ','), percentagem: String(e.percentagem).replace('.', ',') })))
  const [estado, setEstado] = useState<'' | 'mudou' | 'ok' | 'erro'>('')
  const mudar = (l: Escalao[]) => { setLista(l); setEstado('mudou') }
  const guardar = async () => {
    const escaloes = lista.map(e => ({ de: paraCentimos(e.de || '0'), percentagem: Number(e.percentagem.replace(',', '.')) }))
    const r = await fetch('/api/crm/comissao', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pessoa.id, escaloes }) }).catch(() => null)
    setEstado(r?.ok ? 'ok' : 'erro')
  }
  const campo = 'w-24 px-2 py-1 text-sm text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  return (
    <div className="p-4 flex flex-wrap gap-x-6 gap-y-2 items-start">
      <p className="w-40 font-semibold text-gray-900 pt-1">{pessoa.name}</p>
      <div className="flex-1 min-w-[18rem] space-y-2 text-sm text-gray-600">
        {lista.map((e, i) => {
          const por = (n: Partial<Escalao>) => mudar(lista.map((x, j) => (j === i ? { ...x, ...n } : x)))
          const so = (v: string) => v.replace(/[^\d.,]/g, '')
          return (
            <div key={i} className="flex items-center gap-2">
              {t.k_a_partir}
              <input value={e.de} onChange={ev => por({ de: so(ev.target.value) })} inputMode="decimal" placeholder="0" aria-label={t.k_a_partir} className={campo} /> €
              <input value={e.percentagem} onChange={ev => por({ percentagem: so(ev.target.value) })} inputMode="decimal" aria-label="%" className={campo} /> %
              <button onClick={() => mudar(lista.filter((_, j) => j !== i))} className="text-xs text-gray-400 hover:text-red-600">{t.tirar}</button>
            </div>
          )
        })}
        <button onClick={() => mudar([...lista, { de: lista.length ? '' : '0', percentagem: '' }])} className="text-park-700 font-medium hover:underline">+ {t.k_mais_comissao}</button>
      </div>
      <div className="w-28 text-right">
        {estado === 'mudou' || estado === 'erro' ? <button onClick={guardar} className="px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700">{t.guardar}</button> : null}
        <p role="status" className={`text-xs mt-1 ${estado === 'erro' ? 'text-red-700' : 'text-park-700'}`}>{estado === 'ok' ? t.k_guardado : estado === 'erro' ? t.erro : ''}</p>
      </div>
    </div>
  )
}
