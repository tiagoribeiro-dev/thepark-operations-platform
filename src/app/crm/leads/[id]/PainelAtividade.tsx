'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { ArrowPathIcon, ArrowRightIcon, ArrowUturnLeftIcon, ClipboardDocumentListIcon, EnvelopeIcon, PaperClipIcon, PencilSquareIcon, PhoneIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { preencherTemplate, MAX_ANEXOS } from '@/lib/crm/templates'
import { useTextosEnquiry, dataPT, hoje } from '../textos'

export type Atividade = { _id: string; tipo: string; assunto: string; descricao?: string; dataLimite?: string; resultado?: string; concluida: boolean; responsavel?: { nome?: string }; utilizador?: { nome?: string }; createdAt: string }
export type Historico = { _id: string; acao: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[]; createdAt: string }
type Email = {
  _id: string; direcao: 'enviado' | 'recebido'; de: string; para: string; cc?: string; bcc?: string; assunto: string
  texto: string; data: string; utilizador?: { nome?: string }; anexos?: { nome: string; tamanho: number }[]
}
type Template = { _id: string; nome: string; assunto: string; corpo: string; idioma: string }
type Compor = { para: string; cc: string; bcc: string; assunto: string; corpo: string; templateId: string; respondeA: string }

const TXT = {
  pt: {
    atualizar: 'Ver emails novos',
    nao_config: 'O email ainda não está ligado: falta pôr a palavra-passe do email no servidor. Até lá não dá para enviar nem receber.',
    erro_sinc: 'Não foi possível ir buscar emails novos agora.',
    template: 'Modelo', sem_template: '— Sem modelo —', para: 'Para', cc: 'Cc', bcc: 'Bcc', mensagem: 'Mensagem',
    enviar: 'Enviar', a_enviar: 'A enviar...', enviado: 'Enviado', recebido: 'Recebido', responder: 'Responder',
    erro_envio: 'O email não foi enviado. Verifique os endereços e tente de novo.', invalido: 'Verifique o Para, o Assunto e a Mensagem.',
    de: 'De', mais: 'Ver mais', menos: 'Ver menos', por: 'por',
    anexar: 'Anexar ficheiros', tirar: 'Tirar', anexos_grandes: 'Os anexos têm {n}. No total só podem ter 4 MB: tire algum ou mande um link.',
  },
  en: {
    atualizar: 'Check new emails',
    nao_config: 'Email is not connected yet: the email password is missing on the server. Sending and receiving are off until then.',
    erro_sinc: 'Could not fetch new emails right now.',
    template: 'Template', sem_template: '— No template —', para: 'To', cc: 'Cc', bcc: 'Bcc', mensagem: 'Message',
    enviar: 'Send', a_enviar: 'Sending...', enviado: 'Sent', recebido: 'Received', responder: 'Reply',
    erro_envio: 'The email was not sent. Check the addresses and try again.', invalido: 'Check To, Subject and Message.',
    de: 'From', mais: 'Show more', menos: 'Show less', por: 'by',
    anexar: 'Attach files', tirar: 'Remove', anexos_grandes: 'The attachments add up to {n}. The limit is 4 MB in total: remove one or send a link.',
  },
}

/** Tira a parte citada das respostas ("Em ... escreveu:" / "On ... wrote:" e linhas com ">") */
function semCitacao(texto: string) {
  const linhas = texto.split(/\r?\n/)
  const corte = linhas.findIndex(l => /^(Em|On) .+(escreveu|wrote):\s*$/.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l.trim()))
  return (corte > 0 ? linhas.slice(0, corte) : linhas).filter(l => !l.startsWith('>')).join('\n').trim()
}

type Abrir = 'email' | 'task' | 'call' | 'note'
type Item =
  | { tipo: 'email'; quando: string; email: Email }
  | { tipo: 'fase'; quando: string; de: string; para: string; quem: string }
  | { tipo: 'atividade'; quando: string; a: Atividade }
const ICONES = { email: EnvelopeIcon, task: ClipboardDocumentListIcon, call: PhoneIcon, note: PencilSquareIcon }
const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

const tamanho = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)

const enviarJSON = (url: string, method: string, corpo: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)

// Tudo o que se passou com o cliente numa só linha do tempo: emails, tarefas, chamadas, notas e mudanças de fase
export default function PainelAtividade({ id, lead, atividades, historico, funcionarios, aoMudar, paraEmail }: {
  id: string; lead: any; atividades: Atividade[]; historico: Historico[]; funcionarios: { id: string; name: string }[]
  aoMudar: () => Promise<void>; paraEmail: { texto: string } | null
}) {
  const t = useTextosEnquiry()
  const { language } = useLanguage()
  const te = TXT[language === 'en' ? 'en' : 'pt']
  const { data: session } = useSession()
  const [aberto, setAberto] = useState<Abrir | null>(null)
  const [filtro, setFiltro] = useState<'tudo' | Abrir>('tudo')
  const [form, setForm] = useState({ assunto: '', descricao: '', dataLimite: '', responsavelId: '', resultado: 'answered' })
  const [compor, setCompor] = useState<Compor>({ para: '', cc: '', bcc: '', assunto: '', corpo: '', templateId: '', respondeA: '' })
  const [anexos, setAnexos] = useState<File[]>([])
  const [emails, setEmails] = useState<Email[]>([])
  const [configurado, setConfigurado] = useState(true)
  const [erroSinc, setErroSinc] = useState(false)
  const [aAtualizar, setAAtualizar] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})

  const carregarEmails = useCallback(async (forcar = false) => {
    setAAtualizar(true)
    try {
      const r = await fetch(`/api/crm/enquiries/${id}/emails${forcar ? '?atualizar=1' : ''}`)
      if (r.ok) {
        const j = await r.json()
        setEmails(j.emails)
        setConfigurado(j.configurado)
        setErroSinc(j.erroSincronizar)
      }
    } finally {
      setAAtualizar(false)
    }
  }, [id])
  useEffect(() => { carregarEmails() }, [carregarEmails])
  useEffect(() => {
    fetch('/api/crm/email-templates?ativos=1').then(r => (r.ok ? r.json() : [])).then(setTemplates).catch(() => {})
  }, [])

  // Vindo da disponibilidade: abre o email e junta a frase com o dia e a hora
  useEffect(() => {
    if (!paraEmail) return
    setAberto('email')
    setCompor(c => ({ ...c, para: c.para || lead.email || '', corpo: [c.corpo, paraEmail.texto].filter(Boolean).join('\n') }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paraEmail])

  const abrir = (novo: Abrir) => {
    setErro('')
    if (aberto === novo) return setAberto(null)
    setAberto(novo)
    setAnexos([])
    if (novo === 'email') setCompor({ para: lead.email ?? '', cc: '', bcc: '', assunto: '', corpo: '', templateId: '', respondeA: '' })
    else setForm({ assunto: novo === 'call' ? t.chamada : '', descricao: '', dataLimite: novo === 'task' ? hoje() : '', responsavelId: String(session?.user?.id ?? ''), resultado: 'answered' })
  }

  const responder = (e: Email) => {
    setErro('')
    setAberto('email')
    setAnexos([])
    setCompor({ para: e.de.match(/<([^>]+)>/)?.[1] ?? e.de, cc: '', bcc: '', assunto: /^re:/i.test(e.assunto) ? e.assunto : `Re: ${e.assunto}`, corpo: '', templateId: '', respondeA: e._id })
  }

  const escolherTemplate = (tid: string) => {
    const tp = templates.find(x => x._id === tid)
    setCompor(c => (tp ? { ...c, templateId: tid, assunto: c.respondeA ? c.assunto : preencherTemplate(tp.assunto, lead), corpo: preencherTemplate(tp.corpo, lead) } : { ...c, templateId: '' }))
  }

  const enviarEmail = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!compor.para.trim() || !compor.assunto.trim() || !compor.corpo.trim()) return setErro(te.invalido)
    setAGuardar(true)
    setErro('')
    const corpo = new FormData()
    corpo.append('dados', JSON.stringify(compor))
    anexos.forEach(f => corpo.append('anexos', f))
    const r = await fetch(`/api/crm/enquiries/${id}/emails`, { method: 'POST', body: corpo }).catch(() => null)
    setAGuardar(false)
    if (!r?.ok) return setErro((await r?.json().catch(() => ({})))?.error === 'email_invalido' ? te.invalido : te.erro_envio)
    setAberto(null)
    await carregarEmails()
    await aoMudar()
  }

  const adicionar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!aberto || !form.assunto.trim()) return
    setAGuardar(true)
    setErro('')
    const r = await enviarJSON(`/api/crm/enquiries/${id}/atividades`, 'POST', { tipo: aberto, ...form })
    setAGuardar(false)
    if (!r?.ok) return setErro(t.erro)
    setAberto(null)
    await aoMudar()
  }

  const alternar = async (a: Atividade) => {
    const r = await enviarJSON(`/api/crm/enquiries/${id}/atividades`, 'PATCH', { atividadeId: a._id, concluida: !a.concluida })
    if (!r?.ok) setErro(t.erro)
    await aoMudar()
  }

  // Linha do tempo: o mais recente em cima, com as tarefas por fazer primeiro
  const itens: Item[] = [
    ...emails.map(email => ({ tipo: 'email' as const, quando: email.data, email })),
    ...atividades.filter(a => a.tipo !== 'email').map(a => ({ tipo: 'atividade' as const, quando: a.createdAt, a })),
    ...historico.flatMap(h => h.alteracoes.filter(x => x.campo === 'fase').map(x => ({ tipo: 'fase' as const, quando: h.createdAt, de: String(x.de), para: String(x.para), quem: h.utilizador?.nome ?? '' }))),
  ]
  const porFazer = (i: Item) => (i.tipo === 'atividade' && i.a.tipo === 'task' && !i.a.concluida ? 1 : 0)
  const visiveis = itens
    .filter(i => filtro === 'tudo' || (i.tipo === 'email' && filtro === 'email') || (i.tipo === 'atividade' && i.a.tipo === filtro))
    .sort((a, b) => porFazer(b) - porFazer(a) || +new Date(b.quando) - +new Date(a.quando))
  const chamadas = atividades.filter(a => a.tipo === 'call').length

  const botoes: [Abrir, string][] = [['email', t.novo_email], ['task', t.nova_tarefa], ['call', t.registar_chamada], ['note', t.nova_nota]]
  const filtros: ['tudo' | Abrir, string][] = [['tudo', t.tudo], ['email', `${t.emails} (${emails.length})`], ['task', t.tarefas], ['call', `${t.chamadas} (${chamadas})`], ['note', t.notasTab]]
  const pesoAnexos = anexos.reduce((s, f) => s + f.size, 0)
  const avisoErro = erro && <p role="alert" className="text-sm text-red-700">{erro}</p>

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4 gap-2">
        {botoes.map(([k, n]) => {
          const Icone = ICONES[k]
          return (
            <button key={k} onClick={() => abrir(k)} aria-expanded={aberto === k} className={`flex items-center justify-center gap-1.5 px-2 py-2 text-sm font-semibold rounded-md border ${aberto === k ? 'bg-park-600 text-white border-park-600' : 'border-park-200 text-park-800 hover:bg-park-50'}`}>
              <Icone className="h-4 w-4 shrink-0" />{n}
            </button>
          )
        })}
      </div>

      {aberto === 'email' && (
        <form onSubmit={enviarEmail} className="space-y-2 mt-3 bg-gray-50 border border-gray-200 rounded-md p-3">
          {!configurado && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">{te.nao_config}</p>}
          <select value={compor.templateId} onChange={e => escolherTemplate(e.target.value)} aria-label={te.template} className={campo}>
            <option value="">{te.sem_template}</option>
            {templates.map(tp => <option key={tp._id} value={tp._id}>{tp.nome} ({tp.idioma})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input value={compor.para} onChange={e => setCompor({ ...compor, para: e.target.value })} placeholder={te.para} aria-label={te.para} className={`${campo} col-span-2`} />
            <input value={compor.cc} onChange={e => setCompor({ ...compor, cc: e.target.value })} placeholder={te.cc} aria-label={te.cc} className={campo} />
            <input value={compor.bcc} onChange={e => setCompor({ ...compor, bcc: e.target.value })} placeholder={te.bcc} aria-label={te.bcc} className={campo} />
          </div>
          <input value={compor.assunto} onChange={e => setCompor({ ...compor, assunto: e.target.value })} placeholder={t.assunto} aria-label={t.assunto} maxLength={300} className={campo} />
          <textarea value={compor.corpo} onChange={e => setCompor({ ...compor, corpo: e.target.value })} placeholder={te.mensagem} aria-label={te.mensagem} rows={10} maxLength={50000} className={campo} />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white cursor-pointer hover:bg-gray-50 focus-within:ring-2 focus-within:ring-park-500">
              <PaperClipIcon className="h-4 w-4" />{te.anexar}
              <input type="file" multiple className="sr-only" onChange={e => { const novos = Array.from(e.target.files ?? []); setAnexos(a => [...a, ...novos]); e.target.value = '' }} />
            </label>
            {anexos.map((f, i) => (
              <span key={i} className="flex items-center gap-1.5 max-w-full px-2.5 py-1 text-xs rounded-full bg-park-100 text-park-900">
                <span className="truncate">{f.name}</span><span className="shrink-0 text-park-700">{tamanho(f.size)}</span>
                <button type="button" onClick={() => setAnexos(a => a.filter((_, j) => j !== i))} aria-label={`${te.tirar} ${f.name}`} className="shrink-0 hover:text-red-700"><XMarkIcon className="h-4 w-4" /></button>
              </span>
            ))}
          </div>
          {pesoAnexos > MAX_ANEXOS && <p role="alert" className="text-sm text-red-700">{te.anexos_grandes.replace('{n}', tamanho(pesoAnexos))}</p>}
          {avisoErro}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAberto(null)} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md bg-white">{t.cancelar}</button>
            <button type="submit" disabled={aGuardar || !configurado || pesoAnexos > MAX_ANEXOS} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">{aGuardar ? te.a_enviar : te.enviar}</button>
          </div>
        </form>
      )}

      {aberto && aberto !== 'email' && (
        <form onSubmit={adicionar} className="space-y-2 mt-3 bg-gray-50 border border-gray-200 rounded-md p-3">
          <input value={form.assunto} onChange={ev => setForm(f => ({ ...f, assunto: ev.target.value }))} placeholder={aberto === 'task' ? t.assunto_tarefa : t.assunto} aria-label={t.assunto} maxLength={200} required className={campo} />
          {aberto === 'call' && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t.resultado}>
              {Object.entries(t.resultados).map(([k, n]) => (
                <button key={k} type="button" aria-pressed={form.resultado === k} onClick={() => setForm(f => ({ ...f, resultado: k }))} className={`px-3 py-1 text-sm rounded-full border ${form.resultado === k ? 'bg-park-600 text-white border-park-600' : 'border-gray-300 bg-white hover:bg-gray-50'}`}>{n}</button>
              ))}
            </div>
          )}
          <textarea value={form.descricao} onChange={ev => setForm(f => ({ ...f, descricao: ev.target.value }))} placeholder={t.descricao} aria-label={t.descricao} maxLength={5000} rows={2} className={campo} />
          {aberto === 'task' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-gray-600">{t.quem_faz}
                <select value={form.responsavelId} onChange={ev => setForm(f => ({ ...f, responsavelId: ev.target.value }))} className={campo}>
                  {funcionarios.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
              <label className="text-xs text-gray-600">{t.data_tarefa}
                <input type="date" required value={form.dataLimite} onChange={ev => setForm(f => ({ ...f, dataLimite: ev.target.value }))} className={campo} />
              </label>
            </div>
          )}
          {avisoErro}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAberto(null)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white">{t.cancelar}</button>
            <button type="submit" disabled={aGuardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md disabled:opacity-50">{t.adicionar}</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1 mt-4 mb-3 border-b border-gray-100 pb-2">
        {filtros.map(([k, n]) => (
          <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k} className={`px-2.5 py-1 text-xs rounded-full ${filtro === k ? 'bg-park-100 text-park-800 font-semibold' : 'text-gray-600 hover:bg-gray-100'}`}>{n}</button>
        ))}
        <button onClick={() => carregarEmails(true)} disabled={aAtualizar || !configurado} title={te.atualizar} aria-label={te.atualizar} className="ml-auto p-1.5 rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-40">
          <ArrowPathIcon className={`h-4 w-4 ${aAtualizar ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {chamadas > 1 && <p className="text-xs text-gray-500 mb-2">{t.tentativas.replace('{n}', String(chamadas))}</p>}
      {erroSinc && <p className="text-xs text-amber-700 mb-2">{te.erro_sinc}</p>}

      {visiveis.length === 0 ? (
        <p className="text-sm text-gray-400">{t.sem_atividade}</p>
      ) : (
        <ul className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
          {visiveis.map((i, n) => (i.tipo === 'fase' ? (
            <li key={`f${n}`} className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
              <b className="text-gray-700">{t.fases[i.de] ?? i.de}</b><ArrowRightIcon className="h-3.5 w-3.5" /><b className={i.para === 'lost' ? 'text-red-700' : 'text-park-700'}>{t.fases[i.para] ?? i.para}</b>
              <span>· {i.quem} · {new Date(i.quando).toLocaleString('pt-PT')}</span>
            </li>
          ) : i.tipo === 'email' ? emailItem(i.email) : atividadeItem(i.a)))}
        </ul>
      )}
    </section>
  )

  function emailItem(e: Email) {
    const recebido = e.direcao === 'recebido'
    const texto = recebido ? semCitacao(e.texto) : e.texto
    const longo = texto.length > 400
    return (
      <li key={e._id} className={`rounded-md border p-3 ${recebido ? 'border-blue-200 bg-blue-50/40 mr-6' : 'border-park-200 bg-park-50/40 ml-6'}`}>
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span className={`font-semibold px-2 py-0.5 rounded-full ${recebido ? 'bg-blue-100 text-blue-800' : 'bg-park-100 text-park-800'}`}>{recebido ? te.recebido : te.enviado}</span>
          <span className="truncate">{recebido ? `${te.de}: ${e.de}` : `${te.para}: ${e.para}${e.cc ? ` · Cc: ${e.cc}` : ''}${e.bcc ? ` · Bcc: ${e.bcc}` : ''}`}</span>
          {!recebido && e.utilizador?.nome && <span>· {te.por} {e.utilizador.nome}</span>}
          <span className="ml-auto whitespace-nowrap">{new Date(e.data).toLocaleString('pt-PT')}</span>
        </div>
        <p className="font-medium text-gray-900 mt-1 break-words">{e.assunto}</p>
        <p className="text-sm text-gray-800 whitespace-pre-wrap break-words mt-1">{longo && !abertos[e._id] ? `${texto.slice(0, 400)}…` : texto}</p>
        {!!e.anexos?.length && (
          <ul className="flex flex-wrap gap-2 mt-2 text-xs text-gray-600">
            {e.anexos.map((a, i) => <li key={i} className="flex items-center gap-1 max-w-full"><PaperClipIcon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{a.nome}</span><span className="shrink-0 text-gray-400">{tamanho(a.tamanho)}</span></li>)}
          </ul>
        )}
        <div className="flex gap-3 mt-2">
          {longo && <button onClick={() => setAbertos(a => ({ ...a, [e._id]: !a[e._id] }))} className="text-xs text-park-700 hover:underline">{abertos[e._id] ? te.menos : te.mais}</button>}
          {recebido && configurado && (
            <button onClick={() => responder(e)} className="flex items-center gap-1 text-xs text-park-700 hover:underline"><ArrowUturnLeftIcon className="h-3.5 w-3.5" />{te.responder}</button>
          )}
        </div>
      </li>
    )
  }

  function atividadeItem(a: Atividade) {
    const Icone = ICONES[a.tipo as Abrir] ?? PencilSquareIcon
    const tarefa = a.tipo === 'task'
    const atrasada = tarefa && !a.concluida && !!a.dataLimite && a.dataLimite < hoje()
    return (
      <li key={a._id} className={`flex gap-2 text-sm rounded-md ${tarefa && !a.concluida ? `border p-2 ${atrasada ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}` : ''}`}>
        <Icone className="h-4 w-4 mt-0.5 shrink-0 text-park-600" />
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            {tarefa && <input type="checkbox" checked={a.concluida} onChange={() => alternar(a)} aria-label={a.assunto} className="mt-0.5 h-4 w-4 accent-park-600" />}
            <p className={`font-medium break-words ${a.concluida && tarefa ? 'line-through text-gray-400' : 'text-gray-900'}`}>{a.assunto}</p>
            {a.resultado && <span className={`text-xs px-2 py-0.5 rounded-full ${a.resultado === 'answered' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>{t.resultados[a.resultado]}</span>}
          </div>
          {a.descricao && <p className="text-xs text-gray-600 whitespace-pre-wrap break-words">{a.descricao}</p>}
          <p className="text-xs text-gray-500">
            {a.utilizador?.nome} · {new Date(a.createdAt).toLocaleString('pt-PT')}
            {tarefa && a.responsavel?.nome && <b> · {t.para_quem.replace('{n}', a.responsavel.nome)}</b>}
            {a.dataLimite && <span className={atrasada ? 'text-red-600 font-semibold' : ''}> · {t.data_tarefa}: {dataPT(a.dataLimite)}{atrasada ? ` (${t.overdue})` : ''}</span>}
          </p>
        </div>
      </li>
    )
  }
}
