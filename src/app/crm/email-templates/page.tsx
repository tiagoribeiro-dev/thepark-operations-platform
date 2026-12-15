'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PlusIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { CAMPOS_TEMPLATE, preencherTemplate } from '@/lib/crm/templates'
import EmailHtml from '../EmailHtml'

type Template = { _id?: string; nome: string; descricao?: string; assunto: string; corpo: string; html?: string; idioma: 'pt' | 'en'; ativo: boolean; uso?: string }

const VAZIO: Template = { nome: '', assunto: '', corpo: '', idioma: 'pt', ativo: true }

// Dados de exemplo para a pré-visualização
const EXEMPLO = {
  nome: 'Ana', apelido: 'Silva', numero: 'ENQ-000123', dataPretendida: '2026-12-22', horaPretendida: '10:00',
  pessoas: 15, empresa: 'Empresa Exemplo', pacote: 'Festa VR', email: 'ana@exemplo.pt', telefone: '912 345 678', dataNascimento: '1990-05-14', voucher: 'PARK10', giftcard: 'GC-123', bloqueio: { hora: '10:00', minutos: 120, dias: 3, ate: '2026-12-20T18:00:00' }, responsavel: { nome: 'The Park VR Porto' },
}

// Emails que saem sozinhos: a explicação, o botão e (no carrinho) a lista do que o cliente escolheu
type Usos = Record<string, { nota: string; botao: string; reserva?: string }>

const TXT = {
  pt: {
    titulo: 'Modelos de email', novo: 'Novo modelo', nome: 'Nome do modelo', idioma: 'Idioma', assunto: 'Assunto',
    corpo: 'Mensagem', ativo: 'Ativo (aparece ao escrever emails)', guardar: 'Guardar', apagar: 'Apagar', vazio: 'Ainda não há modelos.',
    campos: 'Clique para inserir um campo:', previa: 'Pré-visualização (com dados de exemplo)', guardado: 'Guardado.',
    erro: 'Preencha o nome, o assunto e a mensagem.', confirmar: 'Apagar este modelo?', inativo: 'inativo',
    escolha: 'Escolha um modelo à esquerda ou crie um novo.',
    descricao: 'Descrição (só a equipa a vê)', mexer: 'É assim que o cliente o recebe. Clique no texto para o mudar.',
    usos: {
      pre_reserva: { nota: 'Este email é enviado sozinho ao cliente quando se bloqueiam as horas. O {{botao}} é o botão "Ver e confirmar a pré-reserva". No fim vão sempre a morada, o email e o telefone.', botao: '[ Ver e confirmar a pré-reserva ]' },
      carrinho: { nota: 'Este email é enviado sozinho 1 hora depois de alguém começar uma reserva no site e não pagar. O {{reserva}} é o que escolheu e o {{botao}} é o botão "Concluir a reserva". No fim vão sempre a morada, o email e o telefone.', botao: '[ Concluir a reserva ]', reserva: '- The Break-In, 20/12/2026 às 15:00, 4 pessoas\nTotal: 100,00 €' },
    } as Usos,
  },
  en: {
    titulo: 'Email Templates', novo: 'New Template', nome: 'Template name', idioma: 'Language', assunto: 'Subject',
    corpo: 'Body', ativo: 'Active (shown when writing emails)', guardar: 'Save', apagar: 'Delete', vazio: 'No templates yet.',
    campos: 'Click to insert a merge field:', previa: 'Preview (sample data)', guardado: 'Saved.',
    erro: 'Fill in the name, subject and body.', confirmar: 'Delete this template?', inativo: 'inactive',
    escolha: 'Pick a template on the left or create a new one.',
    descricao: 'Description (team only)', mexer: 'This is what the customer gets. Click the text to change it.',
    usos: {
      pre_reserva: { nota: 'This email is sent to the customer when a slot is held. {{botao}} is the "Review and confirm" button. Our address, email and phone always go at the end.', botao: '[ Review and confirm ]' },
      carrinho: { nota: 'This email is sent 1 hour after someone starts a booking on the website and does not pay. {{reserva}} is what they chose and {{botao}} is the "Concluir a reserva" button. Our address, email and phone always go at the end.', botao: '[ Concluir a reserva ]', reserva: '- The Break-In, 20/12/2026 às 15:00, 4 pessoas\nTotal: 100,00 €' },
    } as Usos,
  },
}

export default function EmailTemplates() {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const [lista, setLista] = useState<Template[]>([])
  const [atual, setAtual] = useState<Template | null>(null)
  const [aviso, setAviso] = useState('')
  const corpoRef = useRef<HTMLTextAreaElement>(null)
  const molduraRef = useRef<HTMLIFrameElement>(null)
  const uso = atual?.uso ? t.usos[atual.uso] : undefined

  const carregar = useCallback(async () => {
    const r = await fetch('/api/crm/email-templates')
    if (r.ok) setLista(await r.json())
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const mudar = <K extends keyof Template>(k: K, v: Template[K]) => setAtual(a => (a ? { ...a, [k]: v } : a))

  // Insere {{campo}} onde está o cursor na mensagem
  const inserir = (campo: string) => {
    const d = molduraRef.current?.contentDocument
    if (d) {
      d.body.focus()
      d.execCommand('insertText', false, `{{${campo}}}`)
      return
    }
    const el = corpoRef.current
    if (!el || !atual) return
    const marca = `{{${campo}}}`
    const ini = el.selectionStart ?? atual.corpo.length
    const fim = el.selectionEnd ?? ini
    mudar('corpo', atual.corpo.slice(0, ini) + marca + atual.corpo.slice(fim))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + marca.length, ini + marca.length) })
  }

  const guardar = async () => {
    if (!atual) return
    setAviso('')
    const r = await fetch(atual._id ? `/api/crm/email-templates/${atual._id}` : '/api/crm/email-templates', {
      method: atual._id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(atual),
    })
    if (!r.ok) return setAviso(t.erro)
    const j = await r.json()
    if (!atual._id) setAtual({ ...atual, _id: j._id })
    setAviso(t.guardado)
    carregar()
  }

  const apagar = async () => {
    if (!atual?._id || !confirm(t.confirmar)) return
    await fetch(`/api/crm/email-templates/${atual._id}`, { method: 'DELETE' })
    setAtual(null)
    carregar()
  }

  const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <section className="bg-white rounded-lg border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex items-center">
          <h1 className="text-xl font-bold text-gray-900 mr-auto">{t.titulo}</h1>
          <button onClick={() => { setAtual({ ...VAZIO }); setAviso('') }} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">
            <PlusIcon className="h-4 w-4" />
            {t.novo}
          </button>
        </div>
        {lista.length === 0 ? (
          <p className="p-4 text-sm text-gray-400">{t.vazio}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {lista.map(tp => (
              <li key={tp._id}>
                <button
                  onClick={() => { setAtual(tp); setAviso('') }}
                  className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 ${atual?._id === tp._id ? 'bg-park-50' : ''}`}
                >
                  <span className="font-medium text-gray-900">{tp.nome}</span>
                  <span className="ml-2 text-xs text-gray-500 uppercase">{tp.idioma}</span>
                  {!tp.ativo && <span className="ml-2 text-xs text-amber-700">({t.inativo})</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="lg:col-span-2 bg-white rounded-lg border border-gray-200 p-5">
        {!atual ? (
          <p className="text-sm text-gray-400">{t.escolha}</p>
        ) : (
          <div className="space-y-4">
            {aviso && <p className="text-sm bg-park-50 text-park-800 border border-park-100 rounded-md px-3 py-2">{aviso}</p>}
            {uso && <p className="text-sm bg-amber-50 text-amber-900 rounded-md px-3 py-2">{uso.nota}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block sm:col-span-2">
                <span className="block text-xs font-medium text-gray-600 mb-1">{t.nome}</span>
                <input value={atual.nome} onChange={e => mudar('nome', e.target.value)} maxLength={120} className={campo} />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-gray-600 mb-1">{t.idioma}</span>
                <select value={atual.idioma} disabled={!!atual.uso} onChange={e => mudar('idioma', e.target.value as 'pt' | 'en')} className={campo}>
                  <option value="pt">Português</option>
                  <option value="en">English</option>
                </select>
              </label>
            </div>
            {!uso && (
              <label className="block">
                <span className="block text-xs font-medium text-gray-600 mb-1">{t.descricao}</span>
                <input value={atual.descricao ?? ''} onChange={e => mudar('descricao', e.target.value)} maxLength={500} className={campo} />
              </label>
            )}
            <label className="block">
              <span className="block text-xs font-medium text-gray-600 mb-1">{t.assunto}</span>
              <input value={atual.assunto} onChange={e => mudar('assunto', e.target.value)} maxLength={300} className={campo} />
            </label>
            <div>
              <p className="text-xs text-gray-600 mb-1">{t.campos}</p>
              <div className="flex flex-wrap gap-1.5">
                {[...CAMPOS_TEMPLATE, ...(uso ? [{ campo: 'botao', descricao: uso.botao }] : []), ...(uso?.reserva ? [{ campo: 'reserva', descricao: uso.reserva }] : [])].map(c => (
                  <button key={c.campo} type="button" title={c.descricao} onClick={() => inserir(c.campo)} className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-700 hover:bg-park-100">
                    {`{{${c.campo}}}`}
                  </button>
                ))}
              </div>
            </div>
            {atual.html ? (
              <div>
                <p className="text-xs text-gray-600 mb-1">{t.mexer}</p>
                <EmailHtml key={atual._id} moldura={molduraRef} html={atual.html} titulo={t.corpo} aoMudar={(html, corpo) => setAtual(a => (a ? { ...a, html, corpo } : a))} />
              </div>
            ) : (
              <label className="block">
                <span className="block text-xs font-medium text-gray-600 mb-1">{t.corpo}</span>
                <textarea ref={corpoRef} value={atual.corpo} onChange={e => mudar('corpo', e.target.value)} maxLength={20000} rows={12} className={campo} />
              </label>
            )}
            {!atual.uso && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={atual.ativo} onChange={e => mudar('ativo', e.target.checked)} className="h-4 w-4 accent-park-600" />
                {t.ativo}
              </label>
            )}

            {!atual.html && <div className="border border-gray-200 rounded-md">
              <p className="px-3 py-1.5 text-xs text-gray-500 border-b border-gray-200 bg-gray-50">{t.previa}</p>
              <div className="p-3 text-sm">
                <p className="font-semibold text-gray-900">{preencherTemplate(atual.assunto, EXEMPLO)}</p>
                <p className="mt-2 whitespace-pre-wrap text-gray-800">{preencherTemplate(atual.corpo, { ...EXEMPLO, idioma: atual.idioma }).replace(/\{\{\s*botao\s*\}\}/g, uso?.botao ?? '').replace(/\{\{\s*reserva\s*\}\}/g, uso?.reserva ?? '{{reserva}}')}</p>
              </div>
            </div>}

            <div className="flex justify-end gap-2">
              {atual._id && !atual.uso && <button onClick={apagar} className="px-4 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50">{t.apagar}</button>}
              <button onClick={guardar} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700">{t.guardar}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
