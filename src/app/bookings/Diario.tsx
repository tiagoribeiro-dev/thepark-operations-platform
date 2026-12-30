'use client'
import Link from '@/app/components/LinkLista'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ChevronLeftIcon, ChevronRightIcon, CalendarDaysIcon, UserGroupIcon, CakeIcon, BriefcaseIcon,
  AcademicCapIcon, SparklesIcon, BuildingOffice2Icon, TicketIcon, CheckCircleIcon, PlusIcon, ShoppingCartIcon, LockClosedIcon, ExclamationTriangleIcon, ChatBubbleLeftEllipsisIcon, ShoppingBagIcon,
} from '@heroicons/react/24/outline'
import { useSession } from 'next-auth/react'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor, normalizarRole, podeVer } from '@/lib/permissoes'
import { duracao, hhmm, minutos } from '@/lib/crm/campos'
import Caixa from './Caixa'
import Disponibilidade from '@/app/components/Disponibilidade'
import { intervaloSemana, segundaDaSemana } from '@/app/components/SeletorSemanas'
import { useTextosBooking, dataPT, euros, hojeISO, somarDias, horaFim, COR_TIPO, linhaAutores, type Autores, type TextosBooking } from './textos'

type Linha = {
  _id: string; numero: string; estado: string; tipo: string; data: string; hora: string; horas?: number
  pessoas: number; nomeCliente: string; descricao?: string; total: number; emFalta: number
  festa?: { aniversariante?: string; idade?: number }; empresa?: { nome?: string }
  nMensagens?: number; importante?: string; origem?: string; encomenda?: { numero?: string }; autores?: Autores
}

export const ICONE: Record<string, typeof CakeIcon> = {
  experience: SparklesIcon, kids_party: CakeIcon, teambuilding: BriefcaseIcon,
  school: AcademicCapIcon, room_rental: BuildingOffice2Icon, other: TicketIcon,
}
type Fora = { hora: string; nome: string; pessoas: number; minutos?: number; campos?: number[]; preReserva?: boolean; fechado?: boolean; bookNow?: string; lead?: string; ate?: string; aceite?: boolean }
const inativa = (b: Linha) => b.estado === 'cancelled' || b.estado === 'no_show'
const DATA = /^\d{4}-\d{2}-\d{2}$/

/** Reservas de um dia. soHoje = página de entrada; senão é o calendário, com a semana para escolher o dia. */
export default function Diario({ soHoje = false, diaPedido = '' }: { soHoje?: boolean; diaPedido?: string }) {
  const t = useTextosBooking()
  const { language } = useLanguage()
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const router = useRouter()
  const eu = useSession().data?.user
  const admin = normalizarRole(eu?.role) === 'admin'
  const hoje = hojeISO()
  const dia = !soHoje && DATA.test(diaPedido) && Date.parse(diaPedido) ? diaPedido : hoje
  // A semana, de segunda a domingo
  const segunda = segundaDaSemana(dia)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))

  const [lista, setLista] = useState<Linha[] | null>(null)
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const i = setInterval(() => setAgora(new Date()), 60_000)
    return () => clearInterval(i)
  }, [])

  const pedido = new URLSearchParams({ de: soHoje ? dia : dias[0], ate: soHoje ? dia : dias[6], todas: '1' }).toString()
  // Carrega a semana toda de uma vez; as vendas ao balcão só do dia
  useEffect(() => {
    let atual = true
    setLista(null)
    fetch(`/api/crm/bookings?${pedido}`)
      .then(r => (r.ok ? r.json() : { bookings: [] }))
      .then(j => atual && setLista(j.bookings))
    return () => { atual = false }
  }, [pedido])

  // Pré-reservas das leads e o que ainda está no BookNow (nos mesmos dias), e autoconsumo da equipa nesse dia
  const [porDia, setPorDia] = useState<Record<string, Fora[]>>({})
  const [vendasDia, setVendasDia] = useState<Linha[] | null>(null)
  const [consumos, setConsumos] = useState<{ _id: string; hora: string; quem: { nome: string }; linhas: { nome: string; quantidade: number }[] }[]>([])
  useEffect(() => {
    let atual = true
    setConsumos([])
    setVendasDia(null)
    fetch(`/api/crm/bookings?de=${dia}&ate=${dia}&todas=1&vendas=so`).then(r => (r.ok ? r.json() : { bookings: [] })).catch(() => ({ bookings: [] })).then(j => atual && setVendasDia(j.bookings))
    fetch(`/api/crm/autoconsumo?de=${dia}&ate=${dia}`).then(r => (r.ok ? r.json() : [])).then(j => atual && setConsumos(j)).catch(() => {})
    return () => { atual = false }
  }, [dia])

  // Produtos do bar com pouco stock (só na página de hoje)
  const [poucoStock, setPoucoStock] = useState(0)
  useEffect(() => {
    if (!soHoje) return
    Promise.all(['/api/crm/produtos?ativos=1', '/api/crm/produtos/stock'].map(u => fetch(u).then(r => (r.ok ? r.json() : Promise.reject()))))
      .then(([ps, stock]) => setPoucoStock(ps.filter((p: any) => stock[p.posId] < (p.stockMinimo || -Infinity)).length))
      .catch(() => {})
  }, [soHoje])

  // Grupos e empresas que já deviam ter pago (só com as regras novas ligadas)
  const [atrasos, setAtrasos] = useState<{ _id: string; numero: string; nome: string; data: string; hora: string; falta: number; prazo: string }[]>([])
  useEffect(() => { if (soHoje) fetch('/api/crm/bookings/atrasos').then(r => (r.ok ? r.json() : [])).then(setAtrasos).catch(() => {}) }, [soHoje])

  useEffect(() => {
    let atual = true
    setPorDia({})
    fetch(`/api/crm/disponibilidade?${pedido}`).then(r => (r.ok ? r.json() : { dias: {} })).then(j => atual && setPorDia(j.dias)).catch(() => {})
    return () => { atual = false }
  }, [pedido])
  const fora = porDia[dia] ?? []

  const irPara = (d: string) => router.push(d === hoje ? '/bookings/calendar' : `/bookings/calendar?dia=${d}`, { scroll: false })

  const vendas = (vendasDia ?? []).filter(b => !inativa(b))
  const doDia = (lista ?? []).filter(b => b.data === dia).sort((a, b) => a.hora.localeCompare(b.hora))
  const ativas = doDia.filter(b => !inativa(b))
  const pre = fora.filter(o => o.preReserva)
  const bookNow = fora.filter(o => o.bookNow)
  const fechos = fora.filter(o => o.fechado)
  const contar = [...ativas, ...bookNow.map(o => ({ tipo: o.bookNow!, pessoas: o.pessoas }))]
  const canceladas = doDia.filter(inativa)
  const stats = [
    { nome: t.st_bookings, valor: String(contar.length), icone: CalendarDaysIcon },
    { nome: t.k_pre, valor: String(pre.length), icone: LockClosedIcon },
    { nome: t.st_pessoas, valor: String(contar.reduce((s, b) => s + (b.pessoas || 0), 0)), icone: UserGroupIcon },
    ...(admin ? [
    { nome: t.st_faturacao, valor: euros([...ativas, ...vendas].reduce((s, b) => s + b.total, 0)), icone: SparklesIcon },
    { nome: t.st_receber, valor: euros(ativas.reduce((s, b) => s + Math.max(0, b.emFalta), 0)), icone: TicketIcon },
    ] : []),
  ]
  // Quantas de cada tipo; "Outro" só aparece se houver
  const atividades = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other']
    .map(tipo => ({ tipo, n: contar.filter(b => b.tipo === tipo).length }))
    .filter(a => a.tipo !== 'other' || a.n > 0)

  const dataGrande = new Date(`${dia}T12:00:00`).toLocaleDateString(local, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const horaAgora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
  // Onde fica a linha "Agora" (só no dia de hoje)
  const agenda: { hora: string; b?: Linha; p?: Fora }[] = [...ativas.map(b => ({ hora: b.hora, b })), ...pre.map(p => ({ hora: p.hora, p }))].sort((a, b) => a.hora.localeCompare(b.hora))
  const iAgora = dia === hoje ? agenda.findIndex(x => x.hora > horaAgora) : -2
  const abreLeads = eGestor(eu?.role) && podeVer(eu?.role, eu?.permissions, 'crm')

  return (
    <div className="space-y-5">
      {soHoje ? (
        <section className="flex flex-wrap items-center gap-4">
          <div className="mr-auto">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t.h_titulo}</h1>
            <p className="text-gray-500 first-letter:uppercase">{dataGrande}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 w-full md:w-auto">
            <Link href="/bookings/new" className="flex items-center justify-center gap-2 px-4 sm:px-8 py-4 rounded-2xl bg-park-600 text-white font-bold text-base sm:text-lg shadow-md hover:bg-park-700">
              <PlusIcon className="h-6 w-6 shrink-0" />
              {t.nova}
            </Link>
            <Link href="/bookings/sell" className="flex items-center justify-center gap-2 px-4 sm:px-8 py-4 rounded-2xl bg-white border-2 border-park-200 text-park-800 font-bold text-base sm:text-lg shadow-sm hover:border-park-500">
              <ShoppingCartIcon className="h-6 w-6 shrink-0" />
              {t.v_titulo}
            </Link>
          </div>
        </section>
      ) : (
      <>
      <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 first-letter:uppercase">
              {new Date(`${dia}T12:00:00`).toLocaleDateString(local, { month: 'long', year: 'numeric' })}
            </h1>
            <p className="text-gray-500">{intervaloSemana(segunda, local)}</p>
          </div>
          {dia !== hoje && (
            <button onClick={() => irPara(hoje)} className="px-5 py-2.5 font-semibold rounded-full border border-park-200 text-park-700 hover:bg-park-50">
              {t.hoje}
            </button>
          )}
          <input
            type="date" aria-label={t.data}
            value={dia}
            onChange={e => e.target.value && irPara(e.target.value)}
            className="px-4 py-2.5 text-lg font-semibold text-gray-800 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-park-500"
          />
        </div>

        {/* A semana, com as reservas de cada dia. No telemóvel as setas ficam por cima, para os dias caberem */}
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 mt-4">
          <button onClick={() => irPara(somarDias(dia, -7))} className="p-3 rounded-full border border-gray-200 hover:bg-park-50 text-gray-700" aria-label={t.k_semana_antes}>
            <ChevronLeftIcon className="h-6 w-6" />
          </button>
          <div className="order-last sm:order-none w-full sm:w-auto sm:flex-1 min-w-0 grid grid-cols-7 gap-1 sm:gap-2">
            {dias.map(d => (
              <span key={d} className="text-center text-xs sm:text-sm font-semibold uppercase text-gray-500">
                {new Date(`${d}T12:00:00`).toLocaleDateString(local, { weekday: 'short' }).replace('.', '').slice(0, 3)}
              </span>
            ))}
            {dias.map(d => {
              const reservas = (lista ?? []).filter(b => b.data === d && !inativa(b))
              const nPre = (porDia[d] ?? []).filter(o => o.preReserva).length
              const escolhido = d === dia
              return (
                <button
                  key={d}
                  onClick={() => { irPara(d); document.getElementById('dia')?.scrollIntoView({ behavior: 'smooth' }) }}
                  aria-current={escolhido ? 'date' : undefined}
                  aria-label={`${new Date(`${d}T12:00:00`).toLocaleDateString(local, { weekday: 'long', day: 'numeric', month: 'long' })}, ${t.st_bookings}: ${reservas.length}`}
                  className={`flex flex-col min-w-0 min-h-[4rem] lg:min-h-[7.5rem] rounded-xl border p-1 sm:p-2 text-left transition ${
                    escolhido ? 'border-park-600 ring-2 ring-park-600 bg-park-50' : 'border-gray-200 hover:border-park-400 hover:bg-park-50/50'
                  }`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-1">
                    <span className={`h-8 min-w-[2rem] flex items-center justify-center rounded-full text-lg font-bold ${escolhido ? 'bg-park-600 text-white' : d === hoje ? 'bg-park-100 text-park-800' : 'text-gray-800'}`}>{Number(d.slice(8))}</span>
                    <span className="flex flex-wrap items-center gap-1 text-xs font-semibold">
                      {nPre > 0 && <span title={t.k_pre} className="h-6 px-1.5 rounded-full flex items-center gap-0.5 bg-amber-100 text-amber-900"><LockClosedIcon className="h-3 w-3" />{nPre}</span>}
                      {reservas.length > 0 && <span className="h-6 min-w-[1.5rem] px-1.5 rounded-full flex items-center justify-center bg-park-600 text-white">{reservas.length}</span>}
                    </span>
                  </span>
                  <span className="hidden lg:block w-full mt-1 space-y-0.5">
                    {reservas.slice(0, reservas.length > 3 ? 2 : 3).map(b => {
                      const cor = COR_TIPO[b.tipo] ?? COR_TIPO.other
                      return <span key={b._id} className={`block truncate rounded px-1.5 text-xs leading-5 ${cor.fundo} ${cor.texto}`}><b>{b.hora}</b> {b.nomeCliente}</span>
                    })}
                    {reservas.length > 3 && <span className="block px-1.5 text-xs text-gray-600">{t.k_mais_n.replace('{n}', String(reservas.length - 2))}</span>}
                  </span>
                </button>
              )
            })}
          </div>
          <button onClick={() => irPara(somarDias(dia, 7))} className="p-3 rounded-full border border-gray-200 hover:bg-park-50 text-gray-700" aria-label={t.k_semana_depois}>
            <ChevronRightIcon className="h-6 w-6" />
          </button>
        </div>
      </section>
      <div id="dia" className="scroll-mt-32 flex items-center gap-1">
        <button onClick={() => irPara(somarDias(dia, -1))} className="p-2 rounded-full hover:bg-park-100 text-gray-700" aria-label={t.k_dia_antes}><ChevronLeftIcon className="h-6 w-6" /></button>
        <button onClick={() => irPara(somarDias(dia, 1))} className="p-2 rounded-full hover:bg-park-100 text-gray-700" aria-label={t.k_dia_depois}><ChevronRightIcon className="h-6 w-6" /></button>
        <h2 className="ml-2 text-xl sm:text-2xl font-bold text-gray-900 first-letter:uppercase">{dataGrande}</h2>
      </div>
      </>
      )}

      {soHoje && atrasos.length > 0 && (
        <details className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-rose-900">
          <summary className="cursor-pointer font-medium">{t.r_atrasos.replace('{n}', String(atrasos.length))}</summary>
          <ul className="mt-2 divide-y divide-rose-100 text-sm">
            {atrasos.map(a => (
              <li key={a._id}>
                <Link href={`/bookings/${a._id}#pagamentos`} className="flex flex-wrap gap-x-3 py-2 hover:underline">
                  <b>{a.nome}</b><span>{a.numero} · {dataPT(a.data)} · {a.hora}</span>
                  <span className="ml-auto">{t.falta.replace('{v}', euros(a.falta))}, {t.r_atraso_ate.replace('{d}', new Date(a.prazo).toLocaleDateString('pt-PT'))}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      {soHoje && poucoStock > 0 && eGestor(eu?.role) && (
        <Link href="/bookings/products?stock=pouco" className="flex items-center gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-amber-900 font-medium hover:bg-amber-100">
          <ExclamationTriangleIcon className="h-5 w-5" />{t.k_stock_baixo.replace('{n}', String(poucoStock))}
        </Link>
      )}

      {/* Números do dia */}
      <section className={`grid grid-cols-2 gap-3 sm:gap-4 ${admin ? 'lg:grid-cols-5' : 'sm:grid-cols-3'}`}>
        {stats.map(s => <Caixa key={s.nome} nome={s.nome} valor={lista && vendasDia ? s.valor : '…'} icone={s.icone} />)}
      </section>

      {/* Quantas de cada tipo */}
      <section aria-label={t.k_atividades} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none gap-3 sm:gap-4">
        {atividades.map(a => <Caixa key={a.tipo} nome={t.k_grupos[a.tipo]} valor={lista ? String(a.n) : '…'} icone={ICONE[a.tipo]} />)}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_26rem] gap-5 items-start">
      <div className="space-y-5 min-w-0">
      {bookNow.length > 0 && (
        <section className="rounded-2xl border border-dashed border-gray-300 bg-white/70 p-4">
          <h2 className="flex items-center gap-2 font-semibold text-gray-800 mb-1"><CalendarDaysIcon className="h-5 w-5" />{t.k_booknow}</h2>
          <ul className="text-sm text-gray-700">
            {bookNow.map((o, i) => <li key={i}><b>{o.hora}</b> · {o.nome} · {t.tipos[o.bookNow!]} · {t.pessoas_n.replace('{n}', String(o.pessoas))}</li>)}
          </ul>
        </section>
      )}
      {fechos.length > 0 && (
        <section className="rounded-2xl border border-gray-300 bg-gray-100 p-4 text-sm text-gray-800">
          <p className="font-semibold flex items-center gap-1.5"><LockClosedIcon className="h-4 w-4" />{t.s_fechado_dia}</p>
          <ul className="mt-1">
            {fechos.map((o, i) => (
              <li key={i}>
                <b>{(o.minutos ?? 0) >= 1440 ? t.s_dia_todo : `${o.hora}–${minutos(o.hora) + (o.minutos ?? 0) >= 1440 ? '24:00' : hhmm(minutos(o.hora) + (o.minutos ?? 0))}`}</b>
                {' · '}{o.campos?.length === 3 ? t.s_todos : o.campos?.map(c => t.s_campo.replace('{n}', String(c))).join(', ')} · {o.nome}
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Agenda do dia */}
      <section className="space-y-3">
        {lista === null ? (
          <p className="text-center text-gray-400 py-12">{t.a_carregar}</p>
        ) : agenda.length === 0 && canceladas.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-14 text-center">
            <CalendarDaysIcon className="h-14 w-14 mx-auto text-park-200" />
            <p className="mt-3 text-gray-500">{t.sem_dia}</p>
            <Link href={`/bookings/new?data=${dia}`} className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-full bg-park-600 text-white hover:bg-park-700">
              <PlusIcon className="h-4 w-4" />
              {t.nova}
            </Link>
          </div>
        ) : (
          <>
            {agenda.map((x, i) => (
              <div key={x.b?._id ?? x.p?.lead}>
                {i === iAgora && <LinhaAgora t={t} hora={horaAgora} />}
                {x.b ? <CartaoBooking b={x.b} t={t} /> : <CartaoPreReserva p={x.p!} t={t} abre={abreLeads} />}
              </div>
            ))}
            {iAgora === -1 && agenda.length > 0 && <LinhaAgora t={t} hora={horaAgora} />}
            {canceladas.length > 0 && (
              <div className="pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">{t.canceladas}</p>
                <div className="space-y-2 opacity-60">
                  {canceladas.map(b => <CartaoBooking key={b._id} b={b} t={t} />)}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {vendas.length > 0 && (
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-5">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-2">
            <ShoppingCartIcon className="h-5 w-5 text-park-600" />
            {t.v_vendas} ({vendas.length})
          </h2>
          <ul className="divide-y divide-gray-100 text-sm">
            {vendas.map(v => (
              <li key={v._id}>
                <Link href={`/bookings/${v._id}`} className="flex gap-3 py-2 hover:bg-park-50 rounded-lg px-2 -mx-2">
                  <span className="text-gray-500">{v.hora}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-gray-800">{v.descricao}</span>
                    <span className="block text-xs text-gray-400">{linhaAutores(t, v.autores)}</span>
                  </span>
                  <span className="font-semibold text-gray-900">{euros(v.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {consumos.length > 0 && (
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-5">
          <h2 className="font-semibold text-gray-900 mb-2">{t.k_auto_hoje} ({consumos.length})</h2>
          <ul className="divide-y divide-gray-100 text-sm">
            {consumos.map(c => (
              <li key={c._id} className="flex gap-3 py-2">
                <span className="text-gray-500">{c.hora}</span>
                <span className="font-medium text-gray-900">{c.quem.nome}</span>
                <span className="flex-1 text-gray-700">{c.linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
      <aside className="xl:sticky xl:top-28 space-y-4">
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <h2 className="font-semibold text-gray-900 mb-3">{t.k_livres}</h2>
          <Disponibilidade data={dia} comDias={false} />
        </section>
      </aside>
      </div>
    </div>
  )
}

function LinhaAgora({ t, hora }: { t: TextosBooking; hora: string }) {
  return (
    <div className="flex items-center gap-2 my-2 text-rose-500">
      <span className="text-xs font-bold w-14 sm:w-20 text-right">{hora}</span>
      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
      <span className="flex-1 h-px bg-rose-300" />
      <span className="text-[11px] font-semibold uppercase">{t.agora}</span>
    </div>
  )
}

/** Horas bloqueadas para uma lead, à espera de se fazer a reserva. */
function CartaoPreReserva({ p, t, abre }: { p: Fora; t: TextosBooking; abre: boolean }) {
  const prazo = p.ate ? new Date(p.ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
  const conteudo = (
    <>
      <div className="w-14 sm:w-20 shrink-0 text-right pt-3">
        <p className="text-base sm:text-lg font-bold text-gray-900">{p.hora}</p>
        <p className="text-[11px] text-gray-400">{t.ate} {hhmm(minutos(p.hora) + duracao(p))}</p>
      </div>
      <div className={`flex-1 min-w-0 bg-amber-50 rounded-2xl border-2 border-dashed border-amber-300 p-3 sm:p-4 flex flex-wrap items-center gap-x-4 gap-y-2 ${abre ? 'group-hover:border-amber-500' : ''}`}>
        <span className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 bg-amber-100 text-amber-800"><LockClosedIcon className="h-5 w-5" /></span>
        <div className="min-w-[9rem] flex-1">
          <p className="font-semibold text-gray-900 truncate">{p.nome}</p>
          <p className="text-sm text-amber-900"><b>{t.k_pre_1}</b> · {p.aceite ? t.k_pre_aceite : t.k_pre_bloq.replace('{d}', prazo)}</p>
        </div>
        <span className="flex items-center gap-1 text-sm text-gray-700 bg-white rounded-full px-2.5 py-1"><UserGroupIcon className="h-4 w-4 text-gray-400" />{p.pessoas}</span>
      </div>
    </>
  )
  return abre ? <Link href={`/crm/leads/${p.lead}`} className="group flex items-stretch gap-3">{conteudo}</Link> : <div className="flex items-stretch gap-3">{conteudo}</div>
}

function CartaoBooking({ b, t }: { b: Linha; t: TextosBooking }) {
  const cor = COR_TIPO[b.tipo] ?? COR_TIPO.other
  const Icone = ICONE[b.tipo] ?? TicketIcon
  const fim = horaFim(b.hora, b.horas)
  const riscada = inativa(b)
  const provisoria = b.estado === 'provisional' // fundo amarelo, como as pré-reservas: ainda não está confirmada
  const extra = b.festa?.aniversariante
    ? `🎂 ${b.festa.aniversariante}${b.festa.idade ? ` · ${t.idade_anos.replace('{n}', String(b.festa.idade))}` : ''}`
    : b.empresa?.nome || ''

  return (
    <Link href={`/bookings/${b._id}`} className="group flex items-stretch gap-3">
      {/* Hora */}
      <div className="w-14 sm:w-20 shrink-0 text-right pt-3">
        <p className={`text-base sm:text-lg font-bold ${riscada ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{b.hora}</p>
        {fim && <p className="text-[11px] text-gray-400">{t.ate} {fim}</p>}
      </div>
      {/* Cartão */}
      <div className={`flex-1 min-w-0 rounded-2xl shadow-sm border overflow-hidden flex group-hover:shadow-md transition ${provisoria ? 'bg-amber-100 border-amber-300 group-hover:border-amber-500' : 'bg-white border-gray-100 group-hover:border-park-200'}`}>
        <span className={`w-1.5 shrink-0 ${cor.faixa}`} />
        <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${cor.fundo} ${cor.texto}`}>
            <Icone className="h-5 w-5" />
          </span>
          <div className="min-w-[9rem] flex-1">
            <p className="font-semibold text-gray-900 truncate">{b.nomeCliente}</p>
            <p className={`text-sm truncate ${provisoria ? 'text-gray-700' : 'text-gray-500'}`}>
              <span className={cor.texto}>{t.tipos[b.tipo]}</span>
              {b.descricao ? ` · ${b.descricao}` : ''}
            </p>
            {extra && <p className={`text-xs truncate mt-0.5 ${provisoria ? 'text-gray-700' : 'text-gray-500'}`}>{extra}</p>}
            <p className={`text-xs mt-0.5 ${provisoria ? 'text-gray-600' : 'text-gray-400'}`}>{linhaAutores(t, b.autores)}</p>
            {b.importante && <p className="text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-0.5 mt-1 truncate">⚠ {b.importante}</p>}
          </div>
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto pl-14 sm:pl-0">
            <span className="flex items-center gap-1 text-sm text-gray-700 bg-gray-50 rounded-full px-2.5 py-1">
              <UserGroupIcon className="h-4 w-4 text-gray-400" />
              {b.pessoas}
            </span>
            {b.total > 0 && b.estado !== 'cancelled' && (b.emFalta > 0 ? (
              <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-rose-50 text-rose-700">{t.falta.replace('{v}', euros(b.emFalta))}</span>
            ) : (
              <span className="flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1 bg-emerald-50 text-emerald-700">
                <CheckCircleIcon className="h-4 w-4" />
                {t.pago_tudo}
              </span>
            ))}
            {!!b.nMensagens && (
              <span className="flex items-center gap-1 text-xs text-gray-600 bg-gray-50 rounded-full px-2.5 py-1" title={t.msg_titulo}>
                <ChatBubbleLeftEllipsisIcon className="h-4 w-4 text-gray-400" />
                {b.nMensagens}
              </span>
            )}
            {b.encomenda?.numero && (
              <span className="flex items-center gap-1 text-xs text-violet-700 bg-violet-50 rounded-full px-2.5 py-1" title={t.sec_encomenda}>
                <ShoppingBagIcon className="h-4 w-4" />
                #{b.encomenda.numero}
              </span>
            )}
            {b.estado !== 'booked' && (
              <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${provisoria ? 'bg-amber-500 text-gray-900' : 'bg-gray-100 text-gray-600'}`}>
                {t.estados[b.estado]}
              </span>
            )}
            <span className={`text-[11px] hidden md:inline ${provisoria ? 'text-gray-600' : 'text-gray-300'}`}>{b.numero}</span>
          </div>
        </div>
      </div>
    </Link>
  )
}
