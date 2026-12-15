// Campanhas de email para grupos de clientes (Marketing > Campanhas). Só servidor.
// Só vão para quem aceitou receber marketing por email; cada email leva o link «deixar de receber».
import { createHmac, timingSafeEqual } from 'crypto'
import Booking from '@/models/crm/Booking'
import Campanha from '@/models/crm/Campanha'
import Cliente from '@/models/crm/Cliente'
import { mudancasConsentimento } from './clientes'
import { enviarEmail, textoParaHtml } from './email'
import { preencherTemplate } from './templates'

export type Grupo = { tipoReserva?: string; de?: string; ate?: string; idioma?: string }
export type Destinatario = { cliente: unknown; email: string; nome: string; apelido?: string }
export const LOTE = 20 // emails por pedido (cada um abre uma ligação à OVH)
const MAX = 5000

/** Quem pode receber marketing por email: aceitou, não pediu para não ser contactado, não foi apagado e tem um email verdadeiro */
export const ACEITA_EMAIL = {
  aceitaMarketing: true, naoContactar: { $ne: true }, anonimizado: { $exists: false },
  email: { $gt: '', $not: /@(example\.com|thepark\.pt)$/ },
}

/** Os clientes do grupo: quem fez uma reserva desse tipo entre essas datas (sem tipo nem datas = todos) e fala essa língua */
export async function clientesDoGrupo(g: Grupo): Promise<Destinatario[]> {
  const filtro: Record<string, unknown> = { ...ACEITA_EMAIL }
  if (g.idioma) filtro.idioma = g.idioma
  if (g.tipoReserva || g.de || g.ate) {
    const reservas: Record<string, unknown> = { estado: { $in: ['booked', 'completed'] }, cliente: { $ne: null } }
    if (g.tipoReserva) reservas.tipo = g.tipoReserva
    if (g.de || g.ate) reservas.data = { ...(g.de && { $gte: g.de }), ...(g.ate && { $lte: g.ate }) }
    filtro._id = { $in: await Booking.distinct('cliente', reservas) }
  }
  const l = await Cliente.find(filtro).select('nome apelido email').sort({ nome: 1 }).limit(MAX).lean<any[]>()
  return l.map(c => ({ cliente: c._id, email: c.email, nome: c.nome, apelido: c.apelido ?? '' }))
}

// O link «deixar de receber» leva o id do cliente assinado (ninguém consegue tirar outra pessoa da lista)
const assinar = (id: string) => createHmac('sha256', `sair:${process.env.NEXTAUTH_SECRET ?? ''}`).update(id).digest('base64url').slice(0, 22)
export const tokenSair = (id: string) => `${id}.${assinar(id)}`
export function clienteDoToken(token: string): string | null {
  const m = /^([a-f0-9]{24})\.([A-Za-z0-9_-]{22})$/.exec(token)
  if (!m || !process.env.NEXTAUTH_SECRET) return null
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(assinar(m[1]))) ? m[1] : null
}

/** Tira o cliente das campanhas de email (fica a prova em consentimentos). false = link inválido. */
export async function deixarDeReceber(token: string) {
  const id = clienteDoToken(token)
  if (!id) return false
  const provas = mudancasConsentimento({ aceitaMarketing: true }, { aceitaMarketing: false }, 'email', { id: '', nome: 'Cliente (link no email)' }, 'Carregou em «Deixar de receber» num email de campanha.')
  await Cliente.updateOne({ _id: id, aceitaMarketing: true }, { $set: { aceitaMarketing: false }, $push: { consentimentos: { $each: provas } } })
  return true
}

/** O email de uma pessoa: {{nome}} e {{apelido}} trocados, e o link para deixar de receber */
export function emailDaCampanha(c: { assunto: string; texto: string; grupo?: Grupo | null }, d: Destinatario, origem: string) {
  const dados = { nome: d.nome, apelido: d.apelido, email: d.email }
  const token = tokenSair(String(d.cliente))
  const link = `${origem}/deixar-de-receber/${token}`
  const en = c.grupo?.idioma === 'en'
  const [nota, sair] = en
    ? ['Sent to people who agreed to receive news from The Park VR Porto.', 'Unsubscribe']
    : ['Enviado a quem aceitou receber novidades da The Park VR Porto.', 'Deixar de receber']
  const corpo = preencherTemplate(c.texto, dados)
  return {
    assunto: preencherTemplate(c.assunto, dados),
    texto: `${corpo}\n\n--\n${nota}\n${sair}: ${link}`,
    html: `${textoParaHtml(corpo)}<p style="margin-top:28px;font-family:Arial,sans-serif;font-size:12px;color:#777">${nota} <a href="${link}" style="color:#777">${sair}</a></p>`,
    // O Gmail e o Outlook mostram um botão «cancelar subscrição» com isto
    cabecalhos: { 'List-Unsubscribe': `<${origem}/api/deixar-de-receber?t=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  }
}

/** Quantos já foram, quantos faltam e quantos falharam */
export function contas(destinatarios: { enviadoEm?: Date | null; erro?: string | null }[]) {
  const feitos = destinatarios.filter(d => d.enviadoEm)
  const erros = feitos.filter(d => d.erro).length
  return { total: destinatarios.length, enviados: feitos.length - erros, erros, falta: destinatarios.length - feitos.length }
}

/** Envia o próximo lote. Se a OVH recusar (ex. limite de envios por hora), pára e continua-se mais tarde sem repetir ninguém. */
export async function enviarLote(id: string, origem: string) {
  const agora = new Date()
  const c: any = await Campanha.findOneAndUpdate(
    { _id: id, $or: [{ aEnviarAte: null }, { aEnviarAte: { $lt: agora } }] },
    { $set: { aEnviarAte: new Date(agora.getTime() + 3 * 60_000) } },
    { new: true },
  ).lean()
  if (!c) return { ocupada: true as const }
  let erro = ''
  try {
    const porEnviar = (c.destinatarios as any[]).filter(d => !d.enviadoEm).slice(0, LOTE)
    // Quem deixou de aceitar depois de a campanha ser criada já não recebe
    const ainda = new Set((await Cliente.find({ _id: { $in: porEnviar.map(d => d.cliente) }, ...ACEITA_EMAIL }).select('_id').lean<any[]>()).map(x => String(x._id)))
    const marcar = (d: any, m: Record<string, unknown>) => Campanha.updateOne({ _id: id }, m, { arrayFilters: [{ 'd.cliente': d.cliente }] })
    for (const d of porEnviar) {
      const aceita = ainda.has(String(d.cliente))
      // Marca antes de enviar: se algo cair a meio, ninguém recebe duas vezes
      await marcar(d, { $set: { 'destinatarios.$[d].enviadoEm': new Date(), ...(!aceita && { 'destinatarios.$[d].erro': 'deixou de aceitar' }) } })
      if (!aceita) continue
      try {
        await enviarEmail({ para: d.email, ...emailDaCampanha(c, d, origem), semCopia: true })
      } catch (e: any) {
        if (e?.command === 'RCPT TO' && e?.responseCode >= 500) {
          await marcar(d, { $set: { 'destinatarios.$[d].erro': String(e?.response ?? 'email recusado').slice(0, 200) } })
          continue // este endereço não existe: segue para o próximo
        }
        await marcar(d, { $unset: { 'destinatarios.$[d].enviadoEm': 1 } })
        erro = String(e?.message ?? 'erro').slice(0, 200)
        console.error('Campanha parada:', erro)
        break
      }
    }
  } finally {
    await Campanha.updateOne({ _id: id }, { $unset: { aEnviarAte: 1 } })
  }
  const depois: any = await Campanha.findById(id).select('destinatarios.enviadoEm destinatarios.erro').lean()
  return { ...contas(depois?.destinatarios ?? []), erro }
}
