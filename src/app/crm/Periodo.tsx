'use client'
import { useFiltroGuardado } from '@/lib/crm/filtrosGuardados'
import type { Lista } from '@/lib/crm/listasComFiltros'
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

/** O período escolhido (fica gravado na conta da pessoa) e os campos para o mudar. "Este mês" é sempre o mês de hoje, e não o de quando se escolheu. */
export function usePeriodo(lista: Lista, inicial: string) {
  const t = useTextosDados()
  const [{ periodo, ...escolhidas }, mudar, pronto] = useFiltroGuardado(lista, { periodo: inicial, de: '', ate: '' })
  const [de, ate] = periodo === 'outro' ? [escolhidas.de, escolhidas.ate] : datas(periodo)
  const camposPeriodo = (
    <>
      <label className="text-xs text-gray-500">{t.periodo}
        <select value={periodo} onChange={e => mudar({ periodo: e.target.value, de, ate })} className={`${campo} block text-gray-900`}>
          {Object.entries(t.periodos).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
      </label>
      <label className="text-xs text-gray-500">{t.de}<input type="date" value={de} max={ate} onChange={e => { if (e.target.value && e.target.value <= ate) mudar({ periodo: 'outro', de: e.target.value, ate }) }} className={`${campo} block text-gray-900`} /></label>
      <label className="text-xs text-gray-500">{t.ate}<input type="date" value={ate} min={de} onChange={e => { if (e.target.value >= de) mudar({ periodo: 'outro', de, ate: e.target.value }) }} className={`${campo} block text-gray-900`} /></label>
    </>
  )
  return { de, ate, camposPeriodo, pronto }
}
