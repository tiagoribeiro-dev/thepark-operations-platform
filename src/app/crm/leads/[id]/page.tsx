'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ArrowRightIcon, CheckIcon, ClockIcon, EnvelopeIcon, LockClosedIcon, PhoneIcon, BuildingOffice2Icon, UserIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import { eGestor, podeVer } from '@/lib/permissoes'
import FormCliente, { paraValores as paraValoresConta, type ValoresCliente } from '@/app/crm/accounts/FormCliente'
import { MUDOU } from '../AvisoLeads'
import EnviarLead, { type Funcionario } from '../EnviarLead'
import { nomesResponsaveis, responsaveisDe, soParaVer } from '@/lib/crm/responsaveis'
import FormEnquiry, { paraValores, type ValoresEnquiry } from '../FormEnquiry'
import PainelAtividade, { type Atividade, type Historico } from './PainelAtividade'
import PainelPreReserva from './PainelPreReserva'
import { useTextosEnquiry, ORDEM_FASES, FASES_FECHADAS, estaAtrasada, dataPT, haQuanto, corParada, type TextosEnquiry } from '../textos'

const mostrar = (t: TextosEnquiry, campo: string, v: unknown) => {
  if (v === true) return t.sim
  if (v === false) return t.nao
  if (v == null || v === '' || v === 0) return '—'
  if (campo === 'fase') return t.fases[String(v)] ?? String(v)
  if (campo === 'tipoEvento') return t.tiposEvento[String(v)] ?? String(v)
  if (campo === 'origem') return t.origens[String(v)] ?? String(v)
  if (campo === 'motivoPerda') return t.motivos[String(v)] ?? String(v)
  if (campo === 'tipoCliente') return v === 'B2B' ? t.empresarial : t.particular
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return dataPT(String(v))
  return String(v)
}

const CAMPOS_PESSOA = ['nome', 'apelido', 'tipoCliente'] as const
const CAMPOS_CLIENTE = ['email', 'telefone', 'dataNascimento', 'idioma', 'origem', 'dataPrimeiroContacto', 'dataLimite'] as const
const CAMPOS_PACOTE = ['tipoEvento', 'pessoas', 'dataPretendida', 'horaPretendida', 'pacote', 'formulaBar', 'formulaCatering', 'duracaoSala', 'montagemSala', 'voucher', 'giftcard'] as const

export default function DetalheLead() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const t = useTextosEnquiry()
  const { data: session } = useSession()
  const gestor = eGestor(session?.user?.role)
  const reservas = podeVer(session?.user?.role, session?.user?.permissions, 'bookings')

  const [enquiry, setEnquiry] = useState<any>(null)
  const [atividades, setAtividades] = useState<Atividade[]>([])
  const [historico, setHistorico] = useState<Historico[]>([])
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([])
  const [estado, setEstado] = useState<'a_carregar' | 'ok' | 'erro'>('a_carregar')
  const [aEditar, setAEditar] = useState(false)
  const [conta, setConta] = useState<ValoresCliente | null>(null) // a conta da pessoa, enquanto se preenche
  const [faseEscolhida, setFaseEscolhida] = useState('')
  const [motivo, setMotivo] = useState({ motivoPerda: '', motivoPerdaTexto: '' })
  const [aviso, setAviso] = useState('')
  const [emailsNovos, setEmailsNovos] = useState(0)
  const [aApagar, setAApagar] = useState(false) // a eliminar ou a recuperar

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/crm/enquiries/${id}`)
    if (!r.ok) return setEstado('erro')
    const j = await r.json()
    setEnquiry(j.enquiry)
    setAtividades(j.atividades)
    setHistorico(j.historico)
    setFaseEscolhida(j.enquiry.fase)
    setMotivo({ motivoPerda: j.enquiry.motivoPerda ?? '', motivoPerdaTexto: j.enquiry.motivoPerdaTexto ?? '' })
    setEstado('ok')
    window.dispatchEvent(new Event(MUDOU)) // abrir a lead tira-a dos avisos
  }, [id])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    fetch('/api/employees').then(r => (r.ok ? r.json() : [])).then(setFuncionarios).catch(() => {})
  }, [])

  const atualizar = async (mudancas: Record<string, unknown>) => {
    setAviso('')
    const r = await fetch(`/api/crm/enquiries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mudancas),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) {
      setAviso(j.error === 'obrigatorio' ? t.obrigatorio : t.erro)
      return { erro: j.error ?? 'erro' }
    }
    await carregar()
    return {}
  }

  const guardarEdicao = async (v: ValoresEnquiry) => {
    const r = await atualizar(v)
    if (!r.erro) setAEditar(false)
    return r
  }

  // Criar conta: os dados da pessoa e a empresa onde trabalha. Começa com o que já se sabe dela.
  const abrirConta = async () => {
    setAviso('')
    let c: any = { ...enquiry, empresa: undefined, notas: '' }
    if (enquiry.cliente) {
      const r = await fetch(`/api/crm/clientes/${enquiry.cliente._id}`).catch(() => null)
      if (!r?.ok) return setAviso(t.erro)
      c = (await r.json()).cliente
    }
    const v = paraValoresConta(c)
    setConta({ ...v, tipo: c.tipo === 'B2B' || enquiry.tipoCliente === 'B2B' ? 'B2B' : 'B2C', empresa: v.empresa.nome ? v.empresa : { ...v.empresa, nome: enquiry.empresa ?? '' } })
  }
  const guardarConta = async (v: ValoresCliente) => {
    const r = await fetch(`/api/crm/clientes${enquiry.cliente ? `/${enquiry.cliente._id}` : ''}`, {
      method: enquiry.cliente ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...v, lead: id }),
    }).catch(() => null)
    if (!r?.ok) return { erro: (await r?.json().catch(() => null))?.error ?? 'erro' }
    setConta(null)
    await carregar()
    return {}
  }

  // Eliminar não apaga da base: vai para "Leads apagadas", de onde se recupera
  const apagar = async (recuperar = false) => {
    if (!recuperar && !confirm(t.apagar_confirmar)) return
    setAviso('')
    setAApagar(true)
    const r = await fetch(`/api/crm/enquiries/${id}`, { method: recuperar ? 'POST' : 'DELETE' }).catch(() => null)
    if (r?.ok && !recuperar) return router.push('/crm/leads?vista=apagadas&eliminada=1&atalho=1')
    setAApagar(false)
    if (r?.ok) await carregar()
    else setAviso(t.erro)
  }

  if (estado === 'a_carregar') return <p className="text-center text-gray-400 py-12">{t.a_carregar}</p>
  if (estado === 'erro')
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">{t.nao_encontrada}</p>
        <Link href="/crm/leads" className="text-park-700 hover:underline text-sm">{t.titulo}</Link>
      </div>
    )

  const e = enquiry
  const aVer = !aEditar && !conta && !e.apagada // nenhum formulário aberto (e nada se mexe numa lead apagada)
  const soVer = soParaVer(e, session?.user?.role, session?.user?.id) // B2B grande: os gestores é que mexem
  const empresa = gestor && e.empresa && e.cliente?.empresaId ? <Link href={`/crm/empresas/${e.cliente.empresaId}`} className="text-park-700 hover:underline">{e.empresa}</Link> : e.empresa
  const indiceAtual = ORDEM_FASES.indexOf(e.fase)
  const aberta = !FASES_FECHADAS.includes(e.fase)
  const mexida = e.ultimoMovimento ?? e.updatedAt
  // Por onde a lead passou: New → Contacted → Lost, com quem e quando
  const percurso = historico
    .flatMap(h => h.alteracoes.filter(a => a.campo === 'fase').map(a => ({ de: String(a.de), para: String(a.para), quem: h.utilizador?.nome ?? '', quando: h.createdAt })))
    .reverse()

  return (
    <div className="space-y-3">
      {/* Cabeçalho: quem é, como se contacta e há quanto tempo ninguém mexe */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-xs text-gray-500">{e.numero}{e.tipoEvento ? ` · ${t.tiposEvento[e.tipoEvento]}` : ''}</p>
            <h1 className="text-xl font-bold text-gray-900 break-words">{[e.nome, e.apelido].filter(Boolean).join(' ')}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm mr-auto">
            <span className={`font-semibold px-2.5 py-1 rounded-full ${e.tipoCliente === 'B2B' ? 'bg-indigo-100 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>{e.tipoCliente === 'B2B' ? 'B2B' : 'B2C'}</span>
            {e.criadoPor?.id && e.criadoPor.id !== session?.user?.id && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900"><UserIcon className="h-4 w-4" />{t.enviada_por} <b>{e.criadoPor.nome}</b></span>}
            {e.empresa && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800"><BuildingOffice2Icon className="h-4 w-4" />{empresa}{e.cliente?.funcao && ` · ${e.cliente.funcao}`}</span>}
            {e.telefone && <a href={`tel:${e.telefone}`} className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200"><PhoneIcon className="h-4 w-4" />{e.telefone}</a>}
            {e.email && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 text-gray-700"><EnvelopeIcon className="h-4 w-4" />{e.email}</span>}
            {aberta && (
              <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${corParada(mexida)}`}>
                <ClockIcon className="h-4 w-4" />
                {(Date.now() - +new Date(mexida) < 86_400_000 ? t.mexida : t.parada).replace('{t}', haQuanto(t, mexida))}
              </span>
            )}
            {estaAtrasada(e) && <span className="text-xs font-semibold px-2 py-1 rounded-full bg-red-600 text-white">{t.dataLimite}: {t.overdue}</span>}
          </div>
          {aVer && gestor && <EnviarLead lead={id} equipa={funcionarios} aoEnviar={carregar} enviada={!!e.enviada} atuais={responsaveisDe(e).map(r => r.id)} />}
          {aVer && gestor && (
            <button onClick={abrirConta} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold border border-park-600 text-park-700 rounded-md hover:bg-park-50">
              <UserPlusIcon className="h-4 w-4" />{e.cliente?.empresaId || e.cliente?.nif ? t.editar_conta : t.criar_conta}
            </button>
          )}
          {aVer && reservas && e.booking && (
            <Link href={`/bookings/${e.booking._id}`} className="px-3 py-1.5 text-sm border border-park-300 text-park-700 rounded-md hover:bg-park-50">{t.ver_booking} {e.booking.numero}</Link>
          )}
          {aVer && reservas && !e.booking && (soVer
            ? <button disabled className="px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-md opacity-40">{t.make_booking}</button>
            : <Link href={`/bookings/new?lead=${id}`} className="px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-md hover:bg-park-700">{t.make_booking}</Link>
          )}
          {aVer && <button onClick={() => setAEditar(true)} disabled={soVer} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent">{t.editar}</button>}
          {gestor && aVer && <button onClick={() => apagar()} disabled={aApagar} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50 disabled:opacity-50">{aApagar ? t.a_eliminar : t.apagar}</button>}
        </div>
        {soVer && (
          <p role="status" className="mt-3 flex items-center gap-2 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">
            <LockClosedIcon className="h-4 w-4 shrink-0" />{t.so_ver}
          </p>
        )}
        {e.apagada && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-800">
            <span className="mr-auto">{t.apagada_aviso.replace('{u}', e.apagada.por?.nome || '—').replace('{d}', new Date(e.apagada.em).toLocaleString('pt-PT'))}</span>
            {gestor && (
              <button onClick={() => apagar(true)} disabled={aApagar} className="px-3 py-1.5 font-semibold bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
                {aApagar ? t.a_recuperar : t.recuperar}
              </button>
            )}
          </div>
        )}

        {/* Fases */}
        <div className="flex overflow-x-auto gap-1 mt-3">
          {ORDEM_FASES.map((f, i) => {
            const atual = f === e.fase
            const passada = e.fase !== 'lost' && i < indiceAtual
            const cor = f === faseEscolhida && !atual
              ? 'bg-park-800 text-white'
              : atual
                ? (f === 'lost' ? 'bg-red-600 text-white' : 'bg-park-600 text-white')
                : passada ? 'bg-park-100 text-park-800' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            return (
              <button key={f} onClick={() => setFaseEscolhida(f)} disabled={soVer} aria-current={atual ? 'step' : undefined} className={`flex-1 flex items-center justify-center gap-1 whitespace-nowrap px-3 py-2 text-xs font-semibold first:rounded-l-full last:rounded-r-full ${cor}`}>
                {passada && <CheckIcon className="h-3.5 w-3.5" />}
                {t.fases[f]}
              </button>
            )
          })}
        </div>
        {e.bloqueio?.aceiteEm && !e.booking && (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-green-800 bg-green-50 border border-green-200 rounded-md px-3 py-2">
            <CheckIcon className="h-4 w-4 shrink-0" />{t.pre_aceite.replace('{d}', new Date(e.bloqueio.aceiteEm).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}
          </p>
        )}
        {faseEscolhida !== e.fase && (faseEscolhida === 'slots_blocked' ? (
          <p className="mt-3 text-sm text-amber-800 bg-amber-50 rounded-md px-3 py-2">{t.pre_fase}</p>
        ) : (
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-gray-700 py-1.5">{t.fases[e.fase]} <ArrowRightIcon className="h-4 w-4" /> {t.fases[faseEscolhida]}</span>
            {faseEscolhida === 'lost' && (
              <>
                <label className="block">
                  <span className="block text-xs text-gray-600 mb-1">{t.escolher_motivo}</span>
                  <select value={motivo.motivoPerda} onChange={ev => setMotivo(m => ({ ...m, motivoPerda: ev.target.value }))} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md">
                    <option value="">—</option>
                    {Object.entries(t.motivos).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                  </select>
                </label>
                <label className="block flex-1 min-w-[200px]">
                  <span className="block text-xs text-gray-600 mb-1">{t.motivoPerdaTexto}</span>
                  <input value={motivo.motivoPerdaTexto} onChange={ev => setMotivo(m => ({ ...m, motivoPerdaTexto: ev.target.value }))} maxLength={1000} className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md" />
                </label>
              </>
            )}
            <button
              disabled={faseEscolhida === 'lost' && !motivo.motivoPerda}
              onClick={() => atualizar({ fase: faseEscolhida, ...(faseEscolhida === 'lost' ? motivo : {}) })}
              className="ml-auto px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-40"
            >
              {t.marcar_fase}
            </button>
          </div>
        ))}
        {percurso.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
            <span className="text-gray-400 mr-1">{t.percurso}:</span>
            <span className="px-2 py-0.5 rounded-full bg-gray-100 font-semibold">{t.fases[percurso[0].de] ?? percurso[0].de}</span>
            {percurso.map((p, i) => (
              <span key={i} className="flex items-center gap-1.5" title={`${p.quem} · ${new Date(p.quando).toLocaleString('pt-PT')}`}>
                <ArrowRightIcon className="h-3.5 w-3.5 text-gray-400" />
                <span className={`px-2 py-0.5 rounded-full font-semibold ${p.para === 'lost' ? 'bg-red-100 text-red-800' : 'bg-park-100 text-park-800'}`}>{t.fases[p.para] ?? p.para}</span>
                <span className="text-gray-400">{new Date(p.quando).toLocaleDateString('pt-PT')}{p.quem ? `, ${p.quem}` : ''}</span>
              </span>
            ))}
          </p>
        )}
        {e.fase === 'lost' && e.motivoPerda && (
          <p className="mt-2 text-sm text-red-700">{t.motivoPerda}: {t.motivos[e.motivoPerda]}{e.motivoPerdaTexto ? ` — ${e.motivoPerdaTexto}` : ''}</p>
        )}
      </div>

      {aviso && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{aviso}</p>}

      {conta ? (
        <section className="bg-white rounded-lg border border-gray-200 p-5">
          <FormCliente inicial={conta} aoGuardar={guardarConta} aoCancelar={() => setConta(null)} />
        </section>
      ) : aEditar ? (
        <section className="bg-white rounded-lg border border-gray-200 p-5">
          <FormEnquiry inicial={paraValores(e)} aoGuardar={guardarEdicao} aoCancelar={() => setAEditar(false)} />
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 gap-3 items-start">
          {/* Dados */}
          <section className="xl:col-span-3 bg-white rounded-lg border border-gray-200 p-4 space-y-4">
            <div>
              <h2 className="font-semibold text-gray-800 mb-2">{t.sec_cliente}</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                {CAMPOS_PESSOA.map(k => <Dado key={k} rotulo={t[k]} valor={mostrar(t, k, e[k])} />)}
                <Dado rotulo={t.empresa} valor={empresa || '—'} />
                {(['funcao', 'nif'] as const).map(k => (e.cliente?.[k] ? <Dado key={k} rotulo={t[k]} valor={e.cliente[k]} /> : null))}
                {CAMPOS_CLIENTE.map(k => <Dado key={k} rotulo={t[k]} valor={mostrar(t, k, e[k])} />)}
                <Dado rotulo={t.cliente} valor={e.cliente && gestor ? <Link href={`/crm/accounts/${e.cliente._id}`} className="text-park-700 hover:underline">{[e.cliente.nome, e.cliente.apelido].filter(Boolean).join(' ')}</Link> : e.cliente ? [e.cliente.nome, e.cliente.apelido].filter(Boolean).join(' ') : '—'} />
                <Dado rotulo={t.criadaPor} valor={`${e.criadoPor?.nome || '—'} · ${new Date(e.createdAt).toLocaleDateString('pt-PT')}`} />
                <Dado rotulo={t.responsavel} valor={e.enviada?.todos ? t.todos_func : nomesResponsaveis(e) || '—'} />
                {(['formulario', 'pagina', 'campanha'] as const).map(k => (e.proveniencia?.[k] ? <Dado key={k} rotulo={t[k]} valor={e.proveniencia[k]} /> : null))}
              </dl>
            </div>
            {e.comentario && <TextoLongo rotulo={t.comentario} texto={e.comentario} />}
            {e.notas && <TextoLongo rotulo={t.notas} texto={e.notas} />}
            <div>
              <h2 className="font-semibold text-gray-800 mb-2">{t.sec_pacote}</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                {CAMPOS_PACOTE.map(k => <Dado key={k} rotulo={t[k]} valor={mostrar(t, k, e[k])} />)}
              </dl>
            </div>
          </section>

          <div className="xl:col-span-5 min-w-0">
            <PainelAtividade id={id} lead={e} soVer={soVer} atividades={atividades} historico={historico} funcionarios={funcionarios} aoMudar={carregar} emailsNovos={emailsNovos} />
          </div>

          <div className="lg:col-span-2 xl:col-span-4 space-y-3">
            <PainelPreReserva id={id} lead={e} soVer={soVer} aoMudar={carregar} aoEmail={() => setEmailsNovos(n => n + 1)} />
            <details className="bg-white rounded-lg border border-gray-200 p-4">
              <summary className="font-semibold text-gray-800 cursor-pointer">{t.sec_historico} ({historico.length})</summary>
              {historico.length === 0 ? (
                <p className="text-sm text-gray-400 mt-3">{t.sem_historico}</p>
              ) : (
                <ul className="space-y-3 text-sm mt-3">
                  {historico.map(h => (
                    <li key={h._id} className="border-l-2 border-park-200 pl-3">
                      <p className="text-xs text-gray-500">{new Date(h.createdAt).toLocaleString('pt-PT')}</p>
                      <p className="text-gray-800">{(h.acao === 'criado' ? t.hist_criou : h.acao === 'apagado' ? t.hist_apagou : t.hist_alterou).replace('{u}', h.utilizador?.nome || '—')}</p>
                      {h.alteracoes.map(a => (
                        <p key={a.campo} className="text-xs text-gray-600">
                          <span className="font-medium">{(t[a.campo as keyof TextosEnquiry] as string) ?? a.campo}:</span>{' '}
                          {mostrar(t, a.campo, a.de)} → {mostrar(t, a.campo, a.para)}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </div>
        </div>
      )}
    </div>
  )
}

function Dado({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="border-b border-gray-100 pb-1 min-w-0">
      <dt className="text-xs text-gray-500">{rotulo}</dt>
      <dd className="text-sm text-gray-900 break-words">{valor}</dd>
    </div>
  )
}

function TextoLongo({ rotulo, texto }: { rotulo: string; texto: string }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{rotulo}</p>
      <p className="text-sm text-gray-900 whitespace-pre-wrap break-words bg-gray-50 rounded p-2 mt-1 max-h-48 overflow-y-auto">{texto}</p>
    </div>
  )
}
