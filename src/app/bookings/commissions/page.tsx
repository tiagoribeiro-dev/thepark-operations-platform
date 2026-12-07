'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { BanknotesIcon, ChevronDownIcon, ReceiptPercentIcon, ShoppingBagIcon, ShoppingCartIcon } from '@heroicons/react/24/outline'
import { useTextosBooking, euros, hojeISO, paraCentimos } from '../textos'
import { ICONE } from '../Diario'
import Caixa from '../Caixa'

type Escalao = { de: string; percentagem: string }
type Pessoa = { id: string; name: string }
type Venda = { tipo: string; id: string; numero: string; nome: string; pagoEm: string; produtos: string; base: number }
type Minha = { base: number; valor: number; percentagem: number; itens: Venda[] }

const TIPOS = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other', 'bar']

// Cada um vê a percentagem e o que já ganhou este mês (nunca o dos outros); o admin define as percentagens de todos.
export default function Comissoes() {
  const t = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [mes, setMes] = useState(() => hojeISO().slice(0, 7))
  const [minha, setMinha] = useState<Minha | null>(null)
  const [equipa, setEquipa] = useState<Pessoa[]>([])
  const [valores, setValores] = useState<Record<string, { de: number; percentagem: number }[]> | null>(null)

  useEffect(() => {
    let atual = true
    setMinha(null)
    fetch(`/api/crm/comissao?mes=${mes}`).then(r => (r.ok ? r.json() : null)).then(j => atual && setMinha(j)).catch(() => {})
    return () => { atual = false }
  }, [mes])
  useEffect(() => {
    if (!admin) return
    fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa)
    fetch('/api/crm/comissao?todas=1').then(r => (r.ok ? r.json() : {})).then(setValores)
  }, [admin])

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{t.k_comissoes}</h1>
        <input type="month" value={mes} max={hojeISO().slice(0, 7)} onChange={e => e.target.value && setMes(e.target.value)} aria-label={t.k_mes} className="px-3 py-1.5 border border-gray-200 rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-park-500" />
      </div>
      {!minha ? <p className="py-10 text-center text-gray-400">{t.a_carregar}</p> : <>
        <div className="grid sm:grid-cols-3 gap-3 sm:gap-4">
          <Caixa nome={t.k_percentagem} valor={`${String(minha.percentagem).replace('.', ',')}%`} icone={ReceiptPercentIcon} />
          <Caixa nome={t.k_comissao} valor={euros(minha.valor)} icone={BanknotesIcon} />
          <Caixa nome={t.k_comissao_base} valor={euros(minha.base)} icone={ShoppingBagIcon} />
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-100">
          {TIPOS.map(tipo => ({ tipo, vendas: minha.itens.filter(x => x.tipo === tipo) }))
            .filter(g => g.tipo !== 'other' || g.vendas.length > 0)
            .map(g => <Tipo key={`${mes}-${g.tipo}`} {...g} percentagem={minha.percentagem} />)}
        </div>
      </>}
      {admin && <details className="group bg-white rounded-2xl shadow-sm border border-gray-100">
      <summary className="flex items-center gap-2 p-4 font-semibold text-gray-900 cursor-pointer list-none">
        <ReceiptPercentIcon className="h-5 w-5 text-park-600" /><span className="mr-auto">{t.k_percentagens}</span>
        <ChevronDownIcon className="h-5 w-5 text-gray-400 group-open:rotate-180" />
      </summary>
      <p className="px-4 pb-3 text-sm text-gray-500">{t.k_comissoes_desc}</p>
      <div className="border-t border-gray-100 divide-y divide-gray-100">
        {!valores ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : equipa.map(p => <LinhaPessoa key={p.id} pessoa={p} inicial={valores[p.id] ?? []} />)}
      </div>
      </details>}
    </div>
  )
}

/** Um tipo de venda (ex. Team Buildings, Bar): carrega-se e abre a lista do que se vendeu. */
function Tipo({ tipo, vendas, percentagem }: { tipo: string; vendas: Venda[]; percentagem: number }) {
  const t = useTextosBooking()
  const ganho = (base: number) => euros(Math.round((base * percentagem) / 100))
  const base = vendas.reduce((s, x) => s + x.base, 0)
  const Icone = tipo === 'bar' ? ShoppingCartIcon : ICONE[tipo]
  const cabeca = (
    <>
      <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-park-600 bg-park-100"><Icone className="h-5 w-5" /></span>
      <span className="mr-auto min-w-0">
        <span className="block font-semibold text-gray-900">{t.k_grupos[tipo]}</span>
        <span className="block text-xs text-gray-500">{vendas.length === 1 ? t.k_venda_1 : t.k_vendas_n.replace('{n}', String(vendas.length))}</span>
      </span>
      <span className="text-right">
        <span className="block font-bold text-park-700">{ganho(base)}</span>
        <span className="block text-xs text-gray-500">{t.k_sem_iva.replace('{v}', euros(base))}</span>
      </span>
    </>
  )
  if (!vendas.length) return <div className="flex items-center gap-3 p-4 pr-12 opacity-50">{cabeca}</div>
  return (
    <details className="group">
      <summary className="flex items-center gap-3 p-4 cursor-pointer list-none hover:bg-park-50">
        {cabeca}
        <ChevronDownIcon className="h-5 w-5 shrink-0 text-gray-400 group-open:rotate-180" />
      </summary>
      <ul className="pb-3 px-4 sm:pl-[4.25rem] text-sm divide-y divide-gray-100">
        {vendas.map(v => (
          <li key={v.id}>
            <Link href={`/bookings/${v.id}`} className="flex gap-3 py-2 pr-8 hover:bg-park-50 rounded-lg">
              <span className="w-12 shrink-0 text-gray-500">{v.pagoEm.slice(8)}/{v.pagoEm.slice(5, 7)}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-gray-900">{v.nome} <span className="text-xs font-normal text-gray-400">{v.numero}</span></span>
                <span className="block text-gray-500">{v.produtos}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-semibold text-gray-900">{ganho(v.base)}</span>
                <span className="block text-xs text-gray-500">{t.k_sem_iva.replace('{v}', euros(v.base))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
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
