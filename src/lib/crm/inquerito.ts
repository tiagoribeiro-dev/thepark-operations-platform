// Inquérito de satisfação: 1 hora depois da visita o cliente recebe um email com notas de 1 a 5.
// A página do link regista a nota e mostra a todos o botão das avaliações do Google (pedir só aos contentes é proibido pelo Google).
// Com nota de 1 a 3 fica uma tarefa no CRM para quem acompanhou o grupo (ou para os gestores, se não houver ninguém).
// Quem fez o check-in e aceitou novidades também recebe (sem as notas, com o link do Google). O código de agradecimento
// (o mesmo para todos, escolhido na página Códigos) só vai a quem aceitou novidades, e é igual para quem avalia e para quem não avalia.
import { randomBytes } from 'crypto'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import Atividade from '@/models/crm/Atividade'
import CodigoPromo from '@/models/crm/CodigoPromo'
import Reservation from '@/models/Reservation'
import { inicio } from './alterarReserva'
import { duracao } from './campos'
import { enviarEmail } from './email'
import { opcoesCodigos, usosDosCodigos } from './codigos'
import { tokenSair } from './campanhas'
import { somarDias } from './estatisticas'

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
    // Para quem fez o check-in no grupo de outra pessoa: a avaliação pede-se no Park; isto é para quem não a deixou na altura
    google: 'Obrigado por teres vindo ao The Park VR Porto! Se ainda não deixaste a tua avaliação no Google, podes deixá-la aqui:',
    botaoGoogle: 'Avaliar no Google',
    codigo: (valor: string, codigo: string, ate: string) => `Para te agradecer a visita, oferecemos-te ${valor} de desconto na próxima vez que vieres: usa o código ${codigo} até ${ate}.`,
    euros: (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`,
    nota: 'Enviado a quem aceitou receber novidades da The Park VR Porto.',
    sair: 'Deixar de receber',
  },
  en: {
    assunto: 'How was your visit to The Park?',
    ola: (n: string) => `Hi${n ? ` ${n}` : ''},`,
    corpo: 'Thank you for visiting The Park VR Porto! We would love to know how it went.\nHow would you rate your experience, from 1 (very bad) to 5 (excellent)?',
    fim: 'It takes less than a minute.\n\nSee you soon,\nThe Park VR Porto team',
    google: "Thank you for visiting The Park VR Porto! If you haven't left us a Google review yet, you can do it here:",
    botaoGoogle: 'Review us on Google',
    codigo: (valor: string, codigo: string, ate: string) => `To thank you for your visit, here is ${valor} off your next visit: use the code ${codigo} by ${ate}.`,
    euros: (c: number) => `€${(c / 100).toFixed(2)}`,
    nota: 'Sent to people who agreed to receive news from The Park VR Porto.',
    sair: 'Unsubscribe',
  },
}
const textos = (idioma: string) => (idioma === 'pt' ? TEXTOS.pt : TEXTOS.en)

/** A frase do código de agradecimento. ate em AAAA-MM-DD; o valor vem do próprio código (% ou cêntimos). */
export function textoCodigo(idioma: string, c: { codigo: string; emPercentagem?: boolean; valor: number }, ate: string) {
  const t = textos(idioma)
  return t.codigo(c.emPercentagem === false ? t.euros(c.valor) : `${c.valor}%`, c.codigo, ate.split('-').reverse().join('/'))
}

/** link = as notas de 1 a 5 (quem fez a reserva); null = só o link do Google (quem fez o check-in).
 *  extra.codigo = a frase do código; extra.sair = link para deixar de receber (vai sempre que houver código). */
export function emailInquerito(nome: string, idioma: string, link: ((nota: number) => string) | null, extra: { codigo?: string; sair?: string } = {}) {
  const t = textos(idioma)
  const primeiro = nome.trim().split(/\s+/)[0] ?? ''
  const notas = [1, 2, 3, 4, 5]
  const codigo = extra.codigo ? `\n\n${extra.codigo}` : ''
  const rodape = extra.sair ? `\n\n--\n${t.nota}\n${t.sair}: ${extra.sair}` : ''
  const texto = link
    ? `${t.ola(primeiro)}\n\n${t.corpo}\n\n${notas.map(n => `${n} - ${link(n)}`).join('\n')}${codigo}\n\n${t.fim}${rodape}`
    : `${t.ola(primeiro)}\n\n${t.google}\n${GOOGLE_AVALIAR}${codigo}\n\n${t.fim.split('\n\n').pop()}${rodape}`
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')
  const p = (s: string) => `<p style="margin:0 0 14px">${esc(s)}</p>`
  const botoes = link
    ? notas.map(n =>
      `<a href="${link(n)}" style="display:inline-block;width:44px;height:44px;line-height:44px;margin:0 4px;border-radius:22px;background:#0f766e;color:#fff;font-size:18px;font-weight:bold;text-align:center;text-decoration:none">${n}</a>`).join('')
    : `<a href="${GOOGLE_AVALIAR}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0f766e;color:#fff;font-weight:bold;text-decoration:none">${t.botaoGoogle}</a>`
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">${p(t.ola(primeiro))}${p(link ? t.corpo : t.google)}<div style="margin:18px 0">${botoes}</div>`
    + `${extra.codigo ? `<p style="margin:0 0 14px;padding:12px 14px;background:#fefce8;border-left:4px solid #f9ed32">${esc(extra.codigo)}</p>` : ''}${p(link ? t.fim : t.fim.split('\n\n').pop()!)}`
    + `${extra.sair ? `<p style="margin-top:28px;font-size:12px;color:#777">${t.nota} <a href="${extra.sair}" style="color:#777">${t.sair}</a></p>` : ''}</div>`
  return { assunto: t.assunto, texto, html }
}

/** Manda os inquéritos que já estão na hora (cada reserva só uma vez). Corre de 15 em 15 minutos. */
export async function enviarInqueritos(origem: string, agora = Date.now()) {
  if (!(await opcoesCodigos()).inquerito) return 0 // desligado na página Códigos (o botão "Enviar agora" funciona sempre)
  const dias = [diaLisboa(agora - 86400_000), diaLisboa(agora)]
  const candidatas = await Booking.find({
    data: { $in: dias }, tipo: { $in: TIPOS }, estado: { $in: ['booked', 'completed'] },
    emailCliente: { $gt: '', $not: /@(example\.com|thepark\.pt)$/ }, numero: { $not: /^DEMO-/ },
    'inquerito.enviadoEm': { $exists: false }, 'inquerito.tentativas': { $not: { $gte: 3 } },
  }).select(CAMPOS).lean<any[]>()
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
  const codigo = await codigoDeAgradecimento(b.data)
  // O código e o link para deixar de receber só a quem aceitou novidades
  const extra = (c: any) => (codigo && aceita(c) ? { codigo: textoCodigo(c.idioma ?? 'pt', codigo.doc, codigo.ate), sair: `${origem}/deixar-de-receber/${tokenSair(String(c._id))}` } : {})
  const quem = await Cliente.findOne(b.cliente ? { _id: b.cliente } : { email: String(b.emailCliente).toLowerCase() }).select('idioma aceitaMarketing naoContactar').lean<any>()
  const m = emailInquerito(b.nomeCliente ?? '', quem?.idioma ?? 'pt', n => `${origem}/inquerito/${token}?nota=${n}`, quem ? extra(quem) : {})
  await enviarEmail({ para: b.emailCliente, ...m })
  // Quem fez o check-in neste grupo e aceitou novidades (só da primeira vez; um erro aqui não faz repetir o de cima)
  if (!b.inquerito?.enviadoEm) {
    for (const c of await participantes(b)) {
      try {
        await enviarEmail({ para: c.email, ...emailInquerito(c.nome ?? '', c.idioma ?? 'pt', null, extra(c)) })
      } catch (e: any) {
        console.error(`Email depois da visita (${b.numero}) não foi para quem fez o check-in:`, e?.message ?? e)
      }
    }
  }
  return true
}

const CAMPOS = 'numero data hora horas pessoas campos nomeCliente emailCliente cliente inquerito reservaOperacional'
const aceita = (c: any) => c?.aceitaMarketing === true && c?.naoContactar !== true

type CodigoEmail = { codigo: string; emPercentagem?: boolean; valor: number; ate?: string; ativo?: boolean; limite?: number }

/** Se o código ainda serve, até quando o email diz que vale: o dia da visita + N dias, ou antes, se o código acabar antes. */
export function validadeAgradecimento(doc: CodigoEmail | null, dias: number, dataVisita: string, hoje: string, usos: number) {
  if (!doc || doc.ativo === false || (doc.ate && doc.ate < hoje) || (doc.limite && usos >= doc.limite)) return null
  return [somarDias(dataVisita || hoje, dias), doc.ate].filter((d): d is string => !!d).sort()[0]
}

/** O código escolhido na página Códigos, se ainda servir */
async function codigoDeAgradecimento(dataVisita: string) {
  const op = await opcoesCodigos()
  if (!op.inqueritoCodigo) return null
  const doc = await CodigoPromo.findOne({ codigo: op.inqueritoCodigo }).select('codigo emPercentagem valor ate ativo limite').lean<CodigoEmail>()
  const usos = doc?.limite ? (await usosDosCodigos([doc.codigo]))[doc.codigo] ?? 0 : 0
  const ate = validadeAgradecimento(doc, op.inqueritoDias ?? 60, dataVisita, diaLisboa(Date.now()), usos)
  return doc && ate ? { doc, ate } : null
}

/** As pessoas do check-in desta reserva (sem quem fez a reserva) que aceitaram novidades */
export async function participantes(b: any) {
  const r = await Reservation.findOne(b.reservaOperacional ? { _id: b.reservaOperacional } : { bookingId: String(b._id) }).select('clients.email').lean<any>()
  const emails = Array.from(new Set((r?.clients ?? []).map((c: any) => String(c.email ?? '').toLowerCase())))
    .filter(e => e && e !== String(b.emailCliente).toLowerCase())
  if (!emails.length) return []
  return Cliente.find({ email: { $in: emails }, aceitaMarketing: true, naoContactar: { $ne: true } }).select('nome email idioma aceitaMarketing naoContactar').lean<any[]>()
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
