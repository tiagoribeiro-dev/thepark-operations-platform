'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { BuildingOffice2Icon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { normalizarRole } from '@/lib/permissoes'
import { nomeOrigem, mensagemErro } from '@/app/crm/textos'
import { useTextosEnquiry, corFase, dataPT } from '@/app/crm/leads/textos'
import FormCliente, { paraValores, type ValoresCliente } from '../FormCliente'
import EmpresaDaPessoa from './EmpresaDaPessoa'

type T = (typeof translations)['pt']
type Historico = { _id: string; acao: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[]; createdAt: string }
type Visita = { _id: string; data: string; tipo: string }

const rotuloCampo = (t: T, campo: string) =>
  ({
    tipo: t.crm_type, nome: t.crm_first_name, apelido: t.crm_last_name, email: t.crm_email, telefone: t.crm_phone,
    dataNascimento: t.crm_dob, cidade: t.crm_city, idioma: t.crm_language, notas: t.crm_notes,
    aceitaMarketing: `${t.crm_marketing} · ${t.crm_mk_email}`, aceitaSms: `${t.crm_marketing} · ${t.crm_mk_sms}`,
    aceitaWhatsapp: `${t.crm_marketing} · ${t.crm_mk_whatsapp}`, naoContactar: t.crm_mk_blocked,
    nif: t.crm_vat, morada: t.crm_address, codigoPostal: t.crm_postcode, funcao: t.crm_role,
    'empresa.nome': t.crm_company_name, 'empresa.nif': t.crm_company_vat, 'empresa.email': t.crm_company_email,
    'empresa.morada': t.crm_company_address, 'empresa.cidade': `${t.crm_company} · ${t.crm_city}`, 'empresa.codigoPostal': t.crm_postcode, 'empresa.pais': t.crm_country,
  } as Record<string, string>)[campo] ?? campo

const IDIOMAS: Record<string, string> = { pt: 'Português', en: 'English', es: 'Español', fr: 'Français', nl: 'Nederlands' }
const mostrar = (t: T, v: unknown) => (v === true ? t.crm_yes : v === false ? t.crm_no : v == null || v === '' ? '—' : String(v))

type Prova = { canal: string; aceita: boolean; em: string; origem: string; texto?: string; por?: { nome?: string } }

/** Marketing por canal: o estado de cada um e a prova (quando, de onde, o texto que a pessoa viu). */
function Consentimentos({ cliente, t }: { cliente: any; t: T }) {
  const provas: Prova[] = [...(cliente.consentimentos ?? [])].reverse() // a mais recente primeiro
  const ultima = (canal: string) => provas.find(p => p.canal === canal)
  const como = (p: Prova) =>
    [
      new Date(p.em).toLocaleString('pt-PT'),
      p.origem === 'site' ? t.crm_mk_site : p.origem === 'checkin' ? t.crm_mk_checkin : p.origem === 'email' ? t.crm_mk_link_email : p.origem === 'importacao' ? t.crm_mk_import : t.crm_mk_manual.replace('{u}', p.por?.nome || '—'),
      p.texto && `«${p.texto}»`,
    ].filter(Boolean).join(' · ')
  const canais = [['email', 'aceitaMarketing', t.crm_mk_email], ['sms', 'aceitaSms', t.crm_mk_sms], ['whatsapp', 'aceitaWhatsapp', t.crm_mk_whatsapp]] as const
  const bloqueio = ultima('nao_contactar')
  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      <p className="text-xs text-gray-500 mb-2">{t.crm_marketing}</p>
      {cliente.naoContactar && (
        <p className="mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {t.crm_mk_blocked}{bloqueio && ` · ${como(bloqueio)}`}
        </p>
      )}
      <ul className="space-y-1 text-sm text-gray-900">
        {canais.map(([canal, campo, nome]) => {
          const p = ultima(canal)
          return (
            <li key={canal}>
              <span className="font-medium">{nome}:</span> {cliente[campo] ? t.crm_mk_yes : t.crm_mk_no}
              <span className="text-gray-500">{p ? ` · ${como(p)}` : cliente[campo] ? ` · ${t.crm_mk_no_proof}` : ''}</span>
            </li>
          )
        })}
      </ul>
      {provas.length > 0 && (
        <details className="mt-2 text-xs text-gray-600">
          <summary className="cursor-pointer">{t.crm_mk_history} ({provas.length})</summary>
          <ul className="mt-1 space-y-1">
            {provas.map((p, i) => (
              <li key={i}>
                {p.canal === 'nao_contactar'
                  ? p.aceita ? t.crm_mk_blocked : t.crm_mk_unblocked
                  : `${canais.find(c => c[0] === p.canal)?.[2] ?? p.canal}: ${p.aceita ? t.crm_mk_gave : t.crm_mk_withdrew}`}
                {' · '}{como(p)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export default function DetalheCliente() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { language } = useLanguage()
  const t = translations[language]
  const { data: session } = useSession()
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'

  const [cliente, setCliente] = useState<any>(null)
  const [historico, setHistorico] = useState<Historico[]>([])
  const [visitas, setVisitas] = useState<Visita[]>([])
  const [leads, setLeads] = useState<{ _id: string; numero: string; fase: string; tipoEvento?: string; createdAt: string }[]>([])
  const [reservas, setReservas] = useState<{ _id: string; numero: string; data: string; hora: string; descricao?: string }[]>([])
  const tl = useTextosEnquiry()
  const [estado, setEstado] = useState<'a_carregar' | 'ok' | 'erro'>('a_carregar')
  const [erroTexto, setErroTexto] = useState('')
  const [aEditar, setAEditar] = useState(false)
  const [aExportar, setAExportar] = useState(false)
  const [aAnonimizar, setAAnonimizar] = useState(false)

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/crm/clientes/${id}`)
    const j = await r.json().catch(() => ({}))
    if (!r.ok) {
      setErroTexto(mensagemErro(t, j.error))
      return setEstado('erro')
    }
    setCliente(j.cliente)
    setHistorico(j.historico)
    setVisitas(j.visitas)
    setLeads(j.leads)
    setReservas(j.bookings)
    setEstado('ok')
  }, [id, t])

  useEffect(() => { carregar() }, [carregar])

  const guardar = async (v: ValoresCliente) => {
    const r = await fetch(`/api/crm/clientes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error }
    setAEditar(false)
    await carregar()
    return {}
  }

  const apagar = async () => {
    if (!confirm(t.crm_delete_confirm)) return
    const r = await fetch(`/api/crm/clientes/${id}`, { method: 'DELETE' })
    if (r.ok) router.push('/crm/accounts')
    else alert(t.crm_error)
  }

  // RGPD: o ficheiro com tudo o que temos da pessoa (fica no histórico quem o tirou)
  const exportar = async () => {
    setAExportar(true)
    try {
      const r = await fetch(`/api/crm/clientes/${id}?exportar=1`)
      if (!r.ok) throw new Error()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await r.blob())
      a.download = `dados-${id}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      await carregar()
    } catch {
      alert(t.crm_error)
    } finally {
      setAExportar(false)
    }
  }

  const anonimizar = async () => {
    if (!confirm(t.crm_anon_confirm)) return
    setAAnonimizar(true)
    const r = await fetch(`/api/crm/clientes/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'anonimizar' }) })
    if (r.ok) await carregar()
    else alert(t.crm_error)
    setAAnonimizar(false)
  }

  if (estado === 'a_carregar') return <p className="text-center text-gray-400 py-12">{t.crm_loading}</p>
  if (estado === 'erro')
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">{erroTexto}</p>
        <Link href="/crm/accounts" className="text-park-700 hover:underline text-sm">{t.crm_nav_clients}</Link>
      </div>
    )

  const nomeCompleto = [cliente.nome, cliente.apelido].filter(Boolean).join(' ')
  // Tudo o que temos da pessoa (a empresa vem à parte, em EmpresaDaPessoa)
  const detalhes: [string, unknown][] = [
    [t.crm_first_name, cliente.nome],
    [t.crm_last_name, cliente.apelido],
    [t.crm_type, cliente.tipo === 'B2B' ? t.crm_type_b2b : t.crm_type_b2c],
    [t.crm_email, cliente.email],
    [t.crm_phone, cliente.telefone],
    [t.crm_vat, cliente.nif],
    [t.crm_address, cliente.morada],
    [t.crm_postcode, cliente.codigoPostal],
    [t.crm_city, cliente.cidade],
    [t.crm_dob, cliente.dataNascimento ? dataPT(cliente.dataNascimento) : ''],
    [t.crm_language, IDIOMAS[cliente.idioma] ?? cliente.idioma],
    [t.crm_col_source, nomeOrigem(t, cliente.origem)],
    [t.crm_last_visit, cliente.ultimaVisita ? new Date(cliente.ultimaVisita).toLocaleDateString('pt-PT') : ''],
    [t.crm_col_created, new Date(cliente.createdAt).toLocaleString('pt-PT')],
    [t.crm_created_by, cliente.criadoPor?.nome],
  ]
  const empresa = cliente.empresa
  const anonimizada = cliente.anonimizado

  return (
    <div className="space-y-4">
      {/* Cabeçalho do registo */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="text-xs text-gray-500">{t.crm_nav_clients}</p>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            {nomeCompleto}
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${cliente.tipo === 'B2B' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>
              {cliente.tipo === 'B2B' ? t.crm_type_b2b : t.crm_type_b2c}
            </span>
          </h1>
          {empresa?.nome && (
            <p className="mt-0.5 flex items-center gap-1 text-sm text-gray-700">
              <BuildingOffice2Icon className="h-4 w-4" />
              {cliente.empresaId ? <Link href={`/crm/empresas/${cliente.empresaId}`} className="font-semibold text-park-700 hover:underline">{empresa.nome}</Link> : <b>{empresa.nome}</b>}
              {cliente.funcao && ` · ${cliente.funcao}`}
            </p>
          )}
        </div>
        {!aEditar && (
          <button onClick={exportar} disabled={aExportar} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-60 disabled:cursor-wait">
            {aExportar ? t.crm_exporting : t.crm_export}
          </button>
        )}
        {!aEditar && !anonimizada && (
          <button onClick={() => setAEditar(true)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">
            {t.crm_edit}
          </button>
        )}
        {isAdmin && !aEditar && !anonimizada && (
          <button onClick={anonimizar} disabled={aAnonimizar} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50 disabled:opacity-60 disabled:cursor-wait">
            {aAnonimizar ? t.crm_anonymizing : t.crm_anonymize}
          </button>
        )}
        {isAdmin && !aEditar && (
          <button onClick={apagar} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50">
            {t.crm_delete}
          </button>
        )}
      </div>
      {anonimizada && (
        <p role="status" className="rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-sm text-gray-800">
          {t.crm_anon_done.replace('{d}', new Date(anonimizada.em).toLocaleDateString('pt-PT')).replace('{u}', anonimizada.por?.nome || '—')}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Detalhes / edição */}
        <section className="lg:col-span-2 bg-white rounded-lg border border-gray-200 p-5">
          <h2 className="font-semibold text-gray-800 mb-4">{t.crm_details}</h2>
          {aEditar ? (
            <FormCliente inicial={paraValores(cliente)} aoGuardar={guardar} aoCancelar={() => setAEditar(false)} />
          ) : (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                {detalhes.map(([rotulo, valor]) => (
                  <div key={rotulo} className="border-b border-gray-100 pb-2">
                    <dt className="text-xs text-gray-500">{rotulo}</dt>
                    <dd className="text-sm text-gray-900 break-words">{mostrar(t, valor)}</dd>
                  </div>
                ))}
              </dl>
              {cliente.notas && (
                <div className="mt-4">
                  <p className="text-xs text-gray-500">{t.crm_notes}</p>
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">{cliente.notas}</p>
                </div>
              )}
              <Consentimentos cliente={cliente} t={t} />
              {!anonimizada && <EmpresaDaPessoa cliente={cliente} aoMudar={carregar} />}
            </>
          )}
        </section>

        <div className="space-y-4">
          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{tl.titulo} ({leads.length})</h2>
            <ul className="space-y-1 text-sm">
              {leads.map(l => (
                <li key={l._id} className="flex items-center justify-between gap-2">
                  <Link href={`/crm/leads/${l._id}`} className="text-park-700 hover:underline">{l.numero}</Link>
                  <span className="text-gray-500 flex-1 truncate">{tl.tiposEvento[l.tipoEvento ?? ''] ?? ''}</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corFase(l.fase)}`}>{tl.fases[l.fase]}</span>
                </li>
              ))}
            </ul>
            <h2 className="font-semibold text-gray-800 mt-4 mb-3">{t.crm_bookings} ({reservas.length})</h2>
            <ul className="space-y-1 text-sm">
              {reservas.map(b => (
                <li key={b._id} className="flex items-center justify-between gap-2">
                  <Link href={`/bookings/${b._id}`} className="text-park-700 hover:underline whitespace-nowrap">{dataPT(b.data)} {b.hora}</Link>
                  <span className="text-gray-500 flex-1 truncate">{b.descricao}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Visitas */}
          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{t.crm_visits} ({visitas.length})</h2>
            {visitas.length === 0 ? (
              <p className="text-sm text-gray-400">{t.crm_no_visits}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {visitas.map(v => (
                  <li key={v._id} className="flex justify-between">
                    <span>{v.data}</span>
                    <span className="text-gray-500">{v.tipo}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Histórico */}
          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{t.crm_history}</h2>
            {historico.length === 0 ? (
              <p className="text-sm text-gray-400">{t.crm_no_history}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {historico.map(h => {
                  const u = h.utilizador?.nome || '—'
                  return (
                    <li key={h._id} className="border-l-2 border-park-200 pl-3">
                      <p className="text-xs text-gray-500">{new Date(h.createdAt).toLocaleString('pt-PT')}</p>
                      <p className="text-gray-800">
                        {({ criado: t.crm_hist_created, apagado: t.crm_hist_deleted, exportado: t.crm_hist_exported, anonimizado: t.crm_hist_anonymized } as Record<string, string>)[h.acao]?.replace('{u}', u) ?? t.crm_hist_changed.replace('{u}', u)}
                      </p>
                      {h.alteracoes.map(a => (
                        <p key={a.campo} className="text-xs text-gray-600">
                          <span className="font-medium">{rotuloCampo(t, a.campo)}:</span> {mostrar(t, a.de)} → {mostrar(t, a.para)}
                        </p>
                      ))}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
