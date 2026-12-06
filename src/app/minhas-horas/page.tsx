'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, LockClosedIcon, PencilSquareIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { foraDoHorario } from '@/lib/permissoes'
import { translations } from '@/lib/translations'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import { formatarHoras, dataPT, hojeLisboa } from '@/lib/horas/regras'

type Dia = { date: string; periods: [string, string][]; minutes: number; escritoEm: string; alteradoEm: string; escritoPor: string }
type Turno = { date: string; start: string; end: string }
type Dados = { nome: string; meuId: string; gestor: boolean; fechado: boolean; hoje: string; dias: Dia[]; turnos: Turno[]; esquecidos: string[] }

const somarMes = (m: string, n: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}
/** Dias do mês até hoje, do mais recente para o mais antigo */
const diasDoMes = (m: string, hoje: string) => {
  const ultimo = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()
  const lista: string[] = []
  for (let d = ultimo; d >= 1; d--) {
    const iso = `${m}-${String(d).padStart(2, '0')}`
    if (iso <= hoje) lista.push(iso)
  }
  return lista
}
/** Data (em Portugal) em que algo foi escrito */
const diaLisboa = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })

export default function MinhasHoras() {
  const { language } = useLanguage()
  const t = translations[language]
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const [mes, setMes] = useState(hojeLisboa().slice(0, 7))
  const [userId, setUserId] = useState('')
  const [pessoas, setPessoas] = useState<{ id: string; name: string }[]>([])
  const [dados, setDados] = useState<Dados | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)

  // Só conta a resposta do último pedido (ao mudar de pessoa/mês, uma resposta antiga não pode chegar depois e passar por cima)
  const ultimoPedido = useRef(0)
  const carregar = useCallback(async () => {
    const n = ++ultimoPedido.current
    const r = await fetch(`/api/horas/minhas?month=${mes}${userId ? `&userId=${userId}` : ''}`)
    const j = r.ok ? await r.json() : null
    if (j && n === ultimoPedido.current) setDados(j)
  }, [mes, userId])
  useEffect(() => { carregar() }, [carregar])

  // Quem tem a Gestão de Horas pode escolher outra pessoa (os admins e managers não escrevem horas, não aparecem)
  useEffect(() => {
    if (!dados?.gestor || pessoas.length) return
    fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then((l: any[]) => {
      const lista = l.filter(e => !foraDoHorario(e.role)).map(e => ({ id: e.id as string, name: e.name as string }))
      setPessoas(lista)
      // Um admin não tem horas suas: abre logo na primeira pessoa
      if (!lista.some(p => p.id === dados.meuId) && lista[0]) setUserId(lista[0].id)
    })
  }, [dados?.gestor, dados?.meuId, pessoas.length])

  // Vindo do aviso do portal: /minhas-horas?dia=2026-12-02 abre esse dia
  useEffect(() => {
    const dia = new URLSearchParams(window.location.search).get('dia')
    if (dia && /^\d{4}-\d{2}-\d{2}$/.test(dia)) irPara(dia)
  }, [])

  const irPara = (dia: string) => {
    setMes(dia.slice(0, 7))
    setAberto(dia)
    setTimeout(() => document.getElementById(`dia-${dia}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)
  }

  const hoje = dados?.hoje ?? hojeLisboa()
  const dias = useMemo(() => diasDoMes(mes, hoje), [mes, hoje])
  const total = dados?.dias.reduce((n, d) => n + d.minutes, 0) ?? 0
  const porEscrever = dados?.esquecidos ?? []
  const podeMexer = !!dados && (!dados.fechado || dados.gestor)
  const nomeMes = new Date(`${mes}-15T12:00:00`).toLocaleDateString(local, { month: 'long', year: 'numeric' })

  return (
    <div className="min-h-screen bg-gradient-to-br from-park-50 to-park-100 p-3 sm:p-8 font-sans">
      <div className="max-w-3xl mx-auto space-y-4">
        <header className="flex flex-wrap justify-between items-center gap-3 bg-white p-5 sm:p-6 rounded-xl shadow-lg">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">{t.mh_title}</h1>
            <p className="text-gray-600 mt-1 text-sm sm:text-base">{t.mh_subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link href="/portal" className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
              <ArrowLeftIcon className="h-5 w-5" />
              {t.mh_back}
            </Link>
          </div>
        </header>

        {/* Aviso: trabalhou e não escreveu as horas */}
        {porEscrever.length > 0 && (
          <section className="bg-amber-50 border border-amber-300 rounded-xl shadow p-5">
            <p className="flex items-center gap-2 font-bold text-amber-900">
              <ExclamationTriangleIcon className="h-6 w-6 shrink-0" />
              {t.mh_forgot_title}
            </p>
            <p className="text-sm text-amber-800 mt-1">{t.mh_forgot_desc}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {porEscrever.map(d => (
                <button
                  key={d}
                  onClick={() => irPara(d)}
                  className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-sm font-semibold text-amber-900 hover:bg-amber-100 first-letter:uppercase"
                >
                  {new Date(`${d}T12:00:00`).toLocaleDateString(local, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Mês, pessoa (gestores) e total */}
        <section className="bg-white rounded-xl shadow-lg p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button onClick={() => setMes(somarMes(mes, -1))} className="p-2 rounded-full hover:bg-gray-100" aria-label="‹">
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <p className="text-base sm:text-lg font-bold text-gray-900 whitespace-nowrap first-letter:uppercase">{nomeMes}</p>
            <button
              onClick={() => setMes(somarMes(mes, 1))}
              disabled={mes >= hoje.slice(0, 7)}
              className="p-2 rounded-full hover:bg-gray-100 disabled:opacity-30"
              aria-label="›"
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </div>
          {dados?.gestor && pessoas.length > 0 && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              {t.mh_person}
              <select
                value={userId || dados.meuId}
                onChange={e => setUserId(e.target.value === dados.meuId ? '' : e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-park-500"
              >
                {pessoas.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-park-50 px-4 py-3">
              <p className="text-xs text-park-700">{t.mh_total}</p>
              <p className="text-2xl font-bold text-park-900">{formatarHoras(total)}</p>
              <p className="text-xs text-gray-500">{t.mh_days_written.replace('{n}', String(dados?.dias.length ?? 0))}</p>
            </div>
            <div className={`rounded-xl px-4 py-3 ${porEscrever.length ? 'bg-amber-50' : 'bg-gray-50'}`}>
              <p className={`text-2xl font-bold ${porEscrever.length ? 'text-amber-700' : 'text-gray-400'}`}>{porEscrever.length}</p>
              <p className={`text-xs ${porEscrever.length ? 'text-amber-800' : 'text-gray-500'}`}>{t.mh_missing}</p>
            </div>
          </div>
          {dados?.fechado && (
            <p className="flex items-center gap-2 text-sm text-gray-700 bg-gray-100 rounded-lg px-3 py-2">
              <LockClosedIcon className="h-4 w-4 shrink-0" />
              {t.mh_closed}
            </p>
          )}
        </section>

        {/* Dias do mês (hoje primeiro) */}
        {!dados ? (
          <p className="text-center text-gray-400 py-10">{t.mh_loading}</p>
        ) : (
          <ul className="space-y-2">
            {dias.map(date => {
              const dia = dados.dias.find(d => d.date === date)
              const turnos = dados.turnos.filter(s => s.date === date)
              const falta = !dia && porEscrever.includes(date)
              const escrito = dia ? diaLisboa(dia.escritoEm) : ''
              return (
                <li key={date} id={`dia-${date}`} className={`bg-white rounded-xl shadow-sm border ${falta ? 'border-amber-200' : 'border-transparent'}`}>
                  <button
                    onClick={() => podeMexer && setAberto(aberto === date ? null : date)}
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 ${podeMexer ? 'hover:bg-gray-50 rounded-xl' : 'cursor-default'}`}
                  >
                    <div className="w-14 shrink-0 text-center">
                      <p className="text-[11px] uppercase text-gray-400">
                        {date === hoje ? t.mh_today : new Date(`${date}T12:00:00`).toLocaleDateString(local, { weekday: 'short' }).replace('.', '')}
                      </p>
                      <p className="text-xl font-bold text-gray-900">{Number(date.slice(8))}</p>
                    </div>
                    <div className="flex-1 min-w-0">
                      {dia ? (
                        <p className="font-medium text-gray-900">{dia.periods.map(p => p.join(' – ')).join('  ·  ')}</p>
                      ) : (
                        <p className={falta ? 'text-amber-700 font-medium' : 'text-gray-400'}>{t.mh_not_written}</p>
                      )}
                      <p className="text-xs text-gray-500 truncate">
                        {turnos.length > 0 && t.mh_shift.replace('{h}', turnos.map(s => `${s.start}–${s.end}`).join(', '))}
                        {dia && escrito > date && (
                          <span className="text-amber-700">{turnos.length ? ' · ' : ''}{t.mh_written_on.replace('{d}', dataPT(escrito))}</span>
                        )}
                        {dia?.escritoPor && <span> · {t.mh_written_by.replace('{n}', dia.escritoPor)}</span>}
                      </p>
                    </div>
                    {dia && <span className="text-lg font-bold text-park-700 shrink-0">{formatarHoras(dia.minutes)}</span>}
                    {podeMexer && !dia && <PencilSquareIcon className="h-5 w-5 text-gray-300 shrink-0" />}
                  </button>
                  {aberto === date && (
                    <EditarDia
                      date={date}
                      dia={dia}
                      turnos={turnos}
                      userId={userId}
                      t={t}
                      aoFechar={() => setAberto(null)}
                      aoGuardar={async () => { setAberto(null); await carregar() }}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

function EditarDia({ date, dia, turnos, userId, t, aoFechar, aoGuardar }: {
  date: string; dia?: Dia; turnos: Turno[]; userId: string; t: (typeof translations)['pt']
  aoFechar: () => void; aoGuardar: () => Promise<void>
}) {
  const doTurno = (): [string, string][] => turnos.map(s => [s.start, s.end])
  // Dia por escrever com turno no horário: começa já com o turno sugerido
  const [periodos, setPeriodos] = useState<[string, string][]>(dia ? dia.periods : turnos.length ? doTurno() : [['', '']])
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')

  const mudar = (i: number, j: 0 | 1, v: string) => setPeriodos(ps => ps.map((p, k) => (k === i ? (j === 0 ? [v, p[1]] : [p[0], v]) : p)))

  const enviar = async (periods: [string, string][]) => {
    setAGuardar(true)
    setErro('')
    const r = await fetch('/api/horas/minhas', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date, periods, ...(userId ? { userId } : {}) }),
    })
    if (r.ok) return aoGuardar()
    const j = await r.json().catch(() => ({}))
    setErro(typeof j.error === 'string' ? j.error : t.mh_error)
    setAGuardar(false)
  }

  const campo = 'w-full min-w-0 px-2 sm:px-3 py-2 text-base border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  return (
    <div className="px-4 pb-4 pt-1 space-y-3 border-t border-gray-100">
      {periodos.map((p, i) => (
        <div key={i} className="flex items-end gap-2">
          <label className="flex-1 min-w-0 text-xs text-gray-500">
            {t.mh_from}
            <input type="time" value={p[0]} onChange={e => mudar(i, 0, e.target.value)} className={campo} />
          </label>
          <label className="flex-1 min-w-0 text-xs text-gray-500">
            {t.mh_to}
            <input type="time" value={p[1]} onChange={e => mudar(i, 1, e.target.value)} className={campo} />
          </label>
          {periodos.length > 1 && (
            <button
              onClick={() => setPeriodos(ps => ps.filter((_, k) => k !== i))}
              aria-label={t.mh_remove_period}
              title={t.mh_remove_period}
              className="shrink-0 p-2.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2 text-sm">
        {periodos.length < 4 && (
          <button onClick={() => setPeriodos(ps => [...ps, ['', '']])} className="px-3 py-1.5 rounded-full border border-gray-200 hover:bg-gray-50">
            {t.mh_add_period}
          </button>
        )}
        {turnos.length > 0 && (
          <button onClick={() => setPeriodos(doTurno())} className="px-3 py-1.5 rounded-full border border-park-200 text-park-700 hover:bg-park-50">
            {t.mh_use_shift}
          </button>
        )}
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {dia && (
          <button
            onClick={() => confirm(t.mh_delete_confirm) && enviar([])}
            disabled={aGuardar}
            className="mr-auto text-sm text-red-600 hover:bg-red-50 px-2 py-1.5 rounded"
          >
            {t.mh_delete_day}
          </button>
        )}
        <button onClick={aoFechar} className="ml-auto px-4 py-2 text-sm rounded-full border border-gray-200 hover:bg-gray-50">{t.mh_cancel}</button>
        <button
          onClick={() => enviar(periodos)}
          disabled={aGuardar || periodos.some(p => !p[0] || !p[1])}
          className="px-5 py-2 text-sm font-semibold rounded-full bg-park-600 text-white hover:bg-park-700 disabled:opacity-40"
        >
          {aGuardar ? t.mh_saving : t.mh_save}
        </button>
      </div>
    </div>
  )
}
