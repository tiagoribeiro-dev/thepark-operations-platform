'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { normalizarRole } from '@/lib/permissoes'
import type { DadosLeads, DadosReservas } from '@/lib/crm/dadosDashboards'
import { useTextosDados } from '../textosDados'
import { useTextosEnquiry } from '../leads/textos'
import { useTextosBooking } from '@/app/bookings/textos'
import { campo, usePeriodo } from '../Periodo'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import PainelLeads from './PainelLeads'
import PainelReservas from './PainelReservas'
import PreReservas from '@/app/components/PreReservas'

const TIPOS = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other']

export default function Dashboards() {
  const t = useTextosDados()
  const tl = useTextosEnquiry()
  const tb = useTextosBooking()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [filtros, mudar, lidos] = useFiltroGuardado('dashboards', { aba: 'leads' as 'leads' | 'reservas' | 'pre', tipoCliente: '', origem: '', responsavel: '', tipo: '' })
  const { aba } = filtros
  const { de, ate, camposPeriodo, pronto: comPeriodo } = usePeriodo('dashboards_periodo', 'mes')
  const pronto = lidos && comPeriodo
  const [dados, setDados] = useState<{ que: string; d: any } | null>(null)
  const [erro, setErro] = useState(false)
  const [aCarregar, setACarregar] = useState(true)

  const pedido = new URLSearchParams({
    que: aba, de, ate, tipoCliente: filtros.tipoCliente,
    ...(aba === 'leads' ? { origem: filtros.origem, responsavel: filtros.responsavel } : { tipo: filtros.tipo }),
  }).toString()
  useEffect(() => {
    if (aba === 'pre' || !pronto) return
    let atual = true
    setACarregar(true)
    fetch(`/api/crm/dashboards?${pedido}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { if (atual) { setDados({ que: new URLSearchParams(pedido).get('que')!, d }); setErro(false) } })
      .catch(() => atual && setErro(true))
      .finally(() => atual && setACarregar(false))
    return () => { atual = false }
  }, [pedido, aba, pronto])

  const escolher = (nome: 'tipoCliente' | 'origem' | 'responsavel' | 'tipo', rotulo: string, opcoes: [string, string][]) => (
    <label className="text-xs text-gray-500">{rotulo}
      <select value={filtros[nome]} onChange={e => mudar({ [nome]: e.target.value })} className={`${campo} block text-gray-900`}>
        <option value="">{t.todos}</option>
        {opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </label>
  )
  const mostra = dados?.que === aba ? dados.d : null
  const periodo = [de, ate].filter(Boolean).join(' a ') // vai no nome dos ficheiros Excel

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.d_titulo}</h1>
            <div className="mt-2 inline-flex rounded-md border border-gray-300 overflow-hidden">
              {(['leads', 'reservas', 'pre'] as const).filter(a => admin || a !== 'reservas').map(a => (
                <button key={a} onClick={() => mudar({ aba: a })} aria-pressed={aba === a} className={`px-4 py-1.5 text-sm font-medium ${aba === a ? 'bg-park-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>{a === 'leads' ? t.tab_leads : a === 'pre' ? t.tab_pre : t.tab_reservas}</button>
              ))}
            </div>
        </div>
        {aba !== 'pre' && <>
        {camposPeriodo}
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
          {aba === 'leads' ? <PainelLeads d={mostra as DadosLeads} periodo={periodo} /> : <PainelReservas d={mostra as DadosReservas} periodo={periodo} />}
        </div>
      )}
      </>}
    </div>
  )
}
