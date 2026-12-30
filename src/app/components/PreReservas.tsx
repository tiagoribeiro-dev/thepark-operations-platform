'use client'
import Link from '@/app/components/LinkLista'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { CheckCircleIcon, ClockIcon, LockOpenIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor, podeVer } from '@/lib/permissoes'
import { CAMPOS, camposDoGrupo, duracao, hhmm, minutos } from '@/lib/crm/campos'
import type { PreReserva } from '@/lib/crm/disponibilidade'
import { dia } from '@/lib/excel'
import BotaoExcel from './BotaoExcel'

const TXT = {
  pt: {
    titulo: 'Pré-reservas', espera: 'À espera do cliente', aceite: 'Aceites pelo cliente', acabou: 'Prazo acabado', espera_nota: 'Horas bloqueadas até ao fim do prazo', aceite_nota: 'Horas bloqueadas: falta fazer a reserva', acabou_nota: 'As horas já estão livres outra vez',
    dia: 'Dia', hora: 'Hora', cliente: 'Cliente', pessoas: 'Pessoas', campos: 'Campos', estado: 'Estado', prazo: 'Prazo', quem: 'Feita por', todos: 'Todos', algum: '{n} de 3', vazio: 'Não há pré-reservas.', aCarregar: 'A carregar...', erro: 'Não foi possível carregar. Atualize a página.',
    um: { espera: 'À espera', aceite: 'Aceite', acabou: 'Prazo acabado' },
  },
  en: {
    titulo: 'Pre-bookings', espera: 'Waiting for the customer', aceite: 'Accepted by the customer', acabou: 'Expired', espera_nota: 'Times are blocked until the deadline', aceite_nota: 'Times are blocked: the booking still has to be made', acabou_nota: 'The times are free again',
    dia: 'Date', hora: 'Time', cliente: 'Customer', pessoas: 'People', campos: 'Arenas', estado: 'Status', prazo: 'Deadline', quem: 'Made by', todos: 'All', algum: '{n} of 3', vazio: 'There are no pre-bookings.', aCarregar: 'Loading...', erro: 'Could not load. Refresh the page.',
    um: { espera: 'Waiting', aceite: 'Accepted', acabou: 'Expired' },
  },
}
const ESTADOS = [
  ['espera', ClockIcon, 'bg-amber-100 text-amber-900'],
  ['aceite', CheckCircleIcon, 'bg-green-100 text-green-900'],
  ['acabou', LockOpenIcon, 'bg-gray-100 text-gray-700'],
] as const

/** As pré-reservas de hoje em diante: quantas e quais. Carregar numa abre a lead (para quem a pode ver). */
export default function PreReservas() {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const eu = useSession().data?.user
  const abre = eGestor(eu?.role) && podeVer(eu?.role, eu?.permissions, 'crm')
  const [lista, setLista] = useState<PreReserva[] | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    fetch('/api/crm/pre-reservas').then(r => (r.ok ? r.json() : Promise.reject())).then(setLista).catch(() => setErro(true))
  }, [])

  if (erro) return <p role="alert" className="p-6 text-center text-red-700">{t.erro}</p>
  if (!lista) return <p className="p-6 text-center text-gray-400">{t.aCarregar}</p>
  const horas = (p: PreReserva) => `${p.hora}–${hhmm(minutos(p.hora) + duracao(p))}`
  const campos = (p: PreReserva) => ((p.campos?.length || camposDoGrupo(p.pessoas).campos) === CAMPOS ? t.todos : p.campos?.length ? p.campos.join(', ') : t.algum.replace('{n}', String(camposDoGrupo(p.pessoas).campos)))
  const nomeDe = (p: PreReserva) => [p.nome, p.empresa].filter(Boolean).join(' · ')
  const cabecas = [t.dia, t.hora, t.cliente, t.pessoas, t.campos, t.estado, t.prazo, t.quem]
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><BotaoExcel nome={t.titulo} tabela={() => [cabecas, ...lista.map(p => [p.data, horas(p), nomeDe(p), p.pessoas, campos(p), t.um[p.estado], p.estado === 'aceite' ? '' : dia(p.ate), p.quem])]} /></div>
      <div className="grid sm:grid-cols-3 gap-3">
        {ESTADOS.map(([e, Icone, cor]) => (
          <div key={e} className="bg-white rounded-lg border border-gray-200 p-4 flex items-center gap-3">
            <span className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center ${cor}`}><Icone className="h-6 w-6" /></span>
            <div>
              <p className="text-sm text-gray-600">{t[e]}</p>
              <p className="text-2xl font-bold text-gray-900">{lista.filter(p => p.estado === e).length}</p>
              <p className="text-xs text-gray-500">{t[`${e}_nota`]}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        {lista.length === 0 ? <p className="p-6 text-center text-gray-500">{t.vazio}</p> : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>{cabecas.map(x => <th key={x} className="px-4 py-2">{x}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lista.map(p => {
                const nome = nomeDe(p)
                return (
                  <tr key={p.lead} className={p.estado === 'acabou' ? 'text-gray-500' : 'text-gray-900'}>
                    <td className="px-4 py-2 whitespace-nowrap font-semibold first-letter:uppercase">{new Date(`${p.data}T12:00:00`).toLocaleDateString(language === 'en' ? 'en-GB' : 'pt-PT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{horas(p)}</td>
                    <td className="px-4 py-2">{abre ? <Link href={`/crm/leads/${p.lead}`} className="font-medium text-park-700 hover:underline">{nome}</Link> : nome}</td>
                    <td className="px-4 py-2">{p.pessoas}</td>
                    <td className="px-4 py-2">{campos(p)}</td>
                    <td className="px-4 py-2"><span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${ESTADOS.find(x => x[0] === p.estado)![2]}`}>{t.um[p.estado]}</span></td>
                    <td className="px-4 py-2 whitespace-nowrap">{p.estado === 'aceite' ? '—' : new Date(p.ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                    <td className="px-4 py-2">{p.quem}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
