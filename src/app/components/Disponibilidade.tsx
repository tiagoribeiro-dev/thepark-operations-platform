'use client'
import { useEffect, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { CAMPOS, camposOcupados, hhmm, verHora } from '@/lib/crm/campos'

type Ocupado = { hora: string; pessoas: number; nome: string; preReserva?: boolean }

const TXT = {
  pt: { livres: '{n} campos livres', livre1: '1 campo livre', cheio: 'Cheio', passou: 'Já passou', cabe: 'Cabe o grupo todo', partes: 'Só cabe por partes', ocupado: 'Ocupado', dia: 'Escolher outro dia', aCarregar: 'A carregar...', erro: 'Não foi possível ver a disponibilidade.', pre: 'pré-reserva', ocupam: 'Já marcado neste dia', pessoas: '{n} pessoas' },
  en: { livres: '{n} arenas free', livre1: '1 arena free', cheio: 'Full', passou: 'Past', cabe: 'Whole group fits', partes: 'Fits in turns', ocupado: 'Busy', dia: 'Pick another day', aCarregar: 'Loading...', erro: 'Could not load availability.', pre: 'hold', ocupam: 'Already booked that day', pessoas: '{n} people' },
}

// Horário de marcação: 10:00 às 20:00, de 15 em 15 minutos
export const HORAS = Array.from({ length: 41 }, (_, i) => hhmm(600 + i * 15))
const GRUPOS = Array.from(new Set(HORAS.map(h => h.slice(0, 2))))

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const somar = (data: string, dias: number) => {
  const d = new Date(`${data}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return iso(d)
}

/** Horas e campos livres de um dia, com os dias à volta para saltar. Sem aoHora é só para ver. */
export default function Disponibilidade({ data, aoData, hora = '', aoHora, pessoas = 1, lead = '', comDias = true }: {
  data: string; aoData?: (d: string) => void; hora?: string; aoHora?: (h: string) => void; pessoas?: number; lead?: string; comDias?: boolean
}) {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const [dias, setDias] = useState<Record<string, Ocupado[]> | null>(null)
  const [erro, setErro] = useState(false)
  const de = comDias ? somar(data, -3) : data
  const ate = comDias ? somar(data, 3) : data

  useEffect(() => {
    let atual = true
    fetch(`/api/crm/disponibilidade?${new URLSearchParams({ de, ate, lead })}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => { if (atual) { setDias(j.dias); setErro(false) } })
      .catch(() => atual && setErro(true))
    return () => { atual = false }
  }, [de, ate, lead])

  const agora = new Date()
  const hojeStr = iso(agora)
  const passou = (d: string, h: string) => d < hojeStr || (d === hojeStr && h < hhmm(agora.getHours() * 60 + agora.getMinutes()))
  const ocupados = dias?.[data] ?? []
  // Cada quarto de hora: 1 = cabe de uma vez, >1 = cabe por partes, 0 = não cabe
  const rondas = (d: string, h: string) => (passou(d, h) ? 0 : verHora(dias?.[d] ?? [], h, pessoas).rondas)

  return (
    <div className="space-y-3">
      {comDias && aoData && (
        <div className="flex items-stretch gap-1">
          <button type="button" onClick={() => aoData(somar(data, -7))} aria-label="-7" className="px-1 rounded-lg text-gray-500 hover:bg-gray-100"><ChevronLeftIcon className="h-5 w-5" /></button>
          <div className="grid grid-cols-7 gap-1 flex-1">
            {Array.from({ length: 7 }, (_, i) => somar(de, i)).map(d => {
              const dt = new Date(`${d}T12:00:00`)
              const bons = dias ? GRUPOS.filter(g => HORAS.some(h => h.startsWith(g) && rondas(d, h) === 1)).length : GRUPOS.length
              const barra = bons === 0 ? 'bg-gray-300' : bons < GRUPOS.length / 2 ? 'bg-amber-400' : 'bg-park-500'
              return (
                <button key={d} type="button" onClick={() => aoData(d)} aria-pressed={d === data} className={`rounded-lg py-1 text-center ${d === data ? 'bg-park-600 text-white' : 'bg-gray-50 text-gray-700 hover:bg-park-50'}`}>
                  <span className="block text-[10px] uppercase opacity-70">{dt.toLocaleDateString(local, { weekday: 'short' }).slice(0, 3)}</span>
                  <span className="block text-sm font-bold leading-tight">{dt.getDate()}/{dt.getMonth() + 1}</span>
                  <span className={`block h-1 mx-2 mt-1 rounded-full ${barra}`} />
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => aoData(somar(data, 7))} aria-label="+7" className="px-1 rounded-lg text-gray-500 hover:bg-gray-100"><ChevronRightIcon className="h-5 w-5" /></button>
        </div>
      )}
      {comDias && aoData && (
        <label className="flex items-center gap-2 text-xs text-gray-500">
          {t.dia}
          <input type="date" value={data} onChange={e => e.target.value && aoData(e.target.value)} className="px-2 py-1 text-sm border border-gray-200 rounded-lg" />
        </label>
      )}

      {erro ? (
        <p role="alert" className="text-sm text-red-700">{t.erro}</p>
      ) : !dias ? (
        <p className="text-sm text-gray-400 py-6 text-center">{t.aCarregar}</p>
      ) : (
        <>
          <div className="space-y-1">
            {GRUPOS.map(g => {
              const horas = HORAS.filter(h => h.startsWith(g))
              const livres = Math.max(...horas.map(h => (passou(data, h) ? 0 : CAMPOS - camposOcupados(ocupados, h))))
              return (
                <div key={g} className="flex items-center gap-2">
                  <span className={`w-8 shrink-0 text-sm font-bold ${hora.startsWith(g) ? 'text-park-700' : 'text-gray-700'}`}>{g}h</span>
                  <div className="grid grid-cols-4 gap-1 flex-1">
                    {horas.map(h => {
                      const r = rondas(data, h)
                      const cor = h === hora ? 'bg-park-600 border-park-600 text-white'
                        : r === 1 ? 'border-park-200 text-park-800 bg-white' : r > 1 ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-gray-100 bg-gray-100 text-gray-400 line-through'
                      const dica = `${h} · ${r === 1 ? t.cabe : r > 1 ? t.partes : t.ocupado}`
                      return aoHora ? (
                        <button key={h} type="button" onClick={() => aoHora(h)} title={dica} aria-label={dica} aria-pressed={h === hora} className={`py-1 rounded-md border text-sm font-semibold hover:border-park-500 ${cor}`}>{h.slice(3)}</button>
                      ) : (
                        <span key={h} title={dica} className={`py-1 rounded-md border text-sm font-semibold text-center ${cor}`}>{h.slice(3)}</span>
                      )
                    })}
                  </div>
                  <span className={`w-24 shrink-0 text-right text-xs ${livres === 0 ? 'text-gray-400' : livres === CAMPOS ? 'text-park-700' : 'text-amber-700'}`}>
                    {horas.every(h => passou(data, h)) ? t.passou : livres === 0 ? t.cheio : livres === 1 ? t.livre1 : t.livres.replace('{n}', String(livres))}
                  </span>
                </div>
              )
            })}
          </div>
          {ocupados.length > 0 && (
            <details className="text-xs text-gray-600">
              <summary className="cursor-pointer text-gray-500">{t.ocupam} ({ocupados.length})</summary>
              <ul className="mt-1 space-y-0.5">
                {[...ocupados].sort((a, b) => a.hora.localeCompare(b.hora)).map((o, i) => (
                  <li key={i}><b>{o.hora}</b> {o.nome} · {t.pessoas.replace('{n}', String(o.pessoas))}{o.preReserva ? ` · ${t.pre}` : ''}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  )
}
