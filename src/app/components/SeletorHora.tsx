import type { ComponentProps } from 'react'
import { hhmm } from '@/lib/crm/campos'

export const HORAS = Array.from({ length: 49 }, (_, i) => hhmm(480 + i * 15)) // 08:00 às 20:00, a última hora a que uma reserva começa

/** Lista de horas de 15 em 15 minutos. A caixa de horas do browser sugere o minuto atual (ex. 15:19), mesmo com step. */
export default function SeletorHora({ value, onChange, ...resto }: { value: string; onChange: (hora: string) => void } & Omit<ComponentProps<'select'>, 'value' | 'onChange'>) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} {...resto}>
      <option value="">—</option>
      {value && !HORAS.includes(value) && <option>{value}</option>}
      {HORAS.map(h => <option key={h}>{h}</option>)}
    </select>
  )
}
