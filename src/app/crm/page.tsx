'use client'
import Link from 'next/link'
import { useEffect, useState, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { useSession } from 'next-auth/react'
import { ArrowPathIcon, ArrowUpTrayIcon, BellAlertIcon, CheckCircleIcon, ClipboardDocumentListIcon, ClockIcon, EnvelopeIcon, LockClosedIcon, PhoneIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor, normalizarRole } from '@/lib/permissoes'
import { useTextosEnquiry, corFase, corParada, dataPT, haQuanto, hoje } from './leads/textos'

type Lead = { _id: string; nome: string; empresa?: string; fase: string }
type Resumo = {
  eu: string; clientes: number; novos30: number; abertas: number; novas: number; paradas: number
  listaParadas: (Lead & { ultimoMovimento: string; responsavel: string })[]
  followUps: (Lead & { dataLimite: string; telefone?: string })[]
  bloqueios: (Lead & { data: string; hora: string; pessoas: number; ate: string; aceiteEm?: string })[]
  tarefas: { _id: string; entidade?: string; leadId: string; lead: string; assunto: string; dataLimite: string; quem: string; quemId: string }[]
  emails: { _id: string; leadId: string; lead: string; assunto: string; texto: string; data: string }[]
}

const TXT = {
  pt: {
    titulo: 'O que precisa de atenção', abertas: 'Leads abertas', novas: 'Novas, por contactar', paradas: 'Paradas há 3 dias ou mais', contas: 'Contas', contas30: '{n} novas em 30 dias',
    p_emails: 'Respostas de clientes por ler', p_follow: 'Clientes para voltar a contactar', p_paradas: 'Leads paradas há mais tempo', p_bloq: 'Pré-reservas à espera de resposta', p_aceites: 'Pré-reservas aceites: fazer a reserva', p_tarefas: 'Tarefas por fazer',
    p_ligar: 'Leads por ligar', ligar_nota: 'Perdidas, com a data por vir', ligar_a: 'Ligar a {n}', remover: 'Remover', remover_a: 'Remover {n} das leads por ligar', a_remover: 'A remover...', removida: '{n} saiu das leads por ligar.', anular: 'Anular', a_anular: 'A anular...', erro_ligar: 'Não foi possível. Tente outra vez.',
    nada: 'Está tudo em dia.', minhas: 'As minhas', todas: 'Todas', ate: 'até {d}', acabou: 'prazo acabou', importar: 'Importar dados', erro: 'Não foi possível carregar. Atualize a página.', ver: 'Ver todas',
  },
  en: {
    titulo: 'What needs attention', abertas: 'Open leads', novas: 'New, not contacted', paradas: 'Stalled 3 days or more', contas: 'Accounts', contas30: '{n} new in 30 days',
    p_emails: 'Unread customer replies', p_follow: 'Follow-ups to do', p_paradas: 'Longest stalled leads', p_bloq: 'Holds waiting for an answer', p_aceites: 'Accepted holds: make the booking', p_tarefas: 'Tasks to do',
    p_ligar: 'Leads to call', ligar_nota: 'Lost, date still to come', ligar_a: 'Call {n}', remover: 'Remove', remover_a: 'Remove {n} from the leads to call', a_remover: 'Removing...', removida: '{n} is off the leads to call.', anular: 'Undo', a_anular: 'Undoing...', erro_ligar: 'That did not work. Try again.',
    nada: 'All up to date.', minhas: 'Mine', todas: 'All', ate: 'until {d}', acabou: 'hold ended', importar: 'Import data', erro: 'Could not load. Refresh the page.', ver: 'View all',
  },
}

export default function CrmInicio() {
  const { language } = useLanguage()
  const tt = TXT[language === 'en' ? 'en' : 'pt']
  const t = useTextosEnquiry()
  const { data: session } = useSession()
  const gestor = eGestor(session?.user?.role)
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'
  const [r, setR] = useState<Resumo | null>(null)
  const [erro, setErro] = useState(false)
  const [soMinhas, setSoMinhas] = useState(false)

  // Primeiro o que já está guardado; depois vai à caixa de correio ver se há respostas novas
  useEffect(() => {
    let atual = true
    const ler = (url: string) => fetch(url).then(x => (x.ok ? x.json() : Promise.reject())).then(j => { if (atual) setR(j) })
    ler('/api/crm/resumo').then(() => ler('/api/crm/resumo?emails=1')).catch(() => atual && setErro(true))
    return () => { atual = false }
  }, [])

  const cartoes: { titulo: string; valor?: number; href: string; nota?: string; alerta?: boolean }[] = [
    { titulo: tt.abertas, valor: r?.abertas, href: '/crm/leads' },
    { titulo: tt.novas, valor: r?.novas, href: '/crm/leads?fase=new&atalho=1', alerta: !!r?.novas },
    { titulo: tt.paradas, valor: r?.paradas, href: '/crm/leads?vista=paradas&atalho=1', alerta: !!r?.paradas },
    ...(gestor ? [{ titulo: tt.contas, valor: r?.clientes, href: '/crm/accounts', nota: r ? tt.contas30.replace('{n}', String(r.novos30)) : '' }] : []),
  ]
  const tarefas = (r?.tarefas ?? []).filter(x => !soMinhas || x.quemId === r?.eu)
  const aceites = (r?.bloqueios ?? []).filter(l => l.aceiteEm)
  const aEspera = (r?.bloqueios ?? []).filter(l => !l.aceiteEm)
  const linha = 'flex items-center gap-3 px-2 py-2 -mx-2 rounded-md hover:bg-gray-50'
  const etiqueta = 'shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full'
  const quem = (l: { nome: string; empresa?: string }) => (
    <span className="min-w-0 flex-1 truncate text-sm text-gray-900"><b className="font-medium">{l.nome}</b>{l.empresa ? <span className="text-gray-500"> · {l.empresa}</span> : null}</span>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-gray-900 mr-auto">{tt.titulo}</h1>
        {isAdmin && (
          <Link href="/crm/import" className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-white border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50">
            <ArrowUpTrayIcon className="h-4 w-4" />{tt.importar}
          </Link>
        )}
        <Link href="/crm/leads/new" className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700">
          <PlusIcon className="h-4 w-4" />{t.nova}
        </Link>
      </div>
      {erro && !r && <p role="alert" className="text-sm text-red-700">{tt.erro}</p>}

      <div className={`grid gap-3 ${gestor ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3'}`}>
        {cartoes.map(c => (
          <Link key={c.titulo} href={c.href} className={`bg-white rounded-lg border p-4 hover:border-park-400 ${c.alerta ? 'border-amber-300' : 'border-gray-200'}`}>
            <p className="text-sm text-gray-500">{c.titulo}</p>
            <p className={`text-3xl font-bold ${c.alerta ? 'text-amber-700' : 'text-gray-900'}`}>{c.valor ?? '—'}</p>
            {c.nota && <p className="text-xs text-gray-400">{c.nota}</p>}
          </Link>
        ))}
      </div>

      {r && (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3 items-start">
          {aceites.length > 0 && (
            <Painel icone={CheckCircleIcon} titulo={tt.p_aceites} n={aceites.length} vazio="">
              {aceites.map(l => (
                <Link key={l._id} href={`/crm/leads/${l._id}`} className={linha}>
                  {quem(l)}
                  <span className={`${etiqueta} bg-green-100 text-green-800`}>{dataPT(l.data)} {l.hora}</span>
                </Link>
              ))}
            </Painel>
          )}

          <Painel icone={ClockIcon} titulo={tt.p_paradas} n={r.paradas} vazio={tt.nada} ver={['/crm/leads?vista=paradas&atalho=1', tt.ver]}>
            {r.listaParadas.map(l => (
              <Link key={l._id} href={`/crm/leads/${l._id}`} className={linha}>
                {quem(l)}
                <span className={`${etiqueta} ${corFase(l.fase)}`}>{t.fases[l.fase]}</span>
                <span className={`${etiqueta} ${corParada(l.ultimoMovimento)}`}>{haQuanto(t, l.ultimoMovimento)}</span>
              </Link>
            ))}
          </Painel>

          {gestor && <LeadsPorLigar tt={tt} t={t} />}

          <Painel icone={BellAlertIcon} titulo={tt.p_follow} n={r.followUps.length} vazio={tt.nada}>
            {r.followUps.map(l => (
              <Link key={l._id} href={`/crm/leads/${l._id}`} className={linha}>
                {quem(l)}
                {l.telefone && <span className="text-xs text-gray-500">{l.telefone}</span>}
                <span className={`${etiqueta} ${l.dataLimite < hoje() ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{dataPT(l.dataLimite)}</span>
              </Link>
            ))}
          </Painel>

          <Painel icone={EnvelopeIcon} titulo={tt.p_emails} n={r.emails.length} vazio={tt.nada}>
            {r.emails.map(x => (
              <Link key={x._id} href={`/crm/leads/${x.leadId}`} className={`${linha} items-start`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-gray-900 truncate">{x.lead} · {x.assunto}</span>
                  <span className="block text-xs text-gray-500 truncate">{x.texto}</span>
                </span>
                <span className="shrink-0 text-xs text-gray-500">{new Date(x.data).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              </Link>
            ))}
          </Painel>

          <Painel icone={LockClosedIcon} titulo={tt.p_bloq} n={aEspera.length} vazio={tt.nada}>
            {aEspera.map(l => {
              const ativo = new Date(l.ate) > new Date()
              return (
                <Link key={l._id} href={`/crm/leads/${l._id}`} className={linha}>
                  {quem(l)}
                  <span className="text-xs text-gray-600">{dataPT(l.data)} {l.hora}</span>
                  <span className={`${etiqueta} ${ativo ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                    {ativo ? tt.ate.replace('{d}', new Date(l.ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) : tt.acabou}
                  </span>
                </Link>
              )
            })}
          </Painel>

          <Painel icone={ClipboardDocumentListIcon} titulo={tt.p_tarefas} n={tarefas.length} vazio={tt.nada} extra={gestor &&
            <div className="flex rounded-full border border-gray-200 overflow-hidden text-xs">
              {[[false, tt.todas], [true, tt.minhas]].map(([v, n]) => (
                <button key={String(v)} onClick={() => setSoMinhas(v as boolean)} aria-pressed={soMinhas === v} className={`px-2.5 py-1 ${soMinhas === v ? 'bg-park-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>{n}</button>
              ))}
            </div>
          }>
            {tarefas.map(x => (
              <Link key={x._id} href={x.entidade === 'booking' ? `/bookings/${x.leadId}` : `/crm/leads/${x.leadId}`} className={linha}>
                <span className="min-w-0 flex-1 truncate text-sm text-gray-900"><b className="font-medium">{x.assunto}</b><span className="text-gray-500"> · {x.lead}</span></span>
                <span className="text-xs text-gray-600">{x.quem}</span>
                {x.dataLimite && <span className={`${etiqueta} ${x.dataLimite < hoje() ? 'bg-red-100 text-red-800' : x.dataLimite === hoje() ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>{dataPT(x.dataLimite)}</span>}
              </Link>
            ))}
          </Painel>
        </div>
      )}
    </div>
  )
}

type PorLigar = { _id: string; nome: string; telefone: string; tipoEvento?: string; data: string }

/** Pedidos perdidos com a data ainda por vir: dá para ligar e para remover (a lead continua igual no CRM) */
function LeadsPorLigar({ tt, t }: { tt: (typeof TXT)['pt']; t: ReturnType<typeof useTextosEnquiry> }) {
  const [lista, setLista] = useState<PorLigar[] | null>(null)
  const [aFazer, setAFazer] = useState('') // id da lead que está a sair ou a voltar
  const [removida, setRemovida] = useState<PorLigar | null>(null)
  const [erro, setErro] = useState(false)

  const ler = () => fetch('/api/crm/ligar').then(x => (x.ok ? x.json() : Promise.reject())).then(setLista)
  useEffect(() => { ler().catch(() => setErro(true)) }, [])

  const mudar = async (l: PorLigar, remover: boolean) => {
    setAFazer(l._id); setErro(false)
    try {
      const r = await fetch('/api/crm/ligar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: l._id, remover }) })
      if (!r.ok) throw new Error()
      setRemovida(remover ? l : null)
      await ler()
    } catch { setErro(true) } finally { setAFazer('') }
  }

  const daqui14 = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
  return (
    <Painel icone={PhoneIcon} titulo={tt.p_ligar} n={lista?.length} vazio={lista ? tt.nada : ''} extra={<span className="text-xs font-normal text-gray-500 text-right">{tt.ligar_nota}</span>} aviso={
      <div aria-live="polite">
        {erro && <p className="mb-2 text-sm text-red-700">{tt.erro_ligar}</p>}
        {removida && (
          <p className="mb-2 flex items-center gap-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900">
            <span className="mr-auto">{tt.removida.replace('{n}', removida.nome)}</span>
            <button onClick={() => mudar(removida, false)} disabled={!!aFazer} className="font-semibold underline disabled:opacity-60">{aFazer === removida._id ? tt.a_anular : tt.anular}</button>
          </p>
        )}
      </div>
    }>
      {(lista ?? []).map(l => (
        <div key={l._id} className="flex items-center gap-2 py-1.5">
          <Link href={`/crm/leads/${l._id}`} className="min-w-0 flex-1 rounded-md px-2 py-1 -mx-2 hover:bg-gray-50">
            <span className="block truncate text-sm font-medium text-gray-900">{l.nome}</span>
            <span className="block truncate text-xs text-gray-500">
              <span className={l.data <= daqui14 ? 'font-semibold text-red-700' : ''}>{dataPT(l.data)}</span>{l.tipoEvento ? ` · ${t.tiposEvento[l.tipoEvento]}` : ''}
            </span>
          </Link>
          <a href={`tel:${l.telefone.replace(/[^\d+]/g, '').replace(/^351(?=\d{9}$)/, '+351')}`} aria-label={tt.ligar_a.replace('{n}', l.nome)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md bg-park-50 px-2.5 text-sm font-semibold text-park-800 hover:bg-park-100">
            <PhoneIcon className="h-4 w-4" aria-hidden />{l.telefone}
          </a>
          <button onClick={() => mudar(l, true)} disabled={!!aFazer} aria-label={tt.remover_a.replace('{n}', l.nome)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-gray-300 px-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            {aFazer === l._id ? <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden /> : <XMarkIcon className="h-4 w-4" aria-hidden />}
            <span className="hidden sm:inline">{aFazer === l._id ? tt.a_remover : tt.remover}</span>
          </button>
        </div>
      ))}
    </Painel>
  )
}

function Painel({ icone: Icone, titulo, n, vazio, ver, extra, aviso, children }: {
  icone: ComponentType<SVGProps<SVGSVGElement>>; titulo: string; n?: number; aviso?: ReactNode; vazio: string; ver?: [string, string]; extra?: ReactNode; children: ReactNode[]
}) {
  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4">
      <h2 className="flex items-center gap-2 font-semibold text-gray-800 mb-2">
        <Icone className="h-5 w-5 text-park-600" />
        <span className="mr-auto">{titulo} ({n ?? '…'})</span>
        {extra}
        {ver && !!n && <Link href={ver[0]} className="text-xs font-normal text-park-700 hover:underline">{ver[1]}</Link>}
      </h2>
      {aviso}
      {children.length === 0 ? <p className="text-sm text-gray-400">{vazio}</p> : <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto overflow-x-hidden px-2 -mx-2">{children}</div>}
    </section>
  )
}
