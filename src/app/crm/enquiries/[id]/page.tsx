'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { CheckIcon, PhoneIcon, ClipboardDocumentListIcon, PencilSquareIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import { normalizarRole } from '@/lib/permissoes'
import FormEnquiry, { paraValores, type ValoresEnquiry } from '../FormEnquiry'
import PainelEmails from './PainelEmails'
import { useTextosEnquiry, ORDEM_FASES, corFase, estaAtrasada, dataPT, hoje, type TextosEnquiry } from '../textos'

type Atividade = { _id: string; tipo: string; assunto: string; descricao?: string; dataLimite?: string; concluida: boolean; utilizador?: { nome?: string }; createdAt: string }
type Historico = { _id: string; acao: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[]; createdAt: string }
type Funcionario = { id: string; name: string }

const mostrar = (t: TextosEnquiry, campo: string, v: unknown) => {
  if (v === true) return t.sim
  if (v === false) return t.nao
  if (v == null || v === '' || v === 0) return '—'
  if (campo === 'fase') return t.fases[String(v)] ?? String(v)
  if (campo === 'tipoEvento') return t.tiposEvento[String(v)] ?? String(v)
  if (campo === 'origem') return t.origens[String(v)] ?? String(v)
  if (campo === 'motivoPerda') return t.motivos[String(v)] ?? String(v)
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return dataPT(String(v))
  return String(v)
}

export default function DetalheEnquiry() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const t = useTextosEnquiry()
  const { data: session } = useSession()
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'

  const [enquiry, setEnquiry] = useState<any>(null)
  const [atividades, setAtividades] = useState<Atividade[]>([])
  const [historico, setHistorico] = useState<Historico[]>([])
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([])
  const [estado, setEstado] = useState<'a_carregar' | 'ok' | 'erro'>('a_carregar')
  const [aEditar, setAEditar] = useState(false)
  const [faseEscolhida, setFaseEscolhida] = useState('')
  const [motivo, setMotivo] = useState({ motivoPerda: '', motivoPerdaTexto: '' })
  const [aviso, setAviso] = useState('')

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

  // Make Booking: cria a Booking com os dados da Enquiry e abre-a
  const fazerBooking = async () => {
    setAviso('')
    if (!enquiry?.dataPretendida || !enquiry?.horaPretendida) return setAviso(t.make_booking_falta)
    if (!confirm(t.make_booking_confirmar)) return
    const r = await fetch('/api/crm/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enquiryId: id }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return setAviso(j.error === 'data_hora' ? t.make_booking_falta : t.erro)
    router.push(`/crm/bookings/${j._id}`)
  }

  const apagar = async () => {
    if (!confirm(t.apagar_confirmar)) return
    const r = await fetch(`/api/crm/enquiries/${id}`, { method: 'DELETE' })
    if (r.ok) router.push('/crm/enquiries')
    else setAviso(t.erro)
  }

  if (estado === 'a_carregar') return <p className="text-center text-gray-400 py-12">{t.a_carregar}</p>
  if (estado === 'erro')
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">{t.nao_encontrada}</p>
        <Link href="/crm/enquiries" className="text-park-700 hover:underline text-sm">{t.titulo}</Link>
      </div>
    )

  const e = enquiry
  const indiceAtual = ORDEM_FASES.indexOf(e.fase)
  const destaques: [string, string][] = [
    [t.pacote, mostrar(t, 'pacote', e.pacote)],
    [t.dataPretendida, mostrar(t, 'dataPretendida', e.dataPretendida)],
    [t.horaPretendida, mostrar(t, 'horaPretendida', e.horaPretendida)],
    [t.nome, mostrar(t, 'nome', e.nome)],
    [t.apelido, mostrar(t, 'apelido', e.apelido)],
  ]

  const secaoCliente: [string, string][] = [
    [t.col_numero, e.numero],
    [t.col_titulo, e.titulo],
    [t.nome, e.nome], [t.apelido, e.apelido],
    [t.email, e.email], [t.telefone, e.telefone],
    [t.tipoCliente, e.tipoCliente], [t.empresa, e.empresa],
    [t.idioma, e.idioma], [t.origem, 'origem'],
    [t.dataPrimeiroContacto, 'dataPrimeiroContacto'], [t.dataLimite, 'dataLimite'],
  ]
  const valor = (k: string, cru: unknown) =>
    ['origem', 'dataPrimeiroContacto', 'dataLimite'].includes(String(cru)) ? mostrar(t, String(cru), e[String(cru)]) : mostrar(t, k, cru)

  const camposPacote = ['tipoEvento', 'pessoas', 'dataPretendida', 'horaPretendida', 'pacote', 'formulaBar', 'catering', 'formulaCatering', 'nachos', 'boloProprio', 'salaReunioes', 'duracaoSala', 'montagemSala']

  return (
    <div className="space-y-4">
      {/* Cabeçalho */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="mr-auto min-w-0">
            <p className="text-xs text-gray-500">Enquiry</p>
            <h1 className="text-xl font-bold text-gray-900 break-words">
              {e.numero}
              {estaAtrasada(e) && <span className="ml-2 align-middle text-xs font-semibold px-2 py-0.5 rounded-full bg-red-600 text-white">{t.overdue}</span>}
            </h1>
            <p className="text-sm text-gray-600 break-words">{e.titulo}</p>
          </div>
          {!aEditar && e.booking && (
            <Link href={`/crm/bookings/${e.booking._id}`} className="px-3 py-1.5 text-sm border border-park-300 text-park-700 rounded-md hover:bg-park-50">
              {t.ver_booking} {e.booking.numero}
            </Link>
          )}
          {!aEditar && !e.booking && e.fase !== 'lost' && (
            <button onClick={fazerBooking} className="px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">{t.make_booking}</button>
          )}
          {!aEditar && (
            <button onClick={() => setAEditar(true)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50">{t.editar}</button>
          )}
          {isAdmin && !aEditar && (
            <button onClick={apagar} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50">{t.apagar}</button>
          )}
        </div>
        <dl className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          {destaques.map(([r, v]) => (
            <div key={r}>
              <dt className="text-xs text-gray-500">{r}</dt>
              <dd className="text-sm font-medium text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Path: as fases do funil */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex overflow-x-auto gap-1 pb-1">
          {ORDEM_FASES.map((f, i) => {
            const atual = f === e.fase
            const escolhida = f === faseEscolhida
            const passada = e.fase !== 'lost' && i < indiceAtual
            const cor = escolhida && !atual
              ? 'bg-park-800 text-white'
              : atual
                ? (f === 'lost' ? 'bg-red-600 text-white' : 'bg-park-600 text-white')
                : passada
                  ? 'bg-park-100 text-park-800'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            return (
              <button
                key={f}
                onClick={() => setFaseEscolhida(f)}
                className={`flex items-center gap-1 whitespace-nowrap px-3 py-1.5 text-xs font-semibold first:rounded-l-full last:rounded-r-full ${cor}`}
              >
                {passada && <CheckIcon className="h-3.5 w-3.5" />}
                {t.fases[f]}
              </button>
            )
          })}
        </div>
        {faseEscolhida !== e.fase && (
          <div className="mt-3 flex flex-wrap items-end gap-3">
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
        )}
        {e.fase === 'lost' && e.motivoPerda && (
          <p className="mt-2 text-sm text-red-700">{t.motivoPerda}: {t.motivos[e.motivoPerda]}{e.motivoPerdaTexto ? ` — ${e.motivoPerdaTexto}` : ''}</p>
        )}
      </div>

      {aviso && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{aviso}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Detalhes + emails */}
        <div className="lg:col-span-2 space-y-4">
        <section className="bg-white rounded-lg border border-gray-200 p-5">
          {aEditar ? (
            <FormEnquiry inicial={paraValores(e)} aoGuardar={guardarEdicao} aoCancelar={() => setAEditar(false)} />
          ) : (
            <div className="space-y-6">
              <div>
                <h2 className="font-semibold text-gray-800 mb-3">{t.sec_cliente}</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {secaoCliente.map(([r, v]) => (
                    <div key={r} className="border-b border-gray-100 pb-2">
                      <dt className="text-xs text-gray-500">{r}</dt>
                      <dd className="text-sm text-gray-900 break-words">{valor(r, v)}</dd>
                    </div>
                  ))}
                  <div className="border-b border-gray-100 pb-2">
                    <dt className="text-xs text-gray-500">{t.cliente}</dt>
                    <dd className="text-sm">
                      {e.cliente ? (
                        <Link href={`/crm/accounts/${e.cliente._id}`} className="text-park-700 hover:underline">
                          {[e.cliente.nome, e.cliente.apelido].filter(Boolean).join(' ')}
                        </Link>
                      ) : '—'}
                    </dd>
                  </div>
                  <div className="border-b border-gray-100 pb-2">
                    <dt className="text-xs text-gray-500">{t.responsavel}</dt>
                    <dd>
                      <select
                        value={e.responsavel?.id ?? ''}
                        onChange={ev => atualizar({ responsavelId: ev.target.value })}
                        className="text-sm border border-gray-200 rounded px-2 py-0.5 max-w-full"
                      >
                        {!funcionarios.some(f => f.id === e.responsavel?.id) && <option value={e.responsavel?.id ?? ''}>{e.responsavel?.nome || '—'}</option>}
                        {funcionarios.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                      </select>
                    </dd>
                  </div>
                </dl>
                {e.comentario && (
                  <div className="mt-4">
                    <p className="text-xs text-gray-500">{t.comentario}</p>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap bg-gray-50 rounded p-3 mt-1">{e.comentario}</p>
                  </div>
                )}
                {e.notas && (
                  <div className="mt-4">
                    <p className="text-xs text-gray-500">{t.notas}</p>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{e.notas}</p>
                  </div>
                )}
              </div>
              <div>
                <h2 className="font-semibold text-gray-800 mb-3">{t.sec_pacote}</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {camposPacote.map(k => (
                    <div key={k} className="border-b border-gray-100 pb-2">
                      <dt className="text-xs text-gray-500">{t[k as keyof TextosEnquiry] as string}</dt>
                      <dd className="text-sm text-gray-900">{mostrar(t, k, e[k])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div>
                <h2 className="font-semibold text-gray-800 mb-3">{t.sec_faturacao}</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {['giftcard', 'voucher'].map(k => (
                    <div key={k} className="border-b border-gray-100 pb-2">
                      <dt className="text-xs text-gray-500">{t[k as keyof TextosEnquiry] as string}</dt>
                      <dd className="text-sm text-gray-900">{mostrar(t, k, e[k])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </section>
        <PainelEmails enquiryId={id} enquiry={e} aoEnviar={carregar} />
        </div>

        <div className="space-y-4">
          <PainelAtividade id={id} atividades={atividades} aoMudar={carregar} />

          {/* Histórico */}
          <section className="bg-white rounded-lg border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-800 mb-3">{t.sec_historico}</h2>
            {historico.length === 0 ? (
              <p className="text-sm text-gray-400">{t.sem_historico}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {historico.map(h => {
                  const u = h.utilizador?.nome || '—'
                  return (
                    <li key={h._id} className="border-l-2 border-park-200 pl-3">
                      <p className="text-xs text-gray-500">{new Date(h.createdAt).toLocaleString('pt-PT')}</p>
                      <p className="text-gray-800">{(h.acao === 'criado' ? t.hist_criou : h.acao === 'apagado' ? t.hist_apagou : t.hist_alterou).replace('{u}', u)}</p>
                      {h.alteracoes.map(a => (
                        <p key={a.campo} className="text-xs text-gray-600">
                          <span className="font-medium">{(t[a.campo as keyof TextosEnquiry] as string) ?? a.campo}:</span>{' '}
                          {mostrar(t, a.campo, a.de)} → {mostrar(t, a.campo, a.para)}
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

// Activity: New Task / Log a Call / Nota + linha do tempo
function PainelAtividade({ id, atividades, aoMudar }: { id: string; atividades: Atividade[]; aoMudar: () => Promise<void> }) {
  const t = useTextosEnquiry()
  const [tipo, setTipo] = useState<'task' | 'call' | 'note' | null>(null)
  const [form, setForm] = useState({ assunto: '', descricao: '', dataLimite: '' })
  const [aGuardar, setAGuardar] = useState(false)

  const abrir = (novo: 'task' | 'call' | 'note') => {
    setTipo(tipo === novo ? null : novo)
    setForm({ assunto: novo === 'call' ? t.chamada : '', descricao: '', dataLimite: novo === 'task' ? hoje() : '' })
  }

  const adicionar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!tipo || !form.assunto.trim()) return
    setAGuardar(true)
    const r = await fetch(`/api/crm/enquiries/${id}/atividades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, ...form }),
    })
    setAGuardar(false)
    if (r.ok) {
      setTipo(null)
      await aoMudar()
    }
  }

  const alternar = async (a: Atividade) => {
    await fetch(`/api/crm/enquiries/${id}/atividades`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ atividadeId: a._id, concluida: !a.concluida }),
    })
    await aoMudar()
  }

  const icone = { task: ClipboardDocumentListIcon, call: PhoneIcon, note: PencilSquareIcon, email: EnvelopeIcon } as const
  const nomeTipo = { task: t.tarefa, call: t.chamada, note: t.nota, email: 'Email' } as Record<string, string>
  const pendentes = atividades.filter(a => a.tipo === 'task' && !a.concluida)
  const resto = atividades.filter(a => !(a.tipo === 'task' && !a.concluida))

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-5">
      <h2 className="font-semibold text-gray-800 mb-3">{t.sec_atividade}</h2>
      <div className="flex flex-wrap gap-2 mb-3">
        {([['task', t.nova_tarefa], ['call', t.registar_chamada], ['note', t.nova_nota]] as const).map(([k, n]) => (
          <button key={k} onClick={() => abrir(k)} className={`px-3 py-1 text-xs rounded-md border ${tipo === k ? 'bg-park-600 text-white border-park-600' : 'border-gray-300 hover:bg-gray-50'}`}>
            {n}
          </button>
        ))}
      </div>

      {tipo && (
        <form onSubmit={adicionar} className="space-y-2 mb-4 bg-gray-50 rounded-md p-3">
          <input
            value={form.assunto}
            onChange={ev => setForm(f => ({ ...f, assunto: ev.target.value }))}
            placeholder={t.assunto}
            maxLength={200}
            required
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
          />
          <textarea
            value={form.descricao}
            onChange={ev => setForm(f => ({ ...f, descricao: ev.target.value }))}
            placeholder={t.descricao}
            maxLength={5000}
            rows={2}
            className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
          />
          {tipo === 'task' && (
            <label className="flex items-center gap-2 text-xs text-gray-600">
              {t.data_tarefa}
              <input type="date" value={form.dataLimite} onChange={ev => setForm(f => ({ ...f, dataLimite: ev.target.value }))} className="px-2 py-1 text-sm border border-gray-300 rounded" />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTipo(null)} className="px-3 py-1 text-xs border border-gray-300 rounded">{t.cancelar}</button>
            <button type="submit" disabled={aGuardar} className="px-3 py-1 text-xs bg-park-600 text-white rounded disabled:opacity-50">{t.adicionar}</button>
          </div>
        </form>
      )}

      {atividades.length === 0 ? (
        <p className="text-sm text-gray-400">{t.sem_atividade}</p>
      ) : (
        <ul className="space-y-3">
          {[...pendentes, ...resto].map(a => {
            const Icone = icone[a.tipo as keyof typeof icone] ?? PencilSquareIcon
            const atrasada = a.tipo === 'task' && !a.concluida && !!a.dataLimite && a.dataLimite < hoje()
            return (
              <li key={a._id} className="flex gap-2 text-sm">
                <Icone className="h-4 w-4 mt-0.5 shrink-0 text-park-600" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-2">
                    {a.tipo === 'task' && (
                      <input type="checkbox" checked={a.concluida} onChange={() => alternar(a)} className="mt-0.5 h-4 w-4 accent-park-600" />
                    )}
                    <p className={`font-medium break-words ${a.concluida && a.tipo === 'task' ? 'line-through text-gray-400' : 'text-gray-900'}`}>{a.assunto}</p>
                  </div>
                  {a.descricao && <p className="text-xs text-gray-600 whitespace-pre-wrap break-words">{a.descricao}</p>}
                  <p className="text-xs text-gray-400">
                    {nomeTipo[a.tipo]} · {a.utilizador?.nome} · {new Date(a.createdAt).toLocaleDateString('pt-PT')}
                    {a.dataLimite && <span className={atrasada ? 'text-red-600 font-semibold' : ''}> · {dataPT(a.dataLimite)}{atrasada ? ` (${t.overdue})` : ''}</span>}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
