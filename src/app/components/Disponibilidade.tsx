'use client'
import { useEffect, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { CAMPOS, SESSAO_MIN, arrumar, campoLivre, hhmm, minutos, verHora } from '@/lib/crm/campos'

type Ocupado = { hora: string; pessoas: number; nome: string; preReserva?: boolean }

const TXT = {
  pt: { campo: 'Campo', livre: 'Livre', comeca: 'Começa às', passou: 'O dia já acabou.', cabe: 'Cabe o grupo todo', partes: 'Só cabe por partes', ocupado: 'Ocupado', dia: 'Escolher outro dia', aCarregar: 'A carregar...', erro: 'Não foi possível ver a disponibilidade.', pre: 'pré-reserva', pessoas: '{n} pessoas' },
  en: { campo: 'Arena', livre: 'Free', comeca: 'Starts at', passou: 'The day is over.', cabe: 'Whole group fits', partes: 'Fits in turns', ocupado: 'Busy', dia: 'Pick another day', aCarregar: 'Loading...', erro: 'Could not load availability.', pre: 'hold', pessoas: '{n} people' },
}
const CADA_CAMPO = Array.from({ length: CAMPOS }, (_, i) => i)
const PX = 48 // altura de uma hora no quadro

// Horário de marcação: 10:00 às 20:00, de 15 em 15 minutos
export const HORAS = Array.from({ length: 41 }, (_, i) => hhmm(600 + i * 15))
const GRUPOS = Array.from(new Set(HORAS.map(h => h.slice(0, 2))))

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const somar = (data: string, dias: number) => {
  const d = new Date(`${data}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return iso(d)
}

/** Os 3 campos ao longo do dia, com o que está livre e quem lá está, e os dias à volta para saltar. Sem aoHora é só para ver. */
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
  // O quadro vai das 10h às 21h, ou mais se houver reservas fora disso; hoje só mostra o que falta do dia
  const blocos = arrumar(ocupados)
  const primeira = data === hojeStr ? agora.getHours() : Math.max(8, Math.min(10, ...blocos.map(b => Math.floor(b.ini / 60))))
  const ultima = Math.min(24, Math.max(21, ...blocos.map(b => Math.ceil(b.ate / 60))))
  const linhas = Array.from({ length: Math.max(0, ultima - Math.max(8, primeira)) }, (_, i) => Math.max(8, primeira) + i)
  const lugar = (ini: number, ate: number) => ({ top: ((ini - linhas[0] * 60) / 60) * PX, height: ((ate - ini) / 60) * PX - 4 })
  // O grupo na hora escolhida: em que campos fica
  const escolha = aoHora && hora && !passou(data, hora) ? verHora(ocupados, hora, pessoas) : null
  const escolhidos = escolha?.rondas ? CADA_CAMPO.filter(c => campoLivre(blocos, c, minutos(hora))).slice(0, escolha.precisa) : []
  const fimEscolha = escolha ? minutos(hora) + SESSAO_MIN * escolha.rondas : 0
  const minutosDaHora = hora ? HORAS.filter(h => h.startsWith(hora.slice(0, 2))) : []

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
      ) : linhas.length === 0 ? (
        <p className="text-sm text-gray-500 py-6 text-center">{t.passou}</p>
      ) : (
        <>
          <div className="grid grid-cols-[2rem_repeat(3,minmax(0,1fr))] gap-x-1.5">
            <span />
            {CADA_CAMPO.map(c => <span key={c} className="pb-1.5 text-center text-sm font-bold text-gray-900">{t.campo} {c + 1}</span>)}
            <div>{linhas.map(h => <p key={h} style={{ height: PX }} className="text-sm font-semibold text-gray-500">{h}h</p>)}</div>
            {CADA_CAMPO.map(c => (
              <div key={c} className="relative overflow-hidden">
                {linhas.map(h => {
                  const q = HORAS.find(x => Number(x.slice(0, 2)) === h && !passou(data, x) && campoLivre(blocos, c, minutos(x)))
                  if (!q) return <div key={h} style={{ height: PX - 4, marginBottom: 4 }} className="rounded-lg bg-gray-50" />
                  const emPonto = q.endsWith(':00')
                  const tapado = q.endsWith(':45') || (escolhidos.includes(c) && minutos(hora) < h * 60 + 60 && fimEscolha > h * 60)
                  const texto = tapado ? '' : emPonto ? t.livre : `${t.livre} ${q}`
                  const classe = `w-full flex justify-center rounded-lg border border-park-300 bg-park-50 text-park-800 font-semibold ${emPonto ? 'items-center text-sm' : 'items-end pb-1 text-xs'}`
                  const estilo = { height: PX - 4, marginBottom: 4 }
                  return aoHora
                    ? <button key={h} type="button" onClick={() => aoHora(q)} aria-label={`${t.campo} ${c + 1}, ${q}: ${t.livre}`} style={estilo} className={`${classe} hover:bg-park-100 hover:border-park-600`}>{texto}</button>
                    : <div key={h} style={estilo} className={classe}>{texto}</div>
                })}
                {escolhidos.includes(c) && (
                  <div style={lugar(minutos(hora), fimEscolha)} className="absolute inset-x-0 pointer-events-none rounded-lg bg-park-600 text-white text-xs font-bold flex items-center justify-center shadow">
                    {hora}–{hhmm(fimEscolha)}
                  </div>
                )}
                {blocos.filter(b => b.campo === c && b.ate > linhas[0] * 60).map((b, i) => {
                  const o = b.reserva
                  const quando = `${o.hora}–${hhmm(b.ate)}`
                  const cor = b.aMais ? 'left-1/2 right-0 bg-red-100 border border-red-300 text-red-900' : o.preReserva ? 'inset-x-0 bg-amber-100 border border-dashed border-amber-500 text-amber-900' : 'inset-x-0 bg-gray-300 text-gray-800'
                  return (
                    <div key={i} style={lugar(b.ini, b.ate)} title={[quando, o.nome, t.pessoas.replace('{n}', String(o.pessoas)), o.preReserva && t.pre].filter(Boolean).join(' · ')} className={`absolute overflow-hidden rounded-lg px-1.5 py-0.5 text-[11px] leading-tight ${cor}`}>
                      <p className="font-semibold truncate">{o.nome || t.ocupado}</p>
                      <p className="truncate">{quando}{o.preReserva ? ` · ${t.pre}` : ''}</p>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          {aoHora && minutosDaHora.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm text-gray-600 mr-1">{t.comeca}</span>
              {minutosDaHora.map(h => {
                const r = rondas(data, h)
                const cor = h === hora ? 'bg-park-600 border-park-600 text-white'
                  : r === 1 ? 'border-park-300 text-park-800 bg-white' : r > 1 ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-gray-100 bg-gray-100 text-gray-400 line-through'
                const dica = `${h} · ${r === 1 ? t.cabe : r > 1 ? t.partes : t.ocupado}`
                return <button key={h} type="button" onClick={() => aoHora(h)} title={dica} aria-label={dica} aria-pressed={h === hora} className={`px-3 py-1.5 rounded-lg border text-sm font-semibold hover:border-park-600 ${cor}`}>{h}</button>
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
