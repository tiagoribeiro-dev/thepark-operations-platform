import { createHmac, timingSafeEqual } from 'crypto'
import Booking from '@/models/crm/Booking'
import { ocupacao } from './disponibilidade'
import { horasCheias } from './campos'

// O cliente do site pode mudar a sua reserva (dia, hora e juntar pessoas) até 48 horas antes, conforme houver lugar.
// O link vai no email da encomenda: nº da encomenda + assinatura feita com a chave partilhada com o site (o plugin faz a mesma conta).
export const PRAZO_HORAS = 48
export const MAX_PESSOAS = 18 // 3 campos de 6
export const TIPOS_ALTERAVEIS = ['experience', 'kids_party']
// As horas que o site deixa escolher (10:00 a 20:00, a última hora a que uma reserva pode começar)
export const HORAS_SITE = Array.from({ length: 41 }, (_, i) => `${String(10 + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
export const CLIENTE_SITE = { id: '', nome: 'Cliente (no site)' }

const assinatura = (id: number) => createHmac('sha256', process.env.WORDPRESS_WEBHOOK_SECRET ?? '').update(`alterar:${id}`).digest('hex').slice(0, 32)
export const tokenAlterar = (id: number) => `${id}-${assinatura(id)}`

/** "1183-<assinatura>" -> 1183, ou null se a assinatura não bater certo */
export function encomendaDoToken(token: string): number | null {
  const m = /^(\d{1,10})-([a-f0-9]{32})$/.exec(token)
  if (!m || !process.env.WORDPRESS_WEBHOOK_SECRET) return null
  const id = Number(m[1])
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(assinatura(id))) ? id : null
}

/** Dia e hora em Lisboa -> instante */
export function inicio(data: string, hora: string) {
  const utc = new Date(`${data}T${hora}:00Z`)
  const lx = new Date(utc.toLocaleString('en-US', { timeZone: 'Europe/Lisbon' }))
  const u = new Date(utc.toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(utc.getTime() - (lx.getTime() - u.getTime()))
}
export const aTempo = (data: string, hora: string, agora = Date.now()) => inicio(data, hora).getTime() - agora >= PRAZO_HORAS * 3600_000
export const podeAlterar = (b: any) => !['cancelled', 'no_show', 'completed'].includes(b.estado) && aTempo(b.data, b.hora)
/** O Pack Família é para 4 pessoas: não se juntam mais */
export const ehPack = (b: any) => (b.linhas ?? []).some((l: any) => /^Pack Fam/.test(l.nome ?? ''))

export const reservasDaEncomenda = (id: number) =>
  Booking.find({ 'encomenda.id': id, origem: 'website', tipo: { $in: TIPOS_ALTERAVEIS } }).sort({ data: 1, hora: 1 }).lean<any[]>()

/** Horas em que o grupo não cabe nesse dia, sem contar com a própria reserva */
export async function horasCheiasSem(data: string, pessoas: number, booking: string) {
  const doDia = ((await ocupacao(data, data, '', booking))[data] ?? []).filter(o => !o.demo)
  return horasCheias(doDia, pessoas)
}

// Verificação rápida da conta das horas (Lisboa está em UTC no inverno e UTC+1 no verão)
console.assert(inicio('2026-12-20', '15:00').toISOString() === '2026-12-20T15:00:00.000Z' && inicio('2026-07-20', '15:00').toISOString() === '2026-07-20T14:00:00.000Z', 'inicio() errado')
