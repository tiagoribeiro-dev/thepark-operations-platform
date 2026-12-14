'use client'
import { useEffect, useState } from 'react'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { useTextosBooking, hojeISO } from '../textos'

type Fecho = { _id: string; de: string; ate: string; horaDe: string; horaAte: string; campos: number[]; motivo: string; criadoPor?: { nome?: string } }

const campo = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500 disabled:bg-gray-100 disabled:text-gray-400'

// Slots: fechar horas nos campos de jogo. Nessas horas ninguém marca, nem no Office nem no site (lib/crm/disponibilidade). Só gestores.
export default function Slots() {
  const t = useTextosBooking()
  const local = useLanguage().language === 'en' ? 'en-GB' : 'pt-PT'
  const hoje = hojeISO()
  const [lista, setLista] = useState<Fecho[] | null>(null)
  const [de, setDe] = useState(hoje)
  const [ate, setAte] = useState(hoje)
  const [diaTodo, setDiaTodo] = useState(false)
  const [horaDe, setHoraDe] = useState('10:00')
  const [horaAte, setHoraAte] = useState('23:00')
  const [campos, setCampos] = useState([1, 2, 3])
  const [motivo, setMotivo] = useState('')
  const [aFechar, setAFechar] = useState(false)
  const [aAbrir, setAAbrir] = useState('')
  const [erro, setErro] = useState('')

  const carregar = () => fetch('/api/crm/slots').then(r => (r.ok ? r.json() : Promise.reject())).then(setLista).catch(() => setErro(t.erro))
  useEffect(() => { carregar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const fechar = async (e: React.FormEvent) => {
    e.preventDefault()
    const [hDe, hAte] = diaTodo ? ['00:00', '24:00'] : [horaDe, horaAte]
    if (!de || !ate || ate < de || !campos.length || !(hDe < hAte)) return setErro(t.s_mau)
    setErro('')
    setAFechar(true)
    const r = await fetch('/api/crm/slots', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ de, ate, horaDe: hDe, horaAte: hAte, campos, motivo: motivo.trim() }),
    }).catch(() => null)
    setAFechar(false)
    if (!r?.ok) return setErro(r?.status === 400 ? t.s_mau : t.erro)
    setMotivo('')
    carregar()
  }

  const abrir = async (f: Fecho) => {
    setErro('')
    setAAbrir(f._id)
    const r = await fetch(`/api/crm/slots?id=${f._id}`, { method: 'DELETE' }).catch(() => null)
    setAAbrir('')
    if (!r?.ok) return setErro(t.erro)
    setLista(l => l!.filter(x => x._id !== f._id))
  }

  const dia = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(local, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const quaisCampos = (c: number[]) => (!c.length || c.length === 3 ? t.s_todos : c.map(n => t.s_campo.replace('{n}', String(n))).join(', '))

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t.s_titulo}</h1>
        <p className="text-gray-600">{t.s_explica}</p>
      </div>

      <form onSubmit={fechar} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4">
        <h2 className="font-semibold text-gray-900">{t.s_novo}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <label className="block"><span className="block text-xs text-gray-600 mb-1">{t.s_dia}</span>
            <input type="date" required min={hoje} value={de} onChange={e => { setDe(e.target.value); if (ate < e.target.value) setAte(e.target.value) }} className={campo} />
          </label>
          <label className="block"><span className="block text-xs text-gray-600 mb-1">{t.s_ate_dia}</span>
            <input type="date" required min={de} value={ate} onChange={e => setAte(e.target.value)} className={campo} />
          </label>
          <label className="block"><span className="block text-xs text-gray-600 mb-1">{t.s_das}</span>
            <input type="time" step={900} required={!diaTodo} disabled={diaTodo} value={horaDe} onChange={e => setHoraDe(e.target.value)} className={campo} />
          </label>
          <label className="block"><span className="block text-xs text-gray-600 mb-1">{t.s_as}</span>
            <input type="time" step={900} required={!diaTodo} disabled={diaTodo} value={horaAte} onChange={e => setHoraAte(e.target.value)} className={campo} />
          </label>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-700">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={diaTodo} onChange={e => setDiaTodo(e.target.checked)} className="h-4 w-4 accent-park-600" />
            {t.s_dia_todo}
          </label>
          <fieldset className="flex flex-wrap items-center gap-4">
            <legend className="sr-only">{t.s_campos}</legend>
            <span className="text-gray-600" aria-hidden>{t.s_campos}:</span>
            {[1, 2, 3].map(n => (
              <label key={n} className="flex items-center gap-2">
                <input type="checkbox" checked={campos.includes(n)} onChange={e => setCampos(c => (e.target.checked ? [...c, n].sort() : c.filter(x => x !== n)))} className="h-4 w-4 accent-park-600" />
                {t.s_campo.replace('{n}', String(n))}
              </label>
            ))}
          </fieldset>
        </div>
        <label className="block"><span className="block text-xs text-gray-600 mb-1">{t.s_motivo}</span>
          <input value={motivo} maxLength={120} placeholder={t.s_motivo_ex} onChange={e => setMotivo(e.target.value)} className={campo} />
        </label>
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        <button type="submit" disabled={aFechar} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-60">
          {aFechar ? <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden /> : <LockClosedIcon className="h-4 w-4" />}
          {aFechar ? t.s_a_fechar : t.s_fechar}
        </button>
      </form>

      <section className="bg-white rounded-2xl shadow-sm border border-gray-100">
        <h2 className="p-4 font-semibold text-gray-900 border-b border-gray-100">{t.s_fechadas}</h2>
        {!lista ? <p className="p-6 text-center text-gray-400">{t.a_carregar}</p> : lista.length === 0 ? <p className="p-6 text-center text-gray-500">{t.s_nada}</p> : (
          <ul className="divide-y divide-gray-100">
            {lista.map(f => (
              <li key={f._id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="mr-auto min-w-0">
                  <span className="block font-semibold text-gray-900 first-letter:uppercase">
                    {dia(f.de)}{f.ate !== f.de && ` – ${dia(f.ate)}`} · {f.horaDe === '00:00' && f.horaAte === '24:00' ? t.s_dia_todo : `${f.horaDe}–${f.horaAte}`}
                  </span>
                  <span className="block text-sm text-gray-600">
                    {quaisCampos(f.campos)}{f.motivo && ` · ${f.motivo}`}{f.criadoPor?.nome && ` · ${t.s_por.replace('{n}', f.criadoPor.nome)}`}
                  </span>
                </span>
                <button onClick={() => abrir(f)} disabled={!!aAbrir} className="px-4 py-2 text-sm font-semibold text-park-700 border border-park-300 rounded-lg hover:bg-park-50 disabled:opacity-60">
                  {aAbrir === f._id ? t.s_a_abrir : t.s_abrir}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
