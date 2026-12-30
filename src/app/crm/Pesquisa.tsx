'use client'
import Link from '@/app/components/LinkLista'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { useTextosEnquiry, corFase, dataPT } from './leads/textos'

type Resultados = {
  contas: { _id: string; nome: string; apelido?: string; email?: string; telefone?: string; empresa?: { nome?: string } }[]
  leads: { _id: string; numero: string; nome: string; apelido?: string; fase: string; empresa?: string }[]
  reservas: { _id: string; numero: string; nomeCliente: string; data: string; hora: string }[]
}

const TXT = {
  pt: { ph: 'Procurar pessoa, empresa, email, telefone...', contas: 'Contas', leads: 'Leads', reservas: 'Reservas', nada: 'Nada encontrado.' },
  en: { ph: 'Find a person, company, email, phone...', contas: 'Accounts', leads: 'Leads', reservas: 'Bookings', nada: 'Nothing found.' },
}

// Pesquisa de cima do CRM: enquanto se escreve mostra contas, leads e reservas
export default function Pesquisa() {
  const { language } = useLanguage()
  const tt = TXT[language === 'en' ? 'en' : 'pt']
  const t = useTextosEnquiry()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [r, setR] = useState<Resultados | null>(null)

  useEffect(() => {
    if (q.trim().length < 2) return setR(null)
    let atual = true
    const id = setTimeout(() => {
      fetch(`/api/crm/procurar?q=${encodeURIComponent(q.trim())}`).then(x => (x.ok ? x.json() : null)).then(j => atual && setR(j)).catch(() => {})
    }, 250)
    return () => { atual = false; clearTimeout(id) }
  }, [q])

  const fechar = () => { setQ(''); setR(null) }
  const submeter = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) router.push(`/crm/accounts?q=${encodeURIComponent(q.trim())}`)
    fechar()
  }
  const linha = 'block px-4 py-1.5 text-sm hover:bg-park-50 focus:bg-park-50 focus:outline-none'
  const titulo = (n: string) => <p className="px-4 pt-2 pb-1 text-xs font-semibold uppercase text-gray-400">{n}</p>
  const vazio = r && !r.contas.length && !r.leads.length && !r.reservas.length

  return (
    <form onSubmit={submeter} className="relative flex-1 max-w-xl mx-auto" onKeyDown={e => e.key === 'Escape' && fechar()}>
      <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder={tt.ph}
        aria-label={tt.ph}
        className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500 focus:border-park-500"
      />
      {r && (
        <>
          <button type="button" aria-hidden tabIndex={-1} onClick={fechar} className="fixed inset-0 z-30 cursor-default" />
          <div onClick={fechar} className="absolute z-40 left-0 right-0 mt-1 bg-white rounded-md border border-gray-200 shadow-lg max-h-[70vh] overflow-y-auto pb-2">
            {vazio && <p className="px-4 pt-2 text-sm text-gray-400">{tt.nada}</p>}
            {r.contas.length > 0 && titulo(tt.contas)}
            {r.contas.map(c => (
              <Link key={c._id} href={`/crm/accounts/${c._id}`} className={linha}>
                <b className="font-medium text-gray-900">{[c.nome, c.apelido].filter(Boolean).join(' ')}</b>
                <span className="text-gray-500"> {[c.empresa?.nome, c.telefone, c.email].filter(Boolean).map(x => `· ${x}`).join(' ')}</span>
              </Link>
            ))}
            {r.leads.length > 0 && titulo(tt.leads)}
            {r.leads.map(l => (
              <Link key={l._id} href={`/crm/leads/${l._id}`} className={linha}>
                <b className="font-medium text-gray-900">{[l.nome, l.apelido].filter(Boolean).join(' ')}</b>
                <span className="text-gray-500"> · {l.numero}{l.empresa ? ` · ${l.empresa}` : ''} </span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corFase(l.fase)}`}>{t.fases[l.fase]}</span>
              </Link>
            ))}
            {r.reservas.length > 0 && titulo(tt.reservas)}
            {r.reservas.map(b => (
              <Link key={b._id} href={`/bookings/${b._id}`} className={linha}>
                <b className="font-medium text-gray-900">{b.nomeCliente}</b><span className="text-gray-500"> · {dataPT(b.data)} {b.hora} · {b.numero}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </form>
  )
}
