'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { horasDoSite } from '@/lib/crm/campos'

const ERROS: Record<string, string> = {
  cheio: 'Essa hora já não tem lugar para o grupo. Escolhe outra.',
  prazo: 'Já faltam menos de 48 horas para a reserva. Fala connosco pelo telefone.',
  prazo_novo: 'Escolhe um dia e uma hora com pelo menos 48 horas de antecedência.',
  igual: 'Não mudaste nada.',
  mudou: 'A reserva mudou entretanto. Atualiza a página e tenta de novo.',
}

type Props = { token: string; id: string; tipo: string; data: string; hora: string; pessoas: number; minData: string; maxPessoas: number }

export default function FormAlterar(p: Props) {
  const router = useRouter()
  const [data, setData] = useState(p.data < p.minData ? p.minData : p.data)
  const [hora, setHora] = useState(p.hora)
  const [pessoas, setPessoas] = useState(p.pessoas)
  const [cheias, setCheias] = useState<string[] | null>(null)
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    setCheias(null)
    const q = new URLSearchParams({ t: p.token, b: p.id, data, pessoas: String(pessoas) })
    fetch(`/api/reserva/horas?${q}`).then(r => r.json()).then(r => setCheias(r.cheias ?? [])).catch(() => setCheias([]))
  }, [p.token, p.id, data, pessoas])

  // Aproximado (hora do browser); o servidor confirma em Lisboa
  const cedo = (h: string) => new Date(`${data}T${h}:00`).getTime() - Date.now() < 48 * 3600_000
  const horas = horasDoSite(p.tipo, pessoas)
  const aMesma = (h: string) => h === p.hora && data === p.data // a hora já marcada fica, mesmo fora dos limites de agora
  const livre = (h: string) => (horas.includes(h) || aMesma(h)) && !cheias?.includes(h) && !cedo(h)
  const mudou = data !== p.data || hora !== p.hora || pessoas !== p.pessoas

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setErro('')
    setAEnviar(true)
    const r = await fetch('/api/reserva/alterar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: p.token, b: p.id, data, hora, pessoas }) })
      .then(x => x.json()).catch(() => null)
    if (r?.ok) {
      router.replace('?alterada=1', { scroll: false })
      router.refresh()
      return
    }
    setErro(ERROS[r?.error] ?? 'Não foi possível mudar a reserva. Tenta de novo ou fala connosco.')
    setAEnviar(false)
  }

  const campo = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-3 text-base text-gray-900'
  return (
    <form onSubmit={guardar} className="space-y-3 text-left">
      <h2 className="font-semibold text-gray-900">Mudar a reserva</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-sm text-gray-600 mb-1">Dia</span>
          <input type="date" required min={p.minData} value={data} onChange={e => setData(e.target.value)} className={campo} />
        </label>
        <label className="block">
          <span className="block text-sm text-gray-600 mb-1">Pessoas</span>
          <input type="number" required min={p.pessoas} max={p.maxPessoas} step={1} value={pessoas} disabled={p.maxPessoas === p.pessoas}
            onChange={e => setPessoas(Math.min(p.maxPessoas, Math.max(p.pessoas, Math.floor(Number(e.target.value)) || p.pessoas)))} className={campo} />
        </label>
      </div>
      <label className="block">
        <span className="block text-sm text-gray-600 mb-1">Hora</span>
        <select required value={hora} onChange={e => setHora(e.target.value)} disabled={!cheias} className={campo}>
          {(horas.includes(hora) ? horas : [...horas, hora]).map(h => (
            <option key={h} value={h} disabled={!livre(h) && !aMesma(h)}>
              {h}{cheias?.includes(h) ? ' (sem lugar)' : ''}
            </option>
          ))}
        </select>
      </label>
      {pessoas > p.pessoas && <p className="text-sm text-gray-600">As {pessoas - p.pessoas} pessoas a mais pagam-se no dia, na receção.</p>}
      {erro && <p role="alert" className="text-sm font-medium text-red-700">{erro}</p>}
      <button type="submit" disabled={aEnviar || !mudou || !cheias || !livre(hora)}
        className="w-full py-4 text-lg font-bold rounded-2xl bg-park-700 text-white hover:bg-park-800 disabled:opacity-50 flex items-center justify-center gap-2">
        {aEnviar && <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
        {aEnviar ? 'A guardar...' : 'Guardar alterações'}
      </button>
    </form>
  )
}
