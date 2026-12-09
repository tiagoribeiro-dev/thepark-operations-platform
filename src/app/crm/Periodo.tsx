'use client'
import { useState } from 'react'
import { somarDias } from '@/lib/crm/estatisticas'
import { hojeISO } from '@/app/bookings/textos'
import { useTextosDados } from './textosDados'

export const campo = 'px-2 py-1.5 text-sm border border-gray-300 rounded-md bg-white'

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

/** O período escolhido e os campos para o mudar */
export function usePeriodo(inicial: string) {
  const t = useTextosDados()
  const [periodo, setPeriodo] = useState(inicial)
  const [[de, ate], setDatas] = useState<[string, string]>(() => datas(inicial))
  const camposPeriodo = (
    <>
      <label className="text-xs text-gray-500">{t.periodo}
        <select value={periodo} onChange={e => { setPeriodo(e.target.value); if (e.target.value !== 'outro') setDatas(datas(e.target.value)) }} className={`${campo} block text-gray-900`}>
          {Object.entries(t.periodos).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </label>
      <label className="text-xs text-gray-500">{t.de}<input type="date" value={de} max={ate} onChange={e => { if (e.target.value && e.target.value <= ate) { setPeriodo('outro'); setDatas([e.target.value, ate]) } }} className={`${campo} block text-gray-900`} /></label>
      <label className="text-xs text-gray-500">{t.ate}<input type="date" value={ate} min={de} onChange={e => { if (e.target.value >= de) { setPeriodo('outro'); setDatas([de, e.target.value]) } }} className={`${campo} block text-gray-900`} /></label>
    </>
  )
  return { de, ate, camposPeriodo }
}
