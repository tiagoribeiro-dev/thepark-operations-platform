'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { normalizarRole } from '@/lib/permissoes'
import type { DadosEmpresa } from '@/lib/crm/clientes'
import { useTextosEnquiry, corFase, dataPT } from '@/app/crm/leads/textos'
import { nomePais } from '@/lib/crm/paises'
import { paraEmpresa } from '../CamposEmpresa'
import FormEmpresa from '../FormEmpresa'

type Pessoa = { _id: string; nome: string; apelido?: string; funcao?: string; email?: string; telefone?: string }
type Dados = {
  empresa: DadosEmpresa
  pessoas: Pessoa[]
  leads: { _id: string; numero: string; nome: string; apelido?: string; fase: string }[]
  bookings: { _id: string; data: string; hora: string; descricao?: string }[]
}

export default function DetalheEmpresa() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { language } = useLanguage()
  const t = translations[language]
  const tl = useTextosEnquiry()
  const isAdmin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState(false)
  const [aEditar, setAEditar] = useState(false)

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/crm/empresas/${id}`).catch(() => null)
    if (!r?.ok) return setErro(true)
    setD(await r.json())
  }, [id])
  useEffect(() => { carregar() }, [carregar])

  const guardar = async (v: DadosEmpresa) => {
    const r = await fetch(`/api/crm/empresas/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
    if (r.ok) { setAEditar(false); await carregar() }
    return r
  }
  const apagar = async () => {
    if (!confirm(t.crm_company_delete_confirm)) return
    const r = await fetch(`/api/crm/empresas/${id}`, { method: 'DELETE' })
    if (r.ok) router.push('/crm/empresas')
    else alert(t.crm_error)
  }

  if (erro || !d) return <p className="text-center text-gray-400 py-12">{erro ? t.crm_company_not_found : t.crm_loading}</p>
  const e = d.empresa

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="text-xs text-gray-500">{t.crm_company}</p>
          <h1 className="text-2xl font-bold text-gray-900">{e.nome}</h1>
        </div>
        {!aEditar && <button onClick={() => setAEditar(true)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">{t.crm_edit}</button>}
        {isAdmin && !aEditar && <button onClick={apagar} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50">{t.crm_delete}</button>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Seccao titulo={t.crm_details}>
            {aEditar ? <FormEmpresa inicial={paraEmpresa(e)} aoGuardar={guardar} aoCancelar={() => setAEditar(false)} /> : (
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
                {[[t.crm_vat, e.nif], [t.crm_email, e.email], [t.crm_address, [e.morada, e.codigoPostal, e.cidade].filter(Boolean).join(', ')], [t.crm_country, nomePais(e.pais, language)]].map(([rotulo, valor]) => (
                  <div key={rotulo}>
                    <dt className="text-xs text-gray-500">{rotulo}</dt>
                    <dd className="text-sm text-gray-900 break-words">{valor || '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Seccao>
          <Seccao titulo={`${t.crm_people} (${d.pessoas.length})`}>
            <ul className="divide-y divide-gray-100 text-sm">
              {d.pessoas.map(p => (
                <li key={p._id} className="py-2 flex flex-wrap items-center gap-x-4">
                  <Link href={`/crm/accounts/${p._id}`} className="font-medium text-park-700 hover:underline">{[p.nome, p.apelido].filter(Boolean).join(' ')}</Link>
                  <span className="text-gray-500 mr-auto">{p.funcao}</span>
                  <span className="text-gray-700">{[p.telefone, p.email].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </Seccao>
        </div>
        <div className="space-y-4">
          <Seccao titulo={`${tl.titulo} (${d.leads.length})`}>
            <ul className="space-y-1 text-sm">
              {d.leads.map(l => (
                <li key={l._id} className="flex items-center justify-between gap-2">
                  <Link href={`/crm/leads/${l._id}`} className="text-park-700 hover:underline">{l.numero}</Link>
                  <span className="text-gray-500 flex-1 truncate">{[l.nome, l.apelido].filter(Boolean).join(' ')}</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corFase(l.fase)}`}>{tl.fases[l.fase]}</span>
                </li>
              ))}
            </ul>
          </Seccao>
          <Seccao titulo={`${t.crm_bookings} (${d.bookings.length})`}>
            <ul className="space-y-1 text-sm">
              {d.bookings.map(b => (
                <li key={b._id} className="flex items-center gap-2">
                  <Link href={`/bookings/${b._id}`} className="text-park-700 hover:underline whitespace-nowrap">{dataPT(b.data)} {b.hora}</Link>
                  <span className="text-gray-500 truncate">{b.descricao}</span>
                </li>
              ))}
            </ul>
          </Seccao>
        </div>
      </div>
    </div>
  )
}

function Seccao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="bg-white rounded-lg border border-gray-200 p-5">
      <h2 className="font-semibold text-gray-800 mb-3">{titulo}</h2>
      {children}
    </section>
  )
}
