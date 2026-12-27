// A conta de email da The Park, alojada na OVH: enviar por SMTP e ler por IMAP.
// Configuração no .env.local e na Vercel (nunca no código):
//   EMAIL_UTILIZADOR=porto@thepark.pt
//   EMAIL_PASSWORD=palavra-passe desse email
//   EMAIL_NOME=The Park VR Porto
import { randomUUID } from 'crypto'
import { ImapFlow } from 'imapflow'
import nodemailer, { type SendMailOptions } from 'nodemailer'
import { simpleParser } from 'mailparser'
import { textoParaHtml, comMarca, textoComMarca, tituloDoAssunto } from './templates'

const SERVIDOR = 'ssl0.ovh.net' // enviar (465) e receber (993)

export function configEmail() {
  const utilizador = process.env.EMAIL_UTILIZADOR
  const password = process.env.EMAIL_PASSWORD
  if (!utilizador || !password) return null
  return { utilizador, password, nome: process.env.EMAIL_NOME || 'The Park VR Porto' }
}

/** Ligação à caixa de correio. Quem a abre (connect) fecha-a (logout). */
export function caixaDeCorreio() {
  const cfg = configEmail()
  if (!cfg) throw new Error('Email não configurado')
  const cliente = new ImapFlow({ host: SERVIDOR, port: 993, secure: true, connectionTimeout: 15_000, auth: { user: cfg.utilizador, pass: cfg.password }, logger: false })
  // Sem isto, a ligação cair a meio deitava o servidor abaixo
  cliente.on('error', e => console.error('Erro na caixa de correio:', e?.message ?? e))
  return cliente
}

/** O que se envia por SMTP não fica em lado nenhum: guarda uma cópia, com os anexos, na pasta Enviados. */
async function guardarNosEnviados(mensagem: SendMailOptions) {
  const { message } = await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail(mensagem)
  const cliente = caixaDeCorreio()
  await cliente.connect()
  try {
    const pasta = (await cliente.list()).find(p => p.specialUse === '\\Sent')
    if (!pasta) throw new Error('não encontrei a pasta Enviados')
    await cliente.append(pasta.path, message as Buffer, ['\\Seen'])
  } finally {
    await cliente.logout().catch(() => {})
  }
}

/** Os anexos de um email da caixa, para o reencaminhar (o Office só guarda os nomes): procura-o pelo Message-ID no INBOX
 *  (recebidos) ou nos Enviados. Sem as imagens que vão dentro do texto. null se o email já não estiver lá. */
export async function anexosDoOriginal(messageId: string, direcao: string) {
  const cliente = caixaDeCorreio()
  await cliente.connect()
  try {
    const pasta = direcao === 'recebido' ? 'INBOX' : (await cliente.list()).find(p => p.specialUse === '\\Sent')?.path
    if (!pasta) return null
    const trinco = await cliente.getMailboxLock(pasta)
    try {
      const [uid] = (await cliente.search({ header: { 'message-id': messageId } }, { uid: true })) || []
      const msg = uid ? await cliente.fetchOne(String(uid), { source: true }, { uid: true }) : null
      if (!msg || !msg.source) return null
      const email = await simpleParser(msg.source)
      return email.attachments.filter(x => x.filename && !x.related).map(x => ({ filename: x.filename as string, content: x.content, contentType: x.contentType }))
    } finally {
      trinco.release()
    }
  } finally {
    await cliente.logout().catch(() => {})
  }
}

/**
 * As imagens dos modelos (public/email e as que a equipa meteu) vão dentro do email. Num link, o Outlook bloqueia-as e o cliente vê quadrados brancos.
 * Se uma não se conseguir ler, essa fica com o link: o email tem de sair na mesma.
 */
export async function imagensDentro(html: string) {
  const nomes = Array.from(new Set(Array.from(html.matchAll(/src="https:\/\/office\.thepark\.pt\/email\/([\w.-]+)"/g), m => m[1])))
  const imagens: { filename: string; content: Buffer; cid: string; contentDisposition: 'inline' }[] = []
  await Promise.all(nomes.map(async nome => {
    const url = `https://office.thepark.pt/email/${nome}`
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const cid = `${nome}@thepark.pt`
      imagens.push({ filename: nome, content: Buffer.from(await r.arrayBuffer()), cid, contentDisposition: 'inline' })
      html = html.replaceAll(`src="${url}"`, `src="cid:${cid}"`)
    } catch (e) {
      console.error('Imagem do email ficou com o link:', nome, (e as Error)?.message)
    }
  }))
  return { html, imagens }
}

const ENDERECO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
/** "a@x.pt, b@y.pt" -> lista válida (no máximo 10), ou null se algum endereço for inválido */
export function enderecos(v: unknown): string[] | null {
  const lista = (typeof v === 'string' ? v.slice(0, 1000) : '').split(/[,;]/).map(s => s.trim()).filter(Boolean)
  return lista.length <= 10 && lista.every(e => ENDERECO.test(e)) ? lista : null
}

export async function enviarEmail(m: {
  para: string
  cc?: string
  bcc?: string
  assunto: string
  texto: string
  html?: string // sem isto, é o texto tal e qual
  inReplyTo?: string
  references?: string[]
  anexos?: { filename: string; content: Buffer; contentType?: string }[]
  cabecalhos?: Record<string, string>
  semCopia?: boolean // campanhas: não enche a pasta Enviados
}) {
  const cfg = configEmail()
  if (!cfg) throw new Error('Email não configurado')
  const transporte = nodemailer.createTransport({
    host: SERVIDOR,
    port: 465,
    secure: true,
    auth: { user: cfg.utilizador, pass: cfg.password },
  })
  // Todos levam o mesmo desenho (os modelos que já o trazem ficam iguais). Este é o que fica na conversa do Office, com os links das imagens
  const html = comMarca(m.html ?? textoParaHtml(m.texto), tituloDoAssunto(m.assunto))
  const comImagens = await imagensDentro(html)
  const mensagem: SendMailOptions = {
    messageId: `<${randomUUID()}@${cfg.utilizador.split('@')[1]}>`,
    date: new Date(),
    from: { name: cfg.nome, address: cfg.utilizador },
    to: m.para,
    cc: m.cc || undefined,
    bcc: m.bcc || undefined,
    subject: m.assunto,
    text: textoComMarca(m.texto),
    html: comImagens.html,
    inReplyTo: m.inReplyTo || undefined,
    references: m.references?.length ? m.references : undefined,
    attachments: [...(m.anexos ?? []), ...comImagens.imagens],
    headers: m.cabecalhos,
  }
  const info = await transporte.sendMail(mensagem)
  if (!m.semCopia) await guardarNosEnviados(mensagem).catch(e => console.error('Email enviado, mas sem cópia nos Enviados:', e?.message ?? e))
  return { messageId: info.messageId as string, de: `${cfg.nome} <${cfg.utilizador}>`, html }
}
