'use client'
import { useEffect, useState } from 'react'
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { StarIcon } from '@heroicons/react/24/solid'
import { foraDoHorario } from '@/lib/permissoes'
import { useTextosBooking } from '../textos'

export type Pessoa = { id: string; nome: string }
export type Contacto = { nome: string; telefone?: string; email?: string; funcao?: string }

const caixa = 'px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
const roda = <span className="h-3.5 w-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" aria-hidden />
const vazio: Contacto = { nome: '', telefone: '', email: '', funcao: '' }

/** Quem acompanha o grupo (pode não ser quem marcou) e outros contactos da reserva. Cada clique guarda logo. */
export default function PainelEquipa({ id, equipa, contactos, aoMudar }: { id: string; equipa: Pessoa[]; contactos: Contacto[]; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [funcionarios, setFuncionarios] = useState<{ id: string; name: string }[]>([])
  const [aGuardar, setAGuardar] = useState('') // id da pessoa, 'juntar' ou 'tirar-N'
  const [novo, setNovo] = useState<Contacto>(vazio)
  const [erro, setErro] = useState('')
  // Só os hosts acompanham grupos
  useEffect(() => { fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then((l: { id: string; name: string; role: string }[]) => setFuncionarios(l.filter(f => !foraDoHorario(f.role)))).catch(() => {}) }, [])

  const guardar = async (qual: string, corpo: Record<string, unknown>) => {
    setAGuardar(qual)
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)
    if (r?.ok) await aoMudar()
    else setErro((await r?.json().catch(() => null))?.error === 'email' ? t.w_email_mau : t.erro)
    setAGuardar('')
    return !!r?.ok
  }
  const esta = (pid: string) => equipa.some(e => e.id === pid)
  const juntar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await guardar('juntar', { contactos: [...contactos, novo] })) setNovo(vazio)
  }
  // Quem já lá está e saiu da lista (ou deixou de ser host) continua a aparecer, para se poder tirar
  const nomes = [...funcionarios.map(f => ({ id: f.id, nome: f.name })), ...equipa.filter(e => !funcionarios.some(f => f.id === e.id))]

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-5">
      <h2 className="font-semibold text-gray-900">{t.sec_equipa}</h2>
      <div>
        <h3 className="text-sm font-medium text-gray-700">{t.equipa}</h3>
        <p className="text-xs text-gray-500 mb-2">{t.eq_nota}</p>
        <div className="flex flex-wrap gap-2">
          {nomes.map(p => (
            <button key={p.id} type="button" disabled={!!aGuardar} aria-pressed={esta(p.id)}
              onClick={() => guardar(p.id, { equipa: esta(p.id) ? equipa.filter(e => e.id !== p.id) : [...equipa, p] })}
              className={`flex items-center gap-1.5 px-3 py-1 text-sm rounded-full border disabled:opacity-60 ${esta(p.id) ? 'bg-park-600 border-park-600 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
              {aGuardar === p.id && roda}{p.nome}
            </button>
          ))}
          {!nomes.length && <span className="text-sm text-gray-400">{t.eq_ninguem}</span>}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700">{t.contactos}</h3>
        <p className="text-xs text-gray-500 mb-2">{t.ct_nota}</p>
        <ul className="divide-y divide-gray-100 text-sm mb-3">
          {contactos.map((c, i) => (
            <li key={i} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900">{c.nome || '—'}{c.funcao ? <span className="font-normal text-gray-500"> · {c.funcao}</span> : null}</p>
                <p className="text-gray-600 truncate">{[c.telefone, c.email].filter(Boolean).join(' · ')}</p>
              </div>
              <button type="button" disabled={!!aGuardar} title={t.ct_tirar} aria-label={t.ct_tirar}
                onClick={() => guardar(`tirar-${i}`, { contactos: contactos.filter((_, j) => j !== i) })}
                className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-60">
                {aGuardar === `tirar-${i}` ? roda : <XMarkIcon className="h-4 w-4" />}
              </button>
            </li>
          ))}
          {!contactos.length && <li className="py-1 text-gray-400">{t.ct_nenhum}</li>}
        </ul>
        <form onSubmit={juntar} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input className={caixa} placeholder={t.ct_nome} value={novo.nome} maxLength={100} onChange={e => setNovo({ ...novo, nome: e.target.value })} />
          <input className={caixa} placeholder={t.ct_funcao} value={novo.funcao} maxLength={60} onChange={e => setNovo({ ...novo, funcao: e.target.value })} />
          <input className={caixa} placeholder={t.ct_telefone} type="tel" value={novo.telefone} maxLength={30} onChange={e => setNovo({ ...novo, telefone: e.target.value })} />
          <input className={caixa} placeholder={t.emailCliente} type="email" value={novo.email} maxLength={200} onChange={e => setNovo({ ...novo, email: e.target.value })} />
          <button type="submit" disabled={!!aGuardar || ![novo.nome, novo.telefone, novo.email].join('').trim()}
            className="sm:col-span-2 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-park-600 text-white hover:bg-park-700 disabled:opacity-50">
            {aGuardar === 'juntar' ? <>{roda}{t.ct_a_juntar}</> : <><PlusIcon className="h-4 w-4" />{t.ct_juntar}</>}
          </button>
        </form>
      </div>
      {erro && <p className="text-sm text-rose-600">{erro}</p>}
    </section>
  )
}

export type Inquerito = { enviadoEm?: string; nota?: number; comentario?: string }

/** O que o cliente respondeu ao inquérito de satisfação (vai por email 1 hora depois da visita). */
export function PainelInquerito({ id, inquerito, tarefasAbertas, aoMudar }: { id: string; inquerito: Inquerito; tarefasAbertas: number; aoMudar: () => Promise<void> }) {
  const t = useTextosBooking()
  const [aGuardar, setAGuardar] = useState(false)
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')
  const enviar = async () => {
    setAEnviar(true)
    setErro('')
    const r = await fetch(`/api/crm/bookings/${id}/inquerito`, { method: 'POST' }).catch(() => null)
    if (r?.ok) await aoMudar()
    else setErro(t.iq_erro)
    setAEnviar(false)
  }
  const fechar = async () => {
    setAGuardar(true)
    await fetch('/api/crm/tarefas', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id }) }).catch(() => null)
    await aoMudar()
    setAGuardar(false)
  }
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-3">
      <h2 className="font-semibold text-gray-900">{t.iq_titulo}</h2>
      {inquerito.nota ? (
        <>
          <div className="flex items-center gap-1" aria-label={`${inquerito.nota}/5`}>
            {[1, 2, 3, 4, 5].map(n => <StarIcon key={n} className={`h-6 w-6 ${n <= inquerito.nota! ? 'text-amber-400' : 'text-gray-200'}`} />)}
            <span className="ml-2 text-sm font-semibold text-gray-900">{inquerito.nota}/5</span>
          </div>
          <p className="text-sm text-gray-700 whitespace-pre-wrap">{inquerito.comentario || t.iq_sem_comentario}</p>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-gray-500">
            {inquerito.enviadoEm ? t.iq_sem_resposta.replace('{d}', new Date(inquerito.enviadoEm).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })) : t.iq_por_enviar}
          </p>
          <button type="button" onClick={enviar} disabled={aEnviar} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            {aEnviar && roda}{aEnviar ? t.iq_a_enviar : t.iq_enviar}
          </button>
        </div>
      )}
      {erro && <p className="text-sm text-rose-600">{erro}</p>}
      {tarefasAbertas > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-3 py-2">
          <p className="flex-1 text-sm text-amber-800">{t.iq_tarefa}</p>
          <button type="button" onClick={fechar} disabled={aGuardar} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-full bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-60">
            {aGuardar && roda}{aGuardar ? t.iq_a_fechar : t.iq_falado}
          </button>
        </div>
      )}
    </section>
  )
}
