'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowPathIcon, EnvelopeIcon, ArrowUturnLeftIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { preencherTemplate } from '@/lib/crm/templates'

type Email = {
  _id: string; direcao: 'enviado' | 'recebido'; de: string; para: string; cc?: string; assunto: string
  texto: string; data: string; utilizador?: { nome?: string }
}
type Template = { _id: string; nome: string; assunto: string; corpo: string; idioma: string }

const TXT = {
  pt: {
    titulo: 'Emails', novo: 'Novo email', atualizar: 'Atualizar', vazio: 'Ainda não há emails trocados com este cliente.',
    nao_config: 'O email ainda não está ligado: falta a palavra-passe de aplicação do Gmail no servidor. Até lá não dá para enviar nem receber.',
    erro_sinc: 'Não foi possível ir buscar emails novos ao Gmail agora.',
    template: 'Template', sem_template: '— Sem template —', para: 'Para', cc: 'Cc', assunto: 'Assunto', mensagem: 'Mensagem',
    enviar: 'Enviar', cancelar: 'Cancelar', a_enviar: 'A enviar...', enviado: 'Enviado', recebido: 'Recebido', responder: 'Responder',
    erro_envio: 'O email não foi enviado. Verifique os endereços e tente de novo.', invalido: 'Verifique o Para, o Assunto e a Mensagem.',
    de: 'De', mais: 'Ver mais', menos: 'Ver menos', por: 'por',
  },
  en: {
    titulo: 'Emails', novo: 'New email', atualizar: 'Refresh', vazio: 'No emails exchanged with this customer yet.',
    nao_config: 'Email is not connected yet: the Gmail app password is missing on the server. Sending and receiving are off until then.',
    erro_sinc: 'Could not fetch new emails from Gmail right now.',
    template: 'Template', sem_template: '— No template —', para: 'To', cc: 'Cc', assunto: 'Subject', mensagem: 'Body',
    enviar: 'Send', cancelar: 'Cancel', a_enviar: 'Sending...', enviado: 'Sent', recebido: 'Received', responder: 'Reply',
    erro_envio: 'The email was not sent. Check the addresses and try again.', invalido: 'Check To, Subject and Body.',
    de: 'From', mais: 'Show more', menos: 'Show less', por: 'by',
  },
}

/** Tira a parte citada das respostas ("Em ... escreveu:" / "On ... wrote:" e linhas com ">") */
function semCitacao(texto: string) {
  const linhas = texto.split(/\r?\n/)
  const corte = linhas.findIndex(l => /^(Em|On) .+(escreveu|wrote):\s*$/.test(l.trim()) || /^-{2,}\s*Original Message/i.test(l.trim()))
  return (corte > 0 ? linhas.slice(0, corte) : linhas).filter(l => !l.startsWith('>')).join('\n').trim()
}

export default function PainelEmails({ enquiryId, enquiry, aoEnviar }: { enquiryId: string; enquiry: any; aoEnviar: () => void }) {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const [emails, setEmails] = useState<Email[]>([])
  const [configurado, setConfigurado] = useState(true)
  const [erroSinc, setErroSinc] = useState(false)
  const [aAtualizar, setAAtualizar] = useState(false)
  const [templates, setTemplates] = useState<Template[]>([])
  const [compor, setCompor] = useState<null | { para: string; cc: string; assunto: string; corpo: string; templateId: string; respondeA: string }>(null)
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})

  const carregar = useCallback(async (forcar = false) => {
    setAAtualizar(true)
    try {
      const r = await fetch(`/api/crm/enquiries/${enquiryId}/emails${forcar ? '?atualizar=1' : ''}`)
      if (r.ok) {
        const j = await r.json()
        setEmails(j.emails)
        setConfigurado(j.configurado)
        setErroSinc(j.erroSincronizar)
      }
    } finally {
      setAAtualizar(false)
    }
  }, [enquiryId])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    fetch('/api/crm/email-templates?ativos=1').then(r => (r.ok ? r.json() : [])).then(setTemplates).catch(() => {})
  }, [])

  const novo = () => {
    setErro('')
    setCompor({ para: enquiry.email ?? '', cc: '', assunto: '', corpo: '', templateId: '', respondeA: '' })
  }

  const responder = (e: Email) => {
    setErro('')
    const endereco = e.de.match(/<([^>]+)>/)?.[1] ?? e.de
    setCompor({
      para: endereco,
      cc: '',
      assunto: /^re:/i.test(e.assunto) ? e.assunto : `Re: ${e.assunto}`,
      corpo: '',
      templateId: '',
      respondeA: e._id,
    })
  }

  const escolherTemplate = (id: string) => {
    const tp = templates.find(x => x._id === id)
    setCompor(c => c && (tp
      ? { ...c, templateId: id, assunto: c.respondeA ? c.assunto : preencherTemplate(tp.assunto, enquiry), corpo: preencherTemplate(tp.corpo, enquiry) }
      : { ...c, templateId: '' }))
  }

  const enviar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!compor) return
    if (!compor.para.trim() || !compor.assunto.trim() || !compor.corpo.trim()) return setErro(t.invalido)
    setAEnviar(true)
    setErro('')
    const r = await fetch(`/api/crm/enquiries/${enquiryId}/emails`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(compor),
    })
    setAEnviar(false)
    if (!r.ok) {
      const j = await r.json().catch(() => ({}))
      return setErro(j.error === 'email_invalido' ? t.invalido : t.erro_envio)
    }
    setCompor(null)
    await carregar()
    aoEnviar()
  }

  const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

  return (
    <section className="bg-white rounded-lg border border-gray-200 p-5">
      <div className="flex items-center gap-2 mb-3">
        <EnvelopeIcon className="h-5 w-5 text-park-600" />
        <h2 className="font-semibold text-gray-800 mr-auto">{t.titulo} ({emails.length})</h2>
        <button onClick={() => carregar(true)} disabled={aAtualizar || !configurado} className="flex items-center gap-1 px-2 py-1 text-xs border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-40">
          <ArrowPathIcon className={`h-3.5 w-3.5 ${aAtualizar ? 'animate-spin' : ''}`} />
          {t.atualizar}
        </button>
        <button onClick={novo} disabled={!configurado} className="px-3 py-1 text-xs bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-40">{t.novo}</button>
      </div>

      {!configurado && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-3">{t.nao_config}</p>}
      {erroSinc && <p className="text-xs text-amber-700 mb-2">{t.erro_sinc}</p>}

      {compor && (
        <form onSubmit={enviar} className="space-y-3 mb-5 bg-gray-50 border border-gray-200 rounded-md p-4">
          {erro && <p className="text-sm text-red-700">{erro}</p>}
          <label className="block">
            <span className="block text-xs text-gray-600 mb-1">{t.template}</span>
            <select value={compor.templateId} onChange={e => escolherTemplate(e.target.value)} className={campo}>
              <option value="">{t.sem_template}</option>
              {templates.map(tp => <option key={tp._id} value={tp._id}>{tp.nome} ({tp.idioma})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.para}</span>
              <input value={compor.para} onChange={e => setCompor({ ...compor, para: e.target.value })} className={campo} />
            </label>
            <label className="block">
              <span className="block text-xs text-gray-600 mb-1">{t.cc}</span>
              <input value={compor.cc} onChange={e => setCompor({ ...compor, cc: e.target.value })} className={campo} />
            </label>
          </div>
          <label className="block">
            <span className="block text-xs text-gray-600 mb-1">{t.assunto}</span>
            <input value={compor.assunto} onChange={e => setCompor({ ...compor, assunto: e.target.value })} maxLength={300} className={campo} />
          </label>
          <label className="block">
            <span className="block text-xs text-gray-600 mb-1">{t.mensagem}</span>
            <textarea value={compor.corpo} onChange={e => setCompor({ ...compor, corpo: e.target.value })} rows={10} maxLength={50000} className={campo} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCompor(null)} className="px-4 py-1.5 text-sm border border-gray-300 rounded-md bg-white">{t.cancelar}</button>
            <button type="submit" disabled={aEnviar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
              {aEnviar ? t.a_enviar : t.enviar}
            </button>
          </div>
        </form>
      )}

      {emails.length === 0 ? (
        <p className="text-sm text-gray-400">{t.vazio}</p>
      ) : (
        <ul className="space-y-3">
          {emails.map(e => {
            const recebido = e.direcao === 'recebido'
            const texto = recebido ? semCitacao(e.texto) : e.texto
            const longo = texto.length > 400
            const aberto = abertos[e._id]
            return (
              <li key={e._id} className={`rounded-md border p-3 ${recebido ? 'border-blue-200 bg-blue-50/40 mr-6' : 'border-park-200 bg-park-50/40 ml-6'}`}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span className={`font-semibold px-2 py-0.5 rounded-full ${recebido ? 'bg-blue-100 text-blue-800' : 'bg-park-100 text-park-800'}`}>
                    {recebido ? t.recebido : t.enviado}
                  </span>
                  <span className="truncate">{t.de}: {e.de}</span>
                  {!recebido && e.utilizador?.nome && <span>· {t.por} {e.utilizador.nome}</span>}
                  <span className="ml-auto whitespace-nowrap">{new Date(e.data).toLocaleString('pt-PT')}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1 truncate">{t.para}: {e.para}{e.cc ? ` · Cc: ${e.cc}` : ''}</p>
                <p className="font-medium text-gray-900 mt-1 break-words">{e.assunto}</p>
                <p className="text-sm text-gray-800 whitespace-pre-wrap break-words mt-1">{longo && !aberto ? `${texto.slice(0, 400)}…` : texto}</p>
                <div className="flex gap-3 mt-2">
                  {longo && (
                    <button onClick={() => setAbertos(a => ({ ...a, [e._id]: !aberto }))} className="text-xs text-park-700 hover:underline">
                      {aberto ? t.menos : t.mais}
                    </button>
                  )}
                  {recebido && configurado && (
                    <button onClick={() => responder(e)} className="flex items-center gap-1 text-xs text-park-700 hover:underline">
                      <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                      {t.responder}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
