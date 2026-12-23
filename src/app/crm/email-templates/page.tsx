'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowPathIcon, CodeBracketIcon, DocumentDuplicateIcon, PhotoIcon, PlusIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { CAMPOS_TEMPLATE, MAX_HTML, preencherTemplate, textoParaHtml } from '@/lib/crm/templates'
import EmailHtml from '../EmailHtml'
import { enviarImagem, lerHtml } from './ficheiros'

type Template = { _id?: string; nome: string; descricao?: string; assunto: string; corpo: string; html?: string; idioma: 'pt' | 'en'; ativo: boolean; uso?: string }

const VAZIO: Template = { nome: '', assunto: '', corpo: '', idioma: 'pt', ativo: true }

// Dados de exemplo para a pré-visualização
const EXEMPLO = {
  nome: 'Ana', apelido: 'Silva', numero: 'ENQ-000123', dataPretendida: '2026-12-22', horaPretendida: '10:00',
  pessoas: 15, empresa: 'Empresa Exemplo', pacote: 'Festa VR', email: 'ana@exemplo.pt', telefone: '912 345 678', dataNascimento: '1990-05-14', voucher: 'PARK10', giftcard: 'GC-123', bloqueio: { hora: '10:00', minutos: 120, dias: 3, ate: '2026-12-20T18:00:00' }, responsavel: { nome: 'The Park VR Porto' }, remetente: 'Maria Silva',
}

// Emails que saem sozinhos: a explicação, o botão e (no carrinho) a lista do que o cliente escolheu
type Usos = Record<string, { nota: string; botao: string; reserva?: string; desconto?: string }>

const TXT = {
  pt: {
    titulo: 'Modelos de email', novo: 'Novo modelo', nome: 'Nome do modelo', idioma: 'Idioma', assunto: 'Assunto',
    corpo: 'Mensagem', estado: 'Estado', ativo: 'Ativo (a equipa vê)', inativo_op: 'Inativo (escondido)', inativos: 'Inativos: a equipa não os vê', guardar: 'Guardar', apagar: 'Apagar', vazio: 'Ainda não há modelos.',
    campos: 'Clique para inserir um campo:', previa: 'Pré-visualização (com dados de exemplo)', guardado: 'Guardado.',
    erro: 'Preencha o nome, o assunto e a mensagem.', confirmar: 'Apagar este modelo?', inativo: 'inativo',
    escolha: 'Escolha um modelo à esquerda ou crie um novo.',
    descricao: 'Descrição (só a equipa a vê)', mexer: 'É assim que o cliente o recebe. Clique no texto para o mudar, ou numa imagem para lhe mudar o tamanho.',
    clonar: 'Clonar', copia: '{n} (cópia)', clonado: 'Esta é a cópia. Mude o que quiser e carregue em Guardar.', a_guardar: 'A guardar…', a_apagar: 'A apagar…',
    imagem: 'Inserir imagem', html: 'Inserir ficheiro HTML', a_inserir: 'A inserir…', dica: 'Clique primeiro no sítio onde quer pôr, por exemplo na assinatura. Se o HTML tiver imagens à parte, escolha-as ao mesmo tempo.',
    sem_html: 'Escolha um ficheiro .html ou .htm.', erro_imagem: 'Não foi possível inserir a imagem. Use um ficheiro PNG, JPG ou GIF.', erro_html: 'Não foi possível ler este ficheiro.', falhou: 'Não foi possível guardar. Tente outra vez.', grande: 'O modelo ficou grande demais. Use um HTML mais pequeno.',
    faltam: 'Imagens que não vieram com o ficheiro: {n}. Insira-as com o botão "Inserir imagem".', com_link: 'Imagens que ficaram noutro site: {n}. O Outlook pode não as mostrar ao cliente: insira-as com o botão "Inserir imagem".',
    usos: {
      pre_reserva: { nota: 'Este email é enviado sozinho ao cliente quando se bloqueiam as horas. O {{botao}} é o botão "Ver e confirmar a pré-reserva". No fim vão sempre a morada, o email e o telefone.', botao: '[ Ver e confirmar a pré-reserva ]' },
      carrinho: { nota: 'Este email é enviado sozinho 1 hora depois de alguém começar uma reserva no site e não pagar. O {{reserva}} é o que escolheu e o {{botao}} é o botão "Concluir a reserva". O {{desconto}} é o código de desconto, só para quem aceitou novidades e se estiver ligado na página Códigos (sem {{desconto}}, vai antes do botão). No fim vão sempre a morada, o email e o telefone.', botao: '[ Concluir a reserva ]', reserva: '- The Break-In, 20/12/2026 às 15:00, 4 pessoas\nTotal: 100,00 €', desconto: 'Para ajudar a decidir, oferecemos-lhe 10% de desconto: use o código VOLTA-7K2Q4M ao finalizar a compra, até 28/12/2026. Só pode ser usado uma vez e não vale para cartões presente.' },
    } as Usos,
  },
  en: {
    titulo: 'Email Templates', novo: 'New Template', nome: 'Template name', idioma: 'Language', assunto: 'Subject',
    corpo: 'Body', estado: 'Status', ativo: 'Active (team sees it)', inativo_op: 'Inactive (hidden)', inativos: 'Inactive: hidden from the team', guardar: 'Save', apagar: 'Delete', vazio: 'No templates yet.',
    campos: 'Click to insert a merge field:', previa: 'Preview (sample data)', guardado: 'Saved.',
    erro: 'Fill in the name, subject and body.', confirmar: 'Delete this template?', inativo: 'inactive',
    escolha: 'Pick a template on the left or create a new one.',
    descricao: 'Description (team only)', mexer: 'This is what the customer gets. Click the text to change it, or an image to resize it.',
    clonar: 'Clone', copia: '{n} (copy)', clonado: 'This is the copy. Change what you need and press Save.', a_guardar: 'Saving…', a_apagar: 'Deleting…',
    imagem: 'Insert image', html: 'Insert HTML file', a_inserir: 'Inserting…', dica: 'First click where you want it, for example in the signature. If the HTML has separate images, pick them at the same time.',
    sem_html: 'Pick an .html or .htm file.', erro_imagem: 'Could not insert the image. Use a PNG, JPG or GIF file.', erro_html: 'Could not read this file.', falhou: 'Could not save. Try again.', grande: 'The template is too big. Use a smaller HTML.',
    faltam: 'Images that did not come with the file: {n}. Add them with "Insert image".', com_link: 'Images still on another website: {n}. Outlook may not show them to the customer: add them with "Insert image".',
    usos: {
      pre_reserva: { nota: 'This email is sent to the customer when a slot is held. {{botao}} is the "Review and confirm" button. Our address, email and phone always go at the end.', botao: '[ Review and confirm ]' },
      carrinho: { nota: 'This email is sent 1 hour after someone starts a booking on the website and does not pay. {{reserva}} is what they chose and {{botao}} is the "Concluir a reserva" button. {{desconto}} is the discount code, only for people who accepted news and if it is on in the Codes page (without {{desconto}}, it goes before the button). Our address, email and phone always go at the end.', botao: '[ Concluir a reserva ]', reserva: '- The Break-In, 20/12/2026 às 15:00, 4 pessoas\nTotal: 100,00 €', desconto: 'Para ajudar a decidir, oferecemos-lhe 10% de desconto: use o código VOLTA-7K2Q4M ao finalizar a compra, até 28/12/2026. Só pode ser usado uma vez e não vale para cartões presente.' },
    } as Usos,
  },
}

export default function EmailTemplates() {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const [lista, setLista] = useState<Template[]>([])
  const [atual, setAtual] = useState<Template | null>(null)
  const [aviso, setAviso] = useState('')
  const [aFazer, setAFazer] = useState<'' | 'guardar' | 'apagar' | 'imagem' | 'html'>('')
  const [versao, setVersao] = useState(0) // muda quando se abre outro modelo, para o editor começar de novo
  const cursorRef = useRef<number | null>(null) // onde se estava a escrever no modelo só com texto; null = no fim
  const corpoRef = useRef<HTMLTextAreaElement>(null)
  const molduraRef = useRef<HTMLIFrameElement>(null)
  const uso = atual?.uso ? t.usos[atual.uso] : undefined

  const carregar = useCallback(async () => {
    const r = await fetch('/api/crm/email-templates')
    if (r.ok) setLista(await r.json())
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const mudar = <K extends keyof Template>(k: K, v: Template[K]) => setAtual(a => (a ? { ...a, [k]: v } : a))

  const abrir = (m: Template, nota = '') => { setAtual(m); setAviso(nota); setVersao(v => v + 1); cursorRef.current = null }

  // Mete HTML onde está o cursor (sem cursor, no fim). bloco = não cabe a meio de um parágrafo, vai para baixo dele
  const meter = (novo: string, bloco: boolean) => {
    const d = molduraRef.current?.contentDocument
    if (!d?.body) {
      const corte = cursorRef.current ?? Infinity
      setAtual(a => {
        if (!a) return a
        const [antes, depois] = [a.corpo.slice(0, corte), a.corpo.slice(corte)]
        return { ...a, html: (antes.trim() && textoParaHtml(antes)) + novo + (depois.trim() && textoParaHtml(depois)) }
      })
      return
    }
    const sel = d.getSelection()
    const r = sel?.rangeCount && d.body.contains(sel.getRangeAt(0).endContainer) ? sel.getRangeAt(0) : null
    const aqui = r && (r.endContainer.nodeType === 1 ? r.endContainer as Element : r.endContainer.parentElement)
    const pedaco = d.createRange().createContextualFragment(novo)
    const paragrafo = bloco && aqui?.closest('p,h1,h2,h3,h4,ul,ol')
    if (paragrafo) paragrafo.after(pedaco)
    else if (r) { r.collapse(false); r.insertNode(pedaco) }
    else d.body.append(pedaco)
    d.dispatchEvent(new Event('input')) // o EmailHtml passa a mudança para o modelo
  }

  const meterImagem = async (f: File) => {
    setAFazer('imagem')
    setAviso('')
    try {
      const { url, largura } = await enviarImagem(f)
      const n = Math.min(largura, 300)
      meter(`<img src="${url}" alt="" width="${n}" style="width:${n}px;max-width:100%;height:auto">`, false)
    } catch { setAviso(t.erro_imagem) }
    setAFazer('')
  }

  const meterHtml = async (fs: File[]) => {
    const ficheiro = fs.find(f => /\.html?$/i.test(f.name))
    if (!ficheiro) return setAviso(t.sem_html)
    setAFazer('html')
    setAviso('')
    try {
      const { html, faltam, comLink } = await lerHtml(ficheiro, fs.filter(f => f !== ficheiro))
      if (html.length > MAX_HTML) setAviso(t.grande)
      else {
        meter(html, true)
        setAviso([faltam && t.faltam.replace('{n}', String(faltam)), comLink && t.com_link.replace('{n}', String(comLink))].filter(Boolean).join(' '))
      }
    } catch { setAviso(t.erro_html) }
    setAFazer('')
  }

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
    if ((atual.html?.length ?? 0) > MAX_HTML) return setAviso(t.grande)
    setAviso('')
    setAFazer('guardar')
    const r = await fetch(atual._id ? `/api/crm/email-templates/${atual._id}` : '/api/crm/email-templates', {
      method: atual._id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(atual),
    }).catch(() => null)
    setAFazer('')
    if (!r?.ok) return setAviso(r?.status === 400 ? t.erro : t.falhou)
    const j = await r.json()
    if (!atual._id) setAtual(a => (a ? { ...a, _id: j._id } : a))
    setAviso(t.guardado)
    carregar()
  }

  const apagar = async () => {
    if (!atual?._id || !confirm(t.confirmar)) return
    setAFazer('apagar')
    const r = await fetch(`/api/crm/email-templates/${atual._id}`, { method: 'DELETE' }).catch(() => null)
    setAFazer('')
    if (!r?.ok) return setAviso(t.falhou)
    setAtual(null)
    carregar()
  }

  const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <section className="bg-white rounded-lg border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex items-center">
          <h1 className="text-xl font-bold text-gray-900 mr-auto">{t.titulo}</h1>
          <button onClick={() => abrir({ ...VAZIO })} disabled={!!aFazer} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-60">
            <PlusIcon className="h-4 w-4" />
            {t.novo}
          </button>
        </div>
        {lista.length === 0 ? (
          <p className="p-4 text-sm text-gray-400">{t.vazio}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {[...lista.filter(x => x.ativo), ...lista.filter(x => !x.ativo)].map((tp, i, todos) => (
              <li key={tp._id}>
                {!tp.ativo && (i === 0 || todos[i - 1].ativo) && <p className="px-4 pt-4 pb-1 text-xs font-semibold text-amber-800">{t.inativos}</p>}
                <button
                  onClick={() => abrir(tp)}
                  disabled={!!aFazer}
                  className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 ${tp.ativo ? '' : 'opacity-60'} ${atual?._id === tp._id ? 'bg-park-50' : ''}`}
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
            {aviso && <p role="status" className="text-sm bg-park-50 text-park-800 border border-park-100 rounded-md px-3 py-2">{aviso}</p>}
            {uso && <p className="text-sm bg-amber-50 text-amber-900 rounded-md px-3 py-2">{uso.nota}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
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
              {!atual.uso && (
                <label className="block">
                  <span className="block text-xs font-medium text-gray-600 mb-1">{t.estado}</span>
                  <select value={atual.ativo ? '1' : ''} onChange={e => mudar('ativo', !!e.target.value)} className={`${campo} ${atual.ativo ? '' : 'bg-amber-50 text-amber-900'}`}>
                    <option value="1">{t.ativo}</option>
                    <option value="">{t.inativo_op}</option>
                  </select>
                </label>
              )}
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
                  <button key={c.campo} type="button" title={c.descricao.split(' / ').at(language === 'en' ? -1 : 0)} onClick={() => inserir(c.campo)} className="px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-700 hover:bg-park-100">
                    {`{{${c.campo}}}`}
                  </button>
                ))}
              </div>
            </div>
            {/* Os emails automáticos são montados pelo sistema, só com texto */}
            {!atual.uso && (
              <div className="flex flex-wrap items-center gap-2">
                {([['imagem', PhotoIcon, 'image/*', (fs: File[]) => meterImagem(fs[0])], ['html', CodeBracketIcon, '.html,.htm,image/*', meterHtml]] as const).map(([qual, Icone, aceita, fazer]) => (
                  <label key={qual} className={`flex items-center gap-1.5 px-3 py-1.5 text-sm border border-park-300 text-park-800 rounded-md focus-within:ring-2 focus-within:ring-park-500 ${aFazer ? 'opacity-60' : 'cursor-pointer hover:bg-park-50'}`}>
                    {aFazer === qual ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : <Icone className="h-4 w-4" />}
                    {aFazer === qual ? t.a_inserir : t[qual]}
                    <input type="file" accept={aceita} multiple={qual === 'html'} disabled={!!aFazer} className="sr-only"
                      onChange={e => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; if (fs.length) fazer(fs) }} />
                  </label>
                ))}
                <p className="text-xs text-gray-500 basis-full">{t.dica}</p>
              </div>
            )}
            {atual.html ? (
              <div>
                <p className="text-xs text-gray-600 mb-1">{t.mexer}</p>
                <EmailHtml key={versao} moldura={molduraRef} html={atual.html} titulo={t.corpo} aoMudar={(html, corpo) => setAtual(a => (a ? { ...a, html, corpo } : a))} />
              </div>
            ) : (
              <label className="block">
                <span className="block text-xs font-medium text-gray-600 mb-1">{t.corpo}</span>
                <textarea ref={corpoRef} value={atual.corpo} onChange={e => mudar('corpo', e.target.value)} onBlur={e => { cursorRef.current = e.target.selectionEnd }} maxLength={20000} rows={12} className={campo} />
              </label>
            )}

            {!atual.html && <div className="border border-gray-200 rounded-md">
              <p className="px-3 py-1.5 text-xs text-gray-500 border-b border-gray-200 bg-gray-50">{t.previa}</p>
              <div className="p-3 text-sm">
                <p className="font-semibold text-gray-900">{preencherTemplate(atual.assunto, EXEMPLO)}</p>
                <p className="mt-2 whitespace-pre-wrap text-gray-800">{preencherTemplate(atual.corpo, { ...EXEMPLO, idioma: atual.idioma, ...(atual.uso === 'carrinho' && { remetente: '' }) }).replace(/\{\{\s*botao\s*\}\}/g, uso?.botao ?? '').replace(/\{\{\s*reserva\s*\}\}/g, uso?.reserva ?? '{{reserva}}').replace(/\{\{\s*desconto\s*\}\}/g, uso?.desconto ?? '{{desconto}}')}</p>
              </div>
            </div>}

            <div className="flex justify-end gap-2">
              {atual._id && !atual.uso && <button onClick={apagar} disabled={!!aFazer} className="px-4 py-1.5 text-sm border border-red-300 text-red-700 rounded-md hover:bg-red-50 disabled:opacity-60">{aFazer === 'apagar' ? t.a_apagar : t.apagar}</button>}
              {atual._id && !atual.uso && (
                <button onClick={() => abrir({ ...atual, _id: undefined, nome: t.copia.replace('{n}', atual.nome.slice(0, 110)) }, t.clonado)} disabled={!!aFazer} className="flex items-center gap-1.5 px-4 py-1.5 text-sm border border-gray-300 text-gray-800 rounded-md hover:bg-gray-50 disabled:opacity-60">
                  <DocumentDuplicateIcon className="h-4 w-4" />{t.clonar}
                </button>
              )}
              <button onClick={guardar} disabled={!!aFazer} className="px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-60">{aFazer === 'guardar' ? t.a_guardar : t.guardar}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
