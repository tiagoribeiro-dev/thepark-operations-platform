'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import { somarDias } from '@/lib/crm/estatisticas'
import type { DadosLeads, DadosReservas } from '@/lib/crm/dadosDashboards'
import { useTextosDados } from '../textosDados'
import { useTextosEnquiry } from '../leads/textos'
import { useTextosBooking, hojeISO } from '@/app/bookings/textos'
import PainelLeads from './PainelLeads'
import PainelReservas from './PainelReservas'
import PreReservas from '@/app/components/PreReservas'

/** Primeiro e último dia do mês que está a n meses do de hoje */
function mes(hoje: string, n: number): [string, string] {
  const [a, m] = hoje.split('-').map(Number)
  const dia = (d: Date) => d.toISOString().slice(0, 10)
  return [dia(new Date(Date.UTC(a, m - 1 + n, 1))), dia(new Date(Date.UTC(a, m + n, 0)))]
}
function datas(periodo: string): [string, string] {
  const hoje = hojeISO()
  const ano = Number(hoje.slice(0, 4))
  if (periodo === 'passado') return mes(hoje, -1)
  if (periodo === 'd30') return [somarDias(hoje, -29), hoje]
  if (periodo === 'd90') return [somarDias(hoje, -89), hoje]
  if (periodo === 'ano') return [`${ano}-01-01`, `${ano}-12-31`]
  if (periodo === 'anoPassado') return [`${ano - 1}-01-01`, `${ano - 1}-12-31`]
  return mes(hoje, 0)
}

const TIPOS = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other']

export default function Dashboards() {
  const t = useTextosDados()
  const tl = useTextosEnquiry()
  const tb = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [aba, setAba] = useState<'leads' | 'reservas' | 'pre'>('leads')
  const [periodo, setPeriodo] = useState('mes')
  const [[de, ate], setDatas] = useState<[string, string]>(() => datas('mes'))
  const [filtros, setFiltros] = useState({ tipoCliente: '', origem: '', responsavel: '', tipo: '' })
  const [dados, setDados] = useState<{ que: string; d: any } | null>(null)
  const [erro, setErro] = useState(false)
  const [aCarregar, setACarregar] = useState(true)

  const pedido = new URLSearchParams({
    que: aba, de, ate, tipoCliente: filtros.tipoCliente,
    ...(aba === 'leads' ? { origem: filtros.origem, responsavel: filtros.responsavel } : { tipo: filtros.tipo }),
  }).toString()
  useEffect(() => {
    if (aba === 'pre') return
    let atual = true
    setACarregar(true)
    fetch(`/api/crm/dashboards?${pedido}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { if (atual) { setDados({ que: new URLSearchParams(pedido).get('que')!, d }); setErro(false) } })
      .catch(() => atual && setErro(true))
      .finally(() => atual && setACarregar(false))
    return () => { atual = false }
  }, [pedido, aba])

  const campo = 'px-2 py-1.5 text-sm border border-gray-300 rounded-md bg-white'
  const escolher = (nome: keyof typeof filtros, rotulo: string, opcoes: [string, string][]) => (
    <label className="text-xs text-gray-500">{rotulo}
      <select value={filtros[nome]} onChange={e => setFiltros({ ...filtros, [nome]: e.target.value })} className={`${campo} block text-gray-900`}>
        <option value="">{t.todos}</option>
        {opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </label>
  )
  const mostra = dados?.que === aba ? dados.d : null

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.d_titulo}</h1>
            <div className="mt-2 inline-flex rounded-md border border-gray-300 overflow-hidden">
              {(['leads', 'reservas', 'pre'] as const).filter(a => admin || a !== 'reservas').map(a => (
                <button key={a} onClick={() => setAba(a)} aria-pressed={aba === a} className={`px-4 py-1.5 text-sm font-medium ${aba === a ? 'bg-park-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>{a === 'leads' ? t.tab_leads : a === 'pre' ? t.tab_pre : t.tab_reservas}</button>
              ))}
            </div>
        </div>
        {aba !== 'pre' && <>
        <label className="text-xs text-gray-500">{t.periodo}
          <select value={periodo} onChange={e => { setPeriodo(e.target.value); if (e.target.value !== 'outro') setDatas(datas(e.target.value)) }} className={`${campo} block text-gray-900`}>
            {Object.entries(t.periodos).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
        <label className="text-xs text-gray-500">{t.de}<input type="date" value={de} max={ate} onChange={e => { if (e.target.value && e.target.value <= ate) { setPeriodo('outro'); setDatas([e.target.value, ate]) } }} className={`${campo} block text-gray-900`} /></label>
        <label className="text-xs text-gray-500">{t.ate}<input type="date" value={ate} min={de} onChange={e => { if (e.target.value >= de) { setPeriodo('outro'); setDatas([de, e.target.value]) } }} className={`${campo} block text-gray-900`} /></label>
        {escolher('tipoCliente', t.f_cliente, [['B2C', tl.particular], ['B2B', tl.empresarial]])}
        {aba === 'leads' ? (
          <>
            {escolher('origem', t.f_origem, Object.entries(tl.origens))}
            {escolher('responsavel', t.f_responsavel, ((mostra as DadosLeads | null)?.equipa ?? []).map(n => [n, n]))}
          </>
        ) : escolher('tipo', t.f_tipo, TIPOS.map(x => [x, tb.tipos[x]]))}
        </>}
      </div>

      {aba === 'pre' ? <PreReservas /> : <>
      {erro && <p role="alert" className="rounded-md bg-red-50 text-red-800 px-4 py-2 text-sm">{t.erro}</p>}
      {!mostra ? !erro && <p className="py-16 text-center text-gray-400">{t.a_carregar}</p> : (
        <div className={aCarregar ? 'opacity-60' : ''} aria-busy={aCarregar}>
          {aba === 'leads' ? <PainelLeads d={mostra as DadosLeads} /> : <PainelReservas d={mostra as DadosReservas} />}
        </div>
      )}
      </>}
    </div>
  )
}
