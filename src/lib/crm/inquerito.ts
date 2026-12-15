// Inquérito de satisfação: 1 hora depois da visita o cliente recebe um email com notas de 1 a 5.
// A página do link regista a nota e mostra a todos o botão das avaliações do Google (pedir só aos contentes é proibido pelo Google).
// Com nota de 1 a 3 fica uma tarefa no CRM para quem acompanhou o grupo (ou para os gestores, se não houver ninguém).
import { randomBytes } from 'crypto'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import Atividade from '@/models/crm/Atividade'
import { inicio } from './alterarReserva'
import { duracao } from './campos'
import { enviarEmail } from './email'

export const GOOGLE_AVALIAR = 'https://search.google.com/local/writereview?placeid=ChIJidI6ZjlvJA0RwaooVciB1lk' // The Park VR Porto no Google Maps
const TIPOS = ['experience', 'kids_party', 'teambuilding', 'school', 'other'] // sem vendas ao balcão nem aluguer de salas
const ATE_TARDE = 6 * 3600_000 // passado isto (ex. o envio esteve parado), já não se manda

const diaLisboa = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
const horaLisboa = (t: number) => Number(new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hour12: false }))

/** Quando se manda: 1 hora depois de acabar; se calhar depois das 22h, às 10h do dia seguinte (antes das 10h, às 10h). */
export function quandoEnviar(b: { data: string; hora: string; horas?: number; pessoas?: number; campos?: number[] }) {
  const minutos = Math.max((b.horas || 1) * 60, duracao({ hora: b.hora, pessoas: b.pessoas || 1, campos: b.campos }))
  const t = inicio(b.data, b.hora).getTime() + (minutos + 60) * 60_000
  const h = horaLisboa(t)
  if (h >= 22) return inicio(diaLisboa(t + 12 * 3600_000), '10:00')
  if (h < 10) return inicio(diaLisboa(t), '10:00')
  return new Date(t)
}

const TEXTOS = {
  pt: {
    assunto: 'Como correu a tua visita ao The Park?',
    ola: (n: string) => `Olá${n ? ` ${n}` : ''},`,
    corpo: 'Obrigado por teres vindo ao The Park VR Porto! Gostávamos de saber como correu.\nQue nota dás à tua experiência, de 1 (muito má) a 5 (excelente)?',
    fim: 'Demora menos de um minuto.\n\nAté breve,\nEquipa The Park VR Porto',
  },
  en: {
    assunto: 'How was your visit to The Park?',
    ola: (n: string) => `Hi${n ? ` ${n}` : ''},`,
    corpo: 'Thank you for visiting The Park VR Porto! We would love to know how it went.\nHow would you rate your experience, from 1 (very bad) to 5 (excellent)?',
    fim: 'It takes less than a minute.\n\nSee you soon,\nThe Park VR Porto team',
  },
}

export function emailInquerito(nome: string, idioma: string, link: (nota: number) => string) {
  const t = idioma === 'pt' ? TEXTOS.pt : TEXTOS.en
  const primeiro = nome.trim().split(/\s+/)[0] ?? ''
  const notas = [1, 2, 3, 4, 5]
  const texto = `${t.ola(primeiro)}\n\n${t.corpo}\n\n${notas.map(n => `${n} - ${link(n)}`).join('\n')}\n\n${t.fim}`
  const p = (s: string) => `<p style="margin:0 0 14px">${s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`
  const botoes = notas.map(n =>
    `<a href="${link(n)}" style="display:inline-block;width:44px;height:44px;line-height:44px;margin:0 4px;border-radius:22px;background:#0f766e;color:#fff;font-size:18px;font-weight:bold;text-align:center;text-decoration:none">${n}</a>`).join('')
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">${p(t.ola(primeiro))}${p(t.corpo)}<div style="margin:18px 0">${botoes}</div>${p(t.fim)}</div>`
  return { assunto: t.assunto, texto, html }
}

/** Manda os inquéritos que já estão na hora (cada reserva só uma vez). Corre de 15 em 15 minutos. */
export async function enviarInqueritos(origem: string, agora = Date.now()) {
  const dias = [diaLisboa(agora - 86400_000), diaLisboa(agora)]
  const candidatas = await Booking.find({
    data: { $in: dias }, tipo: { $in: TIPOS }, estado: { $in: ['booked', 'completed'] },
    emailCliente: { $gt: '', $not: /@(example\.com|thepark\.pt)$/ }, numero: { $not: /^DEMO-/ },
    'inquerito.enviadoEm': { $exists: false }, 'inquerito.tentativas': { $not: { $gte: 3 } },
  }).select('numero data hora horas pessoas campos nomeCliente emailCliente cliente inquerito').lean<any[]>()
  let enviados = 0
  for (const b of candidatas) {
    const quando = quandoEnviar(b).getTime()
    if (quando > agora || agora - quando > ATE_TARDE) continue
    try {
      if (await enviarInquerito(b, origem)) enviados++
    } catch (e: any) {
      console.error(`Inquérito da ${b.numero} não foi:`, e?.message ?? e)
      await Booking.updateOne({ _id: b._id }, { $unset: { 'inquerito.enviadoEm': 1 }, $inc: { 'inquerito.tentativas': 1 } })
    }
  }
  return enviados
}

/** Manda o inquérito desta reserva. Fica marcado antes de enviar: se correr duas vezes ao mesmo tempo, só uma manda.
 *  deNovo = a equipa carregou em "Enviar agora" (manda mesmo que já tenha ido). */
export async function enviarInquerito(b: any, origem: string, deNovo = false) {
  const token = b.inquerito?.token ?? randomBytes(18).toString('base64url')
  const r = await Booking.updateOne({ _id: b._id, ...(deNovo ? {} : { 'inquerito.enviadoEm': { $exists: false } }) }, { $set: { 'inquerito.enviadoEm': new Date(), 'inquerito.token': token } })
  if (!r.matchedCount) return false
  const idioma = b.cliente ? ((await Cliente.findById(b.cliente).select('idioma').lean<any>())?.idioma ?? 'pt') : 'pt'
  const m = emailInquerito(b.nomeCliente ?? '', idioma, n => `${origem}/inquerito/${token}?nota=${n}`)
  await enviarEmail({ para: b.emailCliente, ...m })
  return true
}

/** O cliente respondeu. Com nota de 1 a 3, a primeira vez, fica uma tarefa para falar com ele. */
export async function responderInquerito(token: string, nota: number, comentario: string) {
  const b = await Booking.findOneAndUpdate(
    { 'inquerito.token': token },
    { $set: { 'inquerito.nota': nota, 'inquerito.comentario': comentario, 'inquerito.respondidoEm': new Date() } },
    { new: false },
  ).lean<any>()
  if (!b) return false
  if (nota <= 3 && !b.inquerito?.tarefa) {
    await Booking.updateOne({ _id: b._id }, { $set: { 'inquerito.tarefa': true } })
    const descricao = [
      `${b.numero} · ${b.data} ${b.hora}`, `${b.nomeCliente} · ${b.telefoneCliente || '—'} · ${b.emailCliente}`,
      comentario ? `O cliente escreveu: «${comentario}»` : 'Não deixou comentário.',
    ].join('\n')
    const quem: ({ id: string; nome: string } | undefined)[] = b.equipa?.length ? b.equipa : [undefined]
    await Atividade.insertMany(quem.map(p => ({
      entidade: 'booking', entidadeId: String(b._id), tipo: 'task', assunto: `Inquérito: nota ${nota}/5 — falar com o cliente`,
      descricao, dataLimite: diaLisboa(Date.now()), responsavel: p, utilizador: { id: '', nome: 'Inquérito' },
    })))
  }
  return true
}
