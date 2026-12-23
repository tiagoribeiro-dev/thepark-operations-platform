'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import { ArrowPathIcon, ArrowRightIcon, ArrowUturnLeftIcon, ArrowUturnRightIcon, ChevronRightIcon, ClipboardDocumentListIcon, EnvelopeIcon, PaperClipIcon, PencilSquareIcon, PhoneIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { assinatura, preencherTemplate, MAX_ANEXOS } from '@/lib/crm/templates'
import { assuntoBase, destinatarios, emConversas, enderecosDe, pessoasNaResposta, semCitacao, textoReencaminhado } from '@/lib/crm/conversas'
import EmailHtml from '../../EmailHtml'
import { useTextosEnquiry, dataPT, hoje } from '../textos'

export type Atividade = { _id: string; tipo: string; assunto: string; descricao?: string; dataLimite?: string; resultado?: string; concluida: boolean; responsavel?: { nome?: string }; utilizador?: { nome?: string }; createdAt: string }
export type Historico = { _id: string; acao: string; utilizador?: { nome?: string }; alteracoes: { campo: string; de: unknown; para: unknown }[]; createdAt: string }
type Email = {
  _id: string; direcao: 'enviado' | 'recebido'; de: string; para: string; cc?: string; bcc?: string; assunto: string
  texto: string; data: string; lido: boolean; messageId?: string; inReplyTo?: string; utilizador?: { nome?: string }; anexos?: { nome: string; tamanho: number }[]
}
type Template = { _id: string; nome: string; assunto: string; corpo: string; html?: string; idioma: string }
type Compor = { para: string; cc: string; bcc: string; assunto: string; corpo: string; html: string; templateId: string; respondeA: string; reencaminha: string }

const TXT = {
  pt: {
    atualizar: 'Ver emails novos',
    nao_config: 'O email ainda não está ligado: falta pôr a palavra-passe do email no servidor. Até lá não dá para enviar nem receber.',
    erro_sinc: 'Não foi possível ir buscar emails novos agora.',
    template: 'Modelo', sem_template: '— Sem modelo —', para: 'Para', cc: 'Cc', bcc: 'Bcc', mensagem: 'Mensagem',
    enviar: 'Enviar', a_enviar: 'A enviar...', responder: 'Responder', novo: 'Novo', citacao: 'Mostrar ou esconder os emails anteriores',
    erro_envio: 'O email não foi enviado. Verifique os endereços e tente de novo.', invalido: 'Verifique o Para, o Assunto e a Mensagem.',
    anexar: 'Anexar ficheiros', tirar: 'Tirar', anexos_grandes: 'Os anexos têm {n}. No total só podem ter 4 MB: tire algum ou mande um link.',
    responder_todos: 'Responder a todos', reencaminhar: 'Reencaminhar', responder_a: 'Responder a', so_a: 'Só {email}', todos_n: 'Todos ({n})', vai_todos: 'Vai para todos: {lista}',
    a_buscar_anexos: 'A buscar os anexos do email...', sem_anexos_orig: 'Não deu para ir buscar os anexos do email original. Pode enviar sem eles ou juntá-los à mão.',
  },
  en: {
    atualizar: 'Check new emails',
    nao_config: 'Email is not connected yet: the email password is missing on the server. Sending and receiving are off until then.',
    erro_sinc: 'Could not fetch new emails right now.',
    template: 'Template', sem_template: '— No template —', para: 'To', cc: 'Cc', bcc: 'Bcc', mensagem: 'Message',
    enviar: 'Send', a_enviar: 'Sending...', responder: 'Reply', novo: 'New', citacao: 'Show or hide previous emails',
    erro_envio: 'The email was not sent. Check the addresses and try again.', invalido: 'Check To, Subject and Message.',
    anexar: 'Attach files', tirar: 'Remove', anexos_grandes: 'The attachments add up to {n}. The limit is 4 MB in total: remove one or send a link.',
    responder_todos: 'Reply all', reencaminhar: 'Forward', responder_a: 'Reply to', so_a: 'Only {email}', todos_n: 'Everyone ({n})', vai_todos: 'Going to everyone: {lista}',
    a_buscar_anexos: 'Getting the email attachments...', sem_anexos_orig: 'Could not get the original attachments. You can send without them or attach them yourself.',
  },
}

const VAZIO: Compor = { para: '', cc: '', bcc: '', assunto: '', corpo: '', html: '', templateId: '', respondeA: '', reencaminha: '' }
const porLer = (e: Email) => e.direcao === 'recebido' && !e.lido
/** "Ana Silva <ana@x.pt>" -> "Ana Silva" */
const nomeDe = (de: string) => de.replace(/<.*>/, '').replace(/"/g, '').trim() || de.replace(/[<>]/g, '')
const iniciais = (nome: string) => nome.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()
const resumo = (e: Email) => semCitacao(e.texto).slice(0, 200).replace(/\s+/g, ' ')
const dataHora = (d: string) => new Date(d).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

type Abrir = 'email' | 'task' | 'call' | 'note'
type Item =
  | { tipo: 'conversa'; quando: string; emails: Email[] }
  | { tipo: 'fase'; quando: string; de: string; para: string; quem: string }
  | { tipo: 'atividade'; quando: string; a: Atividade }
const ICONES = { email: EnvelopeIcon, task: ClipboardDocumentListIcon, call: PhoneIcon, note: PencilSquareIcon }
const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

const tamanho = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`)

const enviarJSON = (url: string, method: string, corpo: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)

// Tudo o que se passou com o cliente numa só linha do tempo: emails, tarefas, chamadas, notas e mudanças de fase
export default function PainelAtividade({ id, lead, soVer, atividades, historico, funcionarios, aoMudar, emailsNovos }: {
  id: string; lead: any; soVer: boolean; atividades: Atividade[]; historico: Historico[]; funcionarios: { id: string; name: string }[]
  aoMudar: () => Promise<void>; emailsNovos: number // muda quando se manda um email fora deste painel
}) {
  const t = useTextosEnquiry()
  const { language } = useLanguage()
  const te = TXT[language === 'en' ? 'en' : 'pt']
  const { data: session } = useSession()
  const [aberto, setAberto] = useState<Abrir | null>(null)
  const [filtro, setFiltro] = useState<'tudo' | Abrir>('tudo')
  const [form, setForm] = useState({ assunto: '', descricao: '', dataLimite: '', responsavelId: '', resultado: 'answered' })
  const [compor, setCompor] = useState(VAZIO)
  const [anexos, setAnexos] = useState<File[]>([])
  const [emails, setEmails] = useState<Email[]>([])
  const [configurado, setConfigurado] = useState(true)
  const [erroSinc, setErroSinc] = useState(false)
  const [aAtualizar, setAAtualizar] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [aGuardar, setAGuardar] = useState(false)
  const [erro, setErro] = useState('')
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  const [nosso, setNosso] = useState('') // o nosso endereço (porto@thepark.pt): nunca entra no "responder a todos"
  const [originais, setOriginais] = useState<{ nome: string; tamanho: number }[] | 'a_buscar' | 'erro'>([]) // anexos do email a reencaminhar

  const carregarEmails = useCallback(async (forcar = false) => {
    setAAtualizar(true)
    try {
      const r = await fetch(`/api/crm/enquiries/${id}/emails${forcar ? '?atualizar=1' : ''}`)
      if (r.ok) {
        const j = await r.json()
        setEmails(j.emails)
        setConfigurado(j.configurado)
        setErroSinc(j.erroSincronizar)
        setNosso(enderecosDe(j.de)[0] ?? '')
      }
    } finally {
      setAAtualizar(false)
    }
  }, [id])
  useEffect(() => { carregarEmails() }, [carregarEmails, emailsNovos])
  useEffect(() => {
    fetch('/api/crm/email-templates?ativos=1').then(r => (r.ok ? r.json() : [])).then(setTemplates).catch(() => {})
  }, [])

  // Equipa The Park e o nome da conta aberta: já vem escrito no fim, e a pessoa vê o que vai
  const quemEnvia = session?.user?.name ?? ''
  const fim = `\n\n${assinatura(quemEnvia, lead.idioma || 'pt')}`

  const abrir = (novo: Abrir) => {
    setErro('')
    if (aberto === novo && !(novo === 'email' && (compor.respondeA || compor.reencaminha))) return setAberto(null)
    setAberto(novo)
    setAnexos([])
    if (novo === 'email') setCompor({ ...VAZIO, para: lead.email ?? '', corpo: fim })
    else setForm({ assunto: novo === 'call' ? t.chamada : '', descricao: '', dataLimite: novo === 'task' ? hoje() : '', responsavelId: String(session?.user?.id ?? ''), resultado: 'answered' })
  }

  const responder = (e: Email, todos = false) => {
    setErro('')
    setAberto('email')
    setAnexos([])
    setOriginais([])
    setCompor({ ...VAZIO, ...destinatarios(e, nosso, todos), assunto: `Re: ${assuntoBase(e.assunto)}`, corpo: fim, respondeA: e._id })
  }
  // Como no Outlook: o email por baixo e os anexos dele (vêm da caixa de correio; cada um pode sair)
  const reencaminhar = async (e: Email) => {
    setErro('')
    setAberto('email')
    setAnexos([])
    setCompor({ ...VAZIO, assunto: `Fwd: ${assuntoBase(e.assunto)}`, corpo: fim + textoReencaminhado(e), reencaminha: e._id })
    if (!e.anexos?.length) return setOriginais([])
    setOriginais('a_buscar')
    const r = await fetch(`/api/crm/enquiries/${id}/emails?anexos=${e._id}`).catch(() => null)
    setOriginais(r?.ok ? await r.json() : 'erro')
  }

  const escolherTemplate = (tid: string) => {
    const tp = templates.find(x => x._id === tid)
    if (!tp) return setCompor(c => ({ ...c, templateId: '', html: '', corpo: c.html ? fim : c.corpo }))
    const dados = { ...lead, idioma: tp.idioma, remetente: quemEnvia }
    // Um modelo sem {{remetente}} leva a assinatura no fim
    const assinado = (texto: string, extra: string) => (!texto || /\{\{\s*remetente\s*\}\}/.test(texto) ? texto : texto + extra)
    setCompor(c => ({
      ...c, templateId: tid, assunto: c.respondeA || c.reencaminha ? c.assunto : preencherTemplate(tp.assunto, dados),
      corpo: preencherTemplate(assinado(tp.corpo, '\n\n{{remetente}}'), dados), html: preencherTemplate(assinado(tp.html ?? '', '<p>{{remetente}}</p>'), dados, true),
    }))
  }

  const enviarEmail = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!compor.para.trim() || !compor.assunto.trim() || !compor.corpo.trim() || compor.corpo.trim() === fim.trim()) return setErro(te.invalido)
    setAGuardar(true)
    setErro('')
    const corpo = new FormData()
    corpo.append('dados', JSON.stringify({ ...compor, manter: Array.isArray(originais) ? originais.map(a => a.nome) : [] }))
    anexos.forEach(f => corpo.append('anexos', f))
    const r = await fetch(`/api/crm/enquiries/${id}/emails`, { method: 'POST', body: corpo }).catch(() => null)
    setAGuardar(false)
    const motivo = r?.ok ? '' : (await r?.json().catch(() => ({})))?.error
    if (!r?.ok) return setErro(motivo === 'email_invalido' ? te.invalido : motivo === 'anexos_original' ? te.sem_anexos_orig : te.erro_envio)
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
    ...emConversas(emails).map(c => ({ tipo: 'conversa' as const, quando: c[0].data, emails: c })),
    ...atividades.filter(a => a.tipo !== 'email').map(a => ({ tipo: 'atividade' as const, quando: a.createdAt, a })),
    ...historico.flatMap(h => h.alteracoes.filter(x => x.campo === 'fase').map(x => ({ tipo: 'fase' as const, quando: h.createdAt, de: String(x.de), para: String(x.para), quem: h.utilizador?.nome ?? '' }))),
  ]
  const porFazer = (i: Item) => (i.tipo === 'atividade' && i.a.tipo === 'task' && !i.a.concluida ? 1 : 0)
  const visiveis = itens
    .filter(i => filtro === 'tudo' || (i.tipo === 'conversa' && filtro === 'email') || (i.tipo === 'atividade' && i.a.tipo === filtro))
    .sort((a, b) => porFazer(b) - porFazer(a) || +new Date(b.quando) - +new Date(a.quando))
  const chamadas = atividades.filter(a => a.tipo === 'call').length

  const botoes: [Abrir, string][] = [['email', t.novo_email], ['task', t.nova_tarefa], ['call', t.registar_chamada], ['note', t.nova_nota]]
  const filtros: ['tudo' | Abrir, string][] = [['tudo', t.tudo], ['email', `${t.emails} (${emails.length})`], ['task', t.tarefas], ['call', `${t.chamadas} (${chamadas})`], ['note', t.notasTab]]
  const pesoAnexos = anexos.reduce((s, f) => s + f.size, 0)
  const avisoErro = erro && <p role="alert" className="text-sm text-red-700">{erro}</p>
  // Como no Outlook, a resposta escreve-se dentro da conversa
  const aResponder = (c: Email[]) => aberto === 'email' && c.some(e => e._id === (compor.respondeA || compor.reencaminha))
  const original = compor.respondeA ? emails.find(e => e._id === compor.respondeA) : undefined
  const variasPessoas = !!original && pessoasNaResposta(original, nosso) > 1
  const dentro = visiveis.some(i => i.tipo === 'conversa' && aResponder(i.emails))

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4 gap-2">
        {botoes.map(([k, n]) => {
          const Icone = ICONES[k]
          return (
            <button key={k} onClick={() => abrir(k)} disabled={soVer} aria-expanded={aberto === k && !dentro} className={`flex items-center justify-center gap-1.5 px-2 py-2 text-sm font-semibold rounded-md border disabled:opacity-40 disabled:pointer-events-none ${aberto === k && !dentro ? 'bg-park-600 text-white border-park-600' : 'border-park-200 text-park-800 hover:bg-park-50'}`}>
              <Icone className="h-4 w-4 shrink-0" />{n}
            </button>
          )
        })}
      </div>

      {aberto === 'email' && !dentro && <div className="mt-3">{formEmail()}</div>}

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
          ) : i.tipo === 'conversa' ? conversaItem(i.emails) : atividadeItem(i.a)))}
        </ul>
      )}
    </section>
  )

  function formEmail() {
    return (
      <form key={compor.respondeA || compor.reencaminha} onSubmit={enviarEmail} className="space-y-2 bg-gray-50 border border-gray-200 rounded-md p-3">
        {!configurado && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">{te.nao_config}</p>}
        <select value={compor.templateId} onChange={e => escolherTemplate(e.target.value)} aria-label={te.template} className={campo}>
          <option value="">{te.sem_template}</option>
          {templates.map(tp => <option key={tp._id} value={tp._id}>{tp.nome} ({tp.idioma})</option>)}
        </select>
        {original && variasPessoas && (() => {
          const igual = (d: { para: string; cc: string }) => compor.para === d.para && compor.cc === d.cc
          const todos = igual(destinatarios(original, nosso, true))
          const so = igual(destinatarios(original, nosso, false))
          const escolha = (v: boolean) => `px-2.5 py-1 rounded-md border ${v ? 'bg-park-600 text-white border-park-600' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`
          return (
            <div className="space-y-1.5">
              <div role="group" aria-label={te.responder_a} className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="text-gray-600">{te.responder_a}:</span>
                <button type="button" aria-pressed={so} onClick={() => setCompor(c => ({ ...c, ...destinatarios(original, nosso, false) }))} className={escolha(so)}>{te.so_a.replace('{email}', destinatarios(original, nosso, false).para)}</button>
                <button type="button" aria-pressed={todos} onClick={() => setCompor(c => ({ ...c, ...destinatarios(original, nosso, true) }))} className={escolha(todos)}>{te.todos_n.replace('{n}', String(pessoasNaResposta(original, nosso)))}</button>
              </div>
              {todos && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5 break-words">{te.vai_todos.replace('{lista}', [compor.para, compor.cc].filter(Boolean).join(', '))}</p>}
            </div>
          )
        })()}
        <div className="grid grid-cols-2 gap-2">
          <input value={compor.para} autoFocus={!!compor.reencaminha} onChange={e => setCompor({ ...compor, para: e.target.value })} placeholder={te.para} aria-label={te.para} className={`${campo} col-span-2`} />
          <input value={compor.cc} onChange={e => setCompor({ ...compor, cc: e.target.value })} placeholder={te.cc} aria-label={te.cc} className={campo} />
          <input value={compor.bcc} onChange={e => setCompor({ ...compor, bcc: e.target.value })} placeholder={te.bcc} aria-label={te.bcc} className={campo} />
        </div>
        <input value={compor.assunto} onChange={e => setCompor({ ...compor, assunto: e.target.value })} placeholder={t.assunto} aria-label={t.assunto} maxLength={300} className={campo} />
        {compor.html
          ? <EmailHtml key={compor.templateId} html={compor.html} titulo={te.mensagem} aoMudar={(html, corpo) => setCompor(c => ({ ...c, html, corpo }))} />
          : <textarea value={compor.corpo} onChange={e => setCompor({ ...compor, corpo: e.target.value })} placeholder={te.mensagem} aria-label={te.mensagem} autoFocus={!!compor.respondeA} rows={compor.reencaminha ? 14 : 10} maxLength={50000} className={campo} />}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white cursor-pointer hover:bg-gray-50 focus-within:ring-2 focus-within:ring-park-500">
            <PaperClipIcon className="h-4 w-4" />{te.anexar}
            <input type="file" multiple className="sr-only" onChange={e => { const novos = Array.from(e.target.files ?? []); setAnexos(a => [...a, ...novos]); e.target.value = '' }} />
          </label>
          {originais === 'a_buscar' && <span className="flex items-center gap-1.5 text-xs text-gray-600"><ArrowPathIcon className="h-4 w-4 animate-spin" />{te.a_buscar_anexos}</span>}
          {Array.isArray(originais) && originais.map((a, i) => (
            <span key={`o${i}`} className="flex items-center gap-1.5 max-w-full px-2.5 py-1 text-xs rounded-full bg-park-100 text-park-900">
              <span className="truncate">{a.nome}</span><span className="shrink-0 text-park-700">{tamanho(a.tamanho)}</span>
              <button type="button" onClick={() => setOriginais(o => (Array.isArray(o) ? o.filter((_, j) => j !== i) : o))} aria-label={`${te.tirar} ${a.nome}`} className="shrink-0 hover:text-red-700"><XMarkIcon className="h-4 w-4" /></button>
            </span>
          ))}
          {anexos.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5 max-w-full px-2.5 py-1 text-xs rounded-full bg-park-100 text-park-900">
              <span className="truncate">{f.name}</span><span className="shrink-0 text-park-700">{tamanho(f.size)}</span>
              <button type="button" onClick={() => setAnexos(a => a.filter((_, j) => j !== i))} aria-label={`${te.tirar} ${f.name}`} className="shrink-0 hover:text-red-700"><XMarkIcon className="h-4 w-4" /></button>
            </span>
          ))}
        </div>
        {originais === 'erro' && <p role="alert" className="text-sm text-amber-800">{te.sem_anexos_orig}</p>}
        {pesoAnexos > MAX_ANEXOS && <p role="alert" className="text-sm text-red-700">{te.anexos_grandes.replace('{n}', tamanho(pesoAnexos))}</p>}
        {avisoErro}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setAberto(null)} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md bg-white">{t.cancelar}</button>
          <button type="submit" disabled={aGuardar || !configurado || pesoAnexos > MAX_ANEXOS || originais === 'a_buscar'} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">{aGuardar ? te.a_enviar : te.enviar}</button>
        </div>
      </form>
    )
  }

  function conversaItem(c: Email[]) {
    const ultimo = c[0]
    const chave = c[c.length - 1]._id
    const aberta = aResponder(c) || (abertos[`c${chave}`] ?? (ultimo === emails[emails.length - 1] || c.some(porLer)))
    return (
      <li key={chave} className="rounded-md border border-gray-200 overflow-hidden">
        <button type="button" onClick={() => setAbertos(a => ({ ...a, [`c${chave}`]: !aberta }))} aria-expanded={aberta} className="flex w-full items-start gap-2 p-3 text-left bg-white hover:bg-gray-50">
          <ChevronRightIcon className={`h-4 w-4 mt-1 shrink-0 text-gray-400 transition-transform ${aberta ? 'rotate-90' : ''}`} />
          <EnvelopeIcon className="h-4 w-4 mt-1 shrink-0 text-park-600" />
          <span className="flex-1 min-w-0">
            <span className="flex flex-wrap items-center gap-x-2">
              <span className={`min-w-0 break-words font-semibold ${c.some(porLer) ? 'text-blue-700' : 'text-gray-900'}`}>{assuntoBase(ultimo.assunto)}</span>
              {c.length > 1 && <span className="shrink-0 text-xs font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600">{c.length}</span>}
              {c.some(porLer) && <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">{te.novo}</span>}
              {!aberta && <span className="ml-auto shrink-0 text-xs text-gray-500">{dataHora(ultimo.data)}</span>}
            </span>
            {!aberta && <span className="block truncate text-sm text-gray-500"><span className="text-gray-700">{nomeDe(ultimo.de)}:</span> {resumo(ultimo)}</span>}
          </span>
        </button>
        {aberta && (
          <div className="space-y-2 p-2 border-t border-gray-200 bg-gray-50">
            {aResponder(c) && formEmail()}
            {c.map((e, i) => mensagem(e, abertos[e._id] ?? (i === 0 || porLer(e))))}
          </div>
        )}
      </li>
    )
  }

  function mensagem(e: Email, aberta: boolean) {
    const recebido = e.direcao === 'recebido'
    const inteiro = e.texto.replace(/\r\n/g, '\n').trim()
    const limpo = recebido ? semCitacao(e.texto) : inteiro
    const nome = nomeDe(e.de)
    return (
      <article key={e._id} className={`rounded-md border border-l-4 border-gray-200 bg-white ${recebido ? 'border-l-blue-400' : 'border-l-park-500'}`}>
        <div className="flex items-start gap-2 p-2.5">
          <button type="button" onClick={() => setAbertos(a => ({ ...a, [e._id]: !aberta }))} aria-expanded={aberta} className="flex flex-1 min-w-0 items-start gap-2.5 text-left">
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${recebido ? 'bg-blue-100 text-blue-800' : 'bg-park-100 text-park-800'}`}>{iniciais(nome)}</span>
            <span className="flex-1 min-w-0">
              <span className="block truncate text-sm font-semibold text-gray-900">{nome}{!recebido && e.utilizador?.nome && <span className="font-normal text-gray-500"> ({e.utilizador.nome})</span>}</span>
              {aberta
                ? <span className="block text-xs text-gray-500 break-words">{te.para}: {e.para}{e.cc ? ` · Cc: ${e.cc}` : ''}{e.bcc ? ` · Bcc: ${e.bcc}` : ''}</span>
                : <span className="block truncate text-xs text-gray-500">{resumo(e)}</span>}
            </span>
          </button>
          <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
            <span className="text-gray-500">{dataHora(e.data)}</span>
          </div>
        </div>
        {aberta && (
          <div className="px-3 pb-3">
            <p className="text-sm text-gray-800 whitespace-pre-wrap break-words">{abertos[`q${e._id}`] ? inteiro : limpo}</p>
            {limpo !== inteiro && <button type="button" onClick={() => setAbertos(a => ({ ...a, [`q${e._id}`]: !a[`q${e._id}`] }))} aria-expanded={!!abertos[`q${e._id}`]} title={te.citacao} aria-label={te.citacao} className="mt-2 px-2 leading-5 rounded bg-gray-100 text-gray-600 hover:bg-gray-200">•••</button>}
            {!!e.anexos?.length && (
              <ul className="flex flex-wrap gap-2 mt-2 text-xs text-gray-600">
                {e.anexos.map((a, i) => <li key={i} className="flex items-center gap-1 max-w-full"><PaperClipIcon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{a.nome}</span><span className="shrink-0 text-gray-400">{tamanho(a.tamanho)}</span></li>)}
              </ul>
            )}
            {configurado && !soVer && (
              <div className="flex flex-wrap gap-2 mt-3">
                {([
                  [te.responder, ArrowUturnLeftIcon, () => responder(e)],
                  ...(pessoasNaResposta(e, nosso) > 1 ? [[te.responder_todos, ArrowUturnLeftIcon, () => responder(e, true)] as const] : []),
                  [te.reencaminhar, ArrowUturnRightIcon, () => reencaminhar(e)],
                ] as const).map(([txt, Icone, fazer]) => (
                  <button key={txt} type="button" onClick={fazer} className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md border border-gray-300 bg-white text-park-800 hover:bg-park-50"><Icone className="h-3.5 w-3.5" />{txt}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </article>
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
            {tarefa && <input type="checkbox" checked={a.concluida} onChange={() => alternar(a)} disabled={soVer} aria-label={a.assunto} className="mt-0.5 h-4 w-4 accent-park-600" />}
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
