// A conta de email da The Park, alojada na OVH: enviar por SMTP e ler por IMAP.
// Configuração no .env.local e na Vercel (nunca no código):
//   EMAIL_UTILIZADOR=porto@thepark.pt
//   EMAIL_PASSWORD=palavra-passe desse email
//   EMAIL_NOME=The Park VR Porto
import { randomUUID } from 'crypto'
import { ImapFlow } from 'imapflow'
import nodemailer, { type SendMailOptions } from 'nodemailer'
import { escapar } from './templates'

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

/** Texto simples -> HTML (mantém parágrafos e quebras de linha). */
export const textoParaHtml = (texto: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${escapar(texto).replace(/\r?\n/g, '<br>')}</div>`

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
  const html = m.html ?? textoParaHtml(m.texto)
  const mensagem: SendMailOptions = {
    messageId: `<${randomUUID()}@${cfg.utilizador.split('@')[1]}>`,
    date: new Date(),
    from: { name: cfg.nome, address: cfg.utilizador },
    to: m.para,
    cc: m.cc || undefined,
    bcc: m.bcc || undefined,
    subject: m.assunto,
    text: m.texto,
    html,
    inReplyTo: m.inReplyTo || undefined,
    references: m.references?.length ? m.references : undefined,
    attachments: m.anexos,
    headers: m.cabecalhos,
  }
  const info = await transporte.sendMail(mensagem)
  if (!m.semCopia) await guardarNosEnviados(mensagem).catch(e => console.error('Email enviado, mas sem cópia nos Enviados:', e?.message ?? e))
  return { messageId: info.messageId as string, de: `${cfg.nome} <${cfg.utilizador}>`, html }
}
