'use client'
import Link from '@/app/components/LinkLista'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { BellAlertIcon } from '@heroicons/react/24/outline'
import { eGestor } from '@/lib/permissoes'
import { nomesResponsaveis, responsaveisDe } from '@/lib/crm/responsaveis'
import EnviarLead, { type Funcionario } from './EnviarLead'
import EtiquetaTipo from './EtiquetaTipo'
import { useTextosEnquiry, haQuanto } from './textos'

type Aviso = { _id: string; nome: string; apelido?: string; empresa?: string; tipoCliente?: string; tipoEvento?: string; createdAt: string; criadoPor?: { id?: string; nome?: string }; responsavel?: { id?: string; nome?: string }; outrosResponsaveis?: { id: string; nome: string }[]; enviada?: { todos?: boolean; por?: { nome?: string }; em?: string } }

export const MUDOU = 'avisos-leads' // a etiqueta do menu volta a contar

/** No cimo das leads: as que os funcionários registaram (para os admins e managers), ou as que enviaram a quem está a ver. */
export default function AvisoLeads({ aoEnviar }: { aoEnviar: () => void }) {
  const t = useTextosEnquiry()
  const { data: session } = useSession()
  const gestor = eGestor(session?.user?.role)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [equipa, setEquipa] = useState<Funcionario[]>([])
  const [todos, setTodos] = useState(false) // com muitas, só as 5 primeiras, para a lista não ficar lá em baixo
  const [enviadas, setEnviadas] = useState<Record<string, string>>({}) // lead -> a quem foi

  useEffect(() => { fetch('/api/crm/avisos').then(r => (r.ok ? r.json() : [])).then(setAvisos).catch(() => {}) }, [])
  const ha = avisos.length > 0
  useEffect(() => {
    if (gestor && ha) fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setEquipa).catch(() => {})
  }, [gestor, ha])

  const verTodas = async () => {
    const r = await fetch('/api/crm/avisos', { method: 'PATCH' }).catch(() => null)
    if (!r?.ok) return
    setAvisos([])
    window.dispatchEvent(new Event(MUDOU))
  }

  if (!ha) return null
  return (
    <section role="status" className="mb-3 bg-amber-50 border border-amber-300 rounded-lg p-4">
      <div className="flex flex-wrap items-center gap-2">
        <BellAlertIcon className="h-5 w-5 text-amber-700" />
        <h2 className="font-semibold text-amber-900 mr-auto">{(gestor ? (avisos.length === 1 ? t.aviso_gestor_1 : t.aviso_gestor) : avisos.length === 1 ? t.aviso_func_1 : t.aviso_func).replace('{n}', String(avisos.length))}</h2>
        <button type="button" onClick={verTodas} className="text-sm text-amber-900 hover:underline">{t.aviso_vistas}</button>
      </div>
      <ul className="mt-3 space-y-2">
        {avisos.slice(0, todos ? undefined : 5).map(a => {
          // Os admins veem quem a registou; o funcionário vê quem lha enviou
          const registada = gestor && a.criadoPor?.id
          const destino = enviadas[a._id] ?? (gestor && a.enviada ? (a.enviada.todos ? t.todos_func : nomesResponsaveis(a)) : '')
          return (
            <li key={a._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white border border-amber-200 rounded-md px-4 py-3">
              <div className="min-w-0 mr-auto">
                <p className="text-sm">{t.enviada_por} <b className="text-gray-900">{(registada ? '' : a.enviada?.por?.nome) || a.criadoPor?.nome || '—'}</b> <span className="text-gray-500">· {t.ha.replace('{t}', haQuanto(t, registada ? a.createdAt : a.enviada?.em ?? a.createdAt))}</span></p>
                <p className="text-sm text-gray-600 mt-0.5">
                  <EtiquetaTipo lead={a} className="mr-1.5" />
                  {[[a.nome, a.apelido].filter(Boolean).join(' '), a.empresa, t.tiposEvento[a.tipoEvento ?? '']].filter(Boolean).join(' · ')}
                </p>
              </div>
              {destino && <span className="text-sm font-semibold text-green-800">{t.enviada_a.replace('{n}', destino)}</span>}
              <Link href={`/crm/leads/${a._id}`} className="px-3 py-1.5 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700">{t.abrir}</Link>
              {gestor && <EnviarLead lead={a._id} equipa={equipa} atuais={a.enviada ? responsaveisDe(a).map(r => r.id) : []} aoEnviar={nome => { setEnviadas(x => ({ ...x, [a._id]: nome })); window.dispatchEvent(new Event(MUDOU)); aoEnviar() }} />}
            </li>
          )
        })}
      </ul>
      {!todos && avisos.length > 5 && <button type="button" onClick={() => setTodos(true)} className="mt-3 text-sm font-semibold text-amber-900 hover:underline">{t.aviso_mais.replace('{n}', String(avisos.length))}</button>}
    </section>
  )
}
