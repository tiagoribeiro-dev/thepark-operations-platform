'use client'
import { useEffect, useRef, useState, type PointerEvent as Ponteiro } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { HORAS } from './SeletorHora'
import { CAMPOS, SESSAO_MIN, arrumar, campoLivre, camposDoGrupo, hhmm, minutos, verHora } from '@/lib/crm/campos'

type Ocupado = { hora: string; pessoas: number; nome: string; preReserva?: boolean; provisoria?: boolean; fechado?: boolean; minutos?: number; campos?: number[] }

const TXT = {
  pt: { campo: 'Campo', campos: 'Campos', livre: 'Livre', das: 'Das', as: 'às', arrastar: 'Arraste para mudar a hora', esticar: 'Arraste para mudar a hora de fim', passou: 'O dia já acabou.', ocupado: 'Ocupado', dia: 'Escolher outro dia', aCarregar: 'A carregar...', erro: 'Não foi possível ver a disponibilidade.', pre: 'pré-reserva', prov: 'provisória', pessoas: '{n} pessoas' },
  en: { campo: 'Arena', campos: 'Arenas', livre: 'Free', das: 'From', as: 'to', arrastar: 'Drag to change the time', esticar: 'Drag to change the end time', passou: 'The day is over.', ocupado: 'Busy', dia: 'Pick another day', aCarregar: 'Loading...', erro: 'Could not load availability.', pre: 'hold', prov: 'provisional', pessoas: '{n} people' },
}
const caixaHora = 'px-2 py-1.5 border border-gray-300 rounded-lg font-semibold text-gray-900'
const CADA_CAMPO = Array.from({ length: CAMPOS }, (_, i) => i)
const PX = 48 // altura de uma hora no quadro
const FECHO = 23 * 60 + 45 // uma reserva pode acabar até às 23:45

// Marca-se das 8:00 às 20:00, mas a barra de cada dia só conta o horário normal (senão um dia cheio parecia ter vagas)
const NORMAIS = HORAS.filter(h => h >= '10:00')
const GRUPOS = Array.from(new Set(NORMAIS.map(h => h.slice(0, 2))))

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const somar = (data: string, dias: number) => {
  const d = new Date(`${data}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return iso(d)
}

/** Os 3 campos ao longo do dia, com o que está livre e quem lá está, e os dias à volta para saltar. Sem aoHora é só para ver.
 *  Carrega-se numa hora e arrasta-se, para baixo (mais tempo) e para o lado (mais campos).
 *  duracao (minutos) é 0 enquanto ninguém a muda: 45 min por ronda. campos são os escolhidos, de 1 a 3. */
export default function Disponibilidade({ data, aoData, hora = '', duracao = 0, campos = [], aoHora, pessoas = 1, lead = '', comDias = true }: {
  data: string; aoData?: (d: string) => void; hora?: string; duracao?: number; campos?: number[]; aoHora?: (h: string, duracao: number, campos: number[]) => void; pessoas?: number; lead?: string; comDias?: boolean
}) {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const [dias, setDias] = useState<Record<string, Ocupado[]> | null>(null)
  const [erro, setErro] = useState(false)
  const colunas = useRef<(HTMLDivElement | null)[]>([])
  const arrastou = useRef(false)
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
  // O quadro vai das 10h às 21h (das 8h, a marcar), ou mais se houver reservas fora disso; hoje só mostra o que falta do dia
  // (e a hora antes, se ainda lá está alguém que entrou nessa altura)
  const blocos = arrumar(ocupados)
  const horaCerta = agora.getHours() * 60
  const primeira = data === hojeStr ? agora.getHours() - Number(blocos.some(b => b.ini < horaCerta && b.ate > horaCerta)) : aoHora ? 8 : Math.max(8, Math.min(10, ...blocos.map(b => Math.floor(b.ini / 60))))
  const marcada = !!aoHora && !!hora && !passou(data, hora)
  const escolhidos = marcada ? campos.map(c => c - 1) : []
  const grupo = camposDoGrupo(pessoas)
  const inicio = hora ? minutos(hora) : 0
  const dura = (nCampos: number) => duracao || SESSAO_MIN * Math.ceil(grupo.precisa / nCampos)
  const fim = inicio + dura(escolhidos.length || grupo.campos)
  const ultima = Math.min(24, Math.max(21, aoHora ? primeira + 3 : 0, ...blocos.map(b => Math.ceil(b.ate / 60)), marcada ? Math.ceil(fim / 60) : 0))
  const linhas = Array.from({ length: Math.max(0, ultima - Math.max(8, primeira)) }, (_, i) => Math.max(8, primeira) + i)
  const lugar = (ini: number, ate: number) => {
    const desde = Math.max(ini, linhas[0] * 60) // as que começaram antes do quadro encostam ao topo
    return { top: ((desde - linhas[0] * 60) / 60) * PX, height: ((ate - desde) / 60) * PX - 4 }
  }
  // Os campos livres para o grupo, a começar no que está mais perto
  const camposPara = (ini: number, durante: number, perto: number) =>
    CADA_CAMPO.filter(c => campoLivre(blocos, c, ini, durante)).sort((a, b) => Math.abs(a - perto) - Math.abs(b - perto)).slice(0, grupo.campos)
  const livres = (cs: number[], ini: number, durante: number) => cs.length > 0 && cs.every(c => campoLivre(blocos, c, ini, durante))
  const marcar = (ini: number, dura: number, cs: number[]) => aoHora!(hhmm(ini), dura, cs.map(c => c + 1).sort())
  // Mudou o dia, a hora ou o tamanho do grupo: se os campos escolhidos já não servem, escolhe outros
  const grupoAntes = useRef(grupo.campos)
  useEffect(() => {
    if (!dias || !marcada) return
    const mudou = grupoAntes.current !== grupo.campos
    grupoAntes.current = grupo.campos
    if (livres(escolhidos, inicio, duracao || SESSAO_MIN) && (!mudou || escolhidos.length === grupo.campos)) return
    const novos = camposPara(inicio, duracao || SESSAO_MIN, escolhidos[0] ?? 0)
    if (novos.length || escolhidos.length) marcar(inicio, duracao, novos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dias, data, hora, grupo.campos, campos.length])
  // O mais tarde que pode acabar sem passar por cima de outra reserva
  const ateLivre = (cs: number[], ini: number) => Math.min(FECHO, ...blocos.filter(b => cs.includes(b.campo) && b.ini >= ini + SESSAO_MIN).map(b => b.ini))

  // Segue o rato (ou o dedo) até se largar: dá o minuto do dia e o campo por baixo dele, e quantos minutos já andou
  const seguir = (e: Ponteiro, aoMexer: (p: { minuto: number; campo: number; andou: number }) => void) => {
    if (e.button !== 0) return
    e.stopPropagation()
    arrastou.current = false
    const { clientX, clientY } = e
    const mexer = (ev: PointerEvent) => {
      if (!arrastou.current && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 6) return
      arrastou.current = true
      const caixas = colunas.current.map(c => c!.getBoundingClientRect())
      const i = caixas.findIndex(r => ev.clientX <= r.right)
      aoMexer({ minuto: linhas[0] * 60 + ((ev.clientY - caixas[0].top) / PX) * 60, campo: i < 0 ? CAMPOS - 1 : i, andou: ((ev.clientY - clientY) / PX) * 60 })
    }
    const largar = () => {
      window.removeEventListener('pointermove', mexer)
      window.removeEventListener('pointerup', largar)
      window.removeEventListener('pointercancel', largar)
      setTimeout(() => { arrastou.current = false }) // só depois do click que o browser manda a seguir
    }
    window.addEventListener('pointermove', mexer)
    window.addEventListener('pointerup', largar)
    window.addEventListener('pointercancel', largar)
  }
  const quarto = (m: number) => Math.round(m / 15) * 15
  const esticar = (cs: number[], ini: number, ate: number) => marcar(ini, Math.max(SESSAO_MIN, Math.min(quarto(ate), ateLivre(cs, ini)) - ini), cs)
  // A partir de uma hora livre: puxa-se para baixo até à hora a que acaba e para o lado para apanhar mais campos
  const puxar = (e: Ponteiro, c: number, ini: number) => {
    if (e.pointerType === 'touch') return // no telemóvel arrastar o quadro faz scroll
    seguir(e, p => esticar(
      p.campo === c ? camposPara(ini, SESSAO_MIN, c) : CADA_CAMPO.filter(x => x >= Math.min(c, p.campo) && x <= Math.max(c, p.campo) && campoLivre(blocos, x, ini)),
      ini, p.minuto,
    ))
  }
  const mover = (e: Ponteiro, c: number) => seguir(e, p => {
    const ini = Math.max(minutos(HORAS[0]), Math.min(FECHO - (fim - inicio), minutos(HORAS[HORAS.length - 1]), inicio + quarto(p.andou)))
    const aoLado = escolhidos.map(x => x + p.campo - c)
    const novos = aoLado.every(x => CADA_CAMPO.includes(x)) ? aoLado : escolhidos
    if (!passou(data, hhmm(ini)) && livres(novos, ini, fim - inicio)) marcar(ini, duracao, novos)
  })

  return (
    <div className="space-y-3">
      {comDias && aoData && (
        <div className="flex items-stretch gap-1">
          <button type="button" onClick={() => aoData(somar(data, -7))} aria-label="-7" className="px-1 rounded-lg text-gray-500 hover:bg-gray-100"><ChevronLeftIcon className="h-5 w-5" /></button>
          <div className="grid grid-cols-7 gap-1 flex-1">
            {Array.from({ length: 7 }, (_, i) => somar(de, i)).map(d => {
              const dt = new Date(`${d}T12:00:00`)
              const bons = dias ? GRUPOS.filter(g => NORMAIS.some(h => h.startsWith(g) && rondas(d, h) === 1)).length : GRUPOS.length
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
              <div key={c} ref={el => { colunas.current[c] = el }} className="relative overflow-hidden">
                {linhas.map(h => {
                  const q = HORAS.find(x => Number(x.slice(0, 2)) === h && !passou(data, x) && campoLivre(blocos, c, minutos(x)))
                  if (!q) return <div key={h} style={{ height: PX - 4, marginBottom: 4 }} className="rounded-lg bg-gray-50" />
                  const classe = 'block w-full rounded-lg border border-park-300 bg-park-50'
                  const estilo = { height: PX - 4, marginBottom: 4 }
                  return aoHora
                    ? <button key={h} type="button" onPointerDown={e => puxar(e, c, minutos(q))} onClick={() => { if (!arrastou.current) marcar(minutos(q), 0, camposPara(minutos(q), SESSAO_MIN, c)) }}
                        aria-label={`${t.campo} ${c + 1}, ${q}: ${t.livre}`} style={estilo} className={`${classe} select-none hover:bg-park-100 hover:border-park-600`} />
                    : <div key={h} style={estilo} className={classe} />
                })}
                {escolhidos.includes(c) && (
                  <div onPointerDown={e => mover(e, c)} title={t.arrastar} style={lugar(inicio, fim)} className="absolute inset-x-0 rounded-lg bg-park-600 text-white text-xs font-bold flex items-center justify-center shadow select-none touch-none cursor-grab active:cursor-grabbing">
                    {hora}–{hhmm(fim)}
                    <span onPointerDown={e => seguir(e, p => esticar(escolhidos, inicio, fim + p.andou))} title={t.esticar} className="absolute inset-x-0 bottom-0 h-3 flex items-end justify-center pb-1 cursor-ns-resize touch-none">
                      <span className="h-1 w-8 rounded-full bg-white/70" />
                    </span>
                  </div>
                )}
                {blocos.filter(b => b.campo === c && b.ate > linhas[0] * 60).map((b, i) => {
                  const o = b.reserva
                  const quando = `${o.hora}–${hhmm(b.ate)}`
                  const sitio = lugar(b.ini, b.ate)
                  const cor = b.aMais ? 'left-1/2 right-0 bg-red-100 border border-red-300 text-red-900' : o.fechado ? 'inset-x-0 bg-gray-700 text-white' : o.preReserva ? 'inset-x-0 bg-amber-100 border border-dashed border-amber-500 text-amber-900' : o.provisoria ? 'inset-x-0 bg-amber-200 border border-amber-400 text-amber-950' : 'inset-x-0 bg-gray-300 text-gray-800'
                  return (
                    <div key={i} style={sitio} title={[quando, o.nome, t.pessoas.replace('{n}', String(o.pessoas)), o.preReserva && t.pre, o.provisoria && t.prov].filter(Boolean).join(' · ')} className={`absolute overflow-hidden rounded-lg px-1.5 py-0.5 text-[11px] leading-tight ${cor}`}>
                      {/* só o que cabe inteiro */}
                      {sitio.height >= 18 && <p className="font-semibold truncate">{o.nome || t.ocupado}</p>}
                      {sitio.height >= 30 && <p className="truncate">{quando}{o.preReserva ? ` · ${t.pre}` : o.provisoria ? ` · ${t.prov}` : ''}</p>}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          {aoHora && hora && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <label className="flex items-center gap-2">{t.das}
                <select value={hora} onChange={e => aoHora(e.target.value, duracao, campos)} className={caixaHora}>
                  {HORAS.includes(hora) ? null : <option>{hora}</option>}
                  {HORAS.filter(h => h === hora || !passou(data, h)).map(h => <option key={h} value={h}>{h}{rondas(data, h) ? '' : ` · ${t.ocupado}`}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">{t.as}
                <select value={fim} onChange={e => aoHora(hora, Number(e.target.value) - inicio, campos)} className={caixaHora}>
                  {Array.from({ length: Math.max(1, (Math.max(FECHO, fim) - inicio - SESSAO_MIN) / 15 + 1) }, (_, i) => inicio + SESSAO_MIN + i * 15)
                    .map(m => <option key={m} value={m} disabled={m !== fim && m > ateLivre(escolhidos, inicio)}>{hhmm(m)}</option>)}
                </select>
              </label>
              <div role="group" aria-label={t.campos} className="flex items-center gap-1 ml-auto">
                <span className="mr-1">{t.campos}</span>
                {CADA_CAMPO.map(c => {
                  const sim = escolhidos.includes(c)
                  const novos = sim ? escolhidos.filter(x => x !== c) : [...escolhidos, c]
                  const pode = sim ? livres(novos, inicio, dura(novos.length)) : campoLivre(blocos, c, inicio, dura(novos.length))
                  return (
                    <button key={c} type="button" aria-pressed={sim} disabled={!pode && !sim} title={pode || sim ? '' : t.ocupado}
                      onClick={() => { if (pode) marcar(inicio, duracao, novos) }}
                      className={`h-9 w-9 rounded-lg border font-bold ${sim ? 'bg-park-600 border-park-600 text-white' : pode ? 'border-park-300 text-park-800 hover:border-park-600' : 'border-gray-100 bg-gray-100 text-gray-400 line-through'}`}>{c + 1}</button>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
