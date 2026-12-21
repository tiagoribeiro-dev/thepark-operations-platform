// Regras dos códigos de desconto (models/crm/CodigoPromo): servem para o Office e para o site.
import Booking from '@/models/crm/Booking'
import OpcoesCodigos from '@/models/crm/OpcoesCodigos'
import { randomInt } from 'crypto'

export type RegrasCodigo = {
  ativo?: boolean; ate?: string; limite?: number | null; dias?: number[]; horaDe?: string; horaAte?: string; onde?: string
}
export type Motivo = 'prazo' | 'esgotado' | 'dia' | 'hora' | 'onde'

/** O dia da semana (0 = domingo) de um dia AAAA-MM-DD */
export const diaDaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay()

/** Porque é que o código não serve para esta visita, ou null se serve. hoje e data em AAAA-MM-DD, hora em HH:MM. */
export function codigoNaoServe(c: RegrasCodigo, v: { hoje: string; data: string; hora: string; usos: number; onde: 'office' | 'site' }): Motivo | null {
  if (c.ativo === false || (c.ate && c.ate < v.hoje)) return 'prazo'
  if (c.onde && c.onde !== 'ambos' && c.onde !== v.onde) return 'onde'
  if (c.limite && v.usos >= c.limite) return 'esgotado'
  if (c.dias?.length && !c.dias.includes(diaDaSemana(v.data))) return 'dia'
  if ((c.horaDe && v.hora < c.horaDe) || (c.horaAte && v.hora >= c.horaAte)) return 'hora'
  return null
}

/** Quantas vezes cada código já foi usado (reservas e vendas que não foram canceladas) */
export async function usosDosCodigos(codigos: string[]): Promise<Record<string, number>> {
  const l = await Booking.aggregate([
    { $match: { codigoPromocional: { $in: codigos }, estado: { $ne: 'cancelled' } } },
    { $group: { _id: '$codigoPromocional', n: { $sum: 1 } } },
  ])
  return Object.fromEntries(l.map(x => [x._id, x.n]))
}

/** Os interruptores da página Códigos (com os valores de origem se ainda ninguém mexeu); com $set, muda esses antes.
 *  Sem lean: assim os campos novos vêm com o valor de origem no documento que já existia. */
export const opcoesCodigos = async ($set?: Record<string, unknown>) =>
  (await OpcoesCodigos.findOneAndUpdate({ _id: 'codigos' }, $set ? { $set } : { $setOnInsert: {} }, { upsert: true, new: true, setDefaultsOnInsert: true }))!.toObject() as any

// Letras e números sem os que se confundem (0/O, 1/I)
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const aoCalhas = (n: number) => Array.from({ length: n }, () => LETRAS[randomInt(LETRAS.length)]).join('')

/** Põe o parágrafo do desconto no {{desconto}}; sem ele no modelo, fica antes do botão. Sem desconto, o {{desconto}} desaparece. */
export function comDesconto(corpo: string, desconto: string) {
  const TAG = /\{\{\s*desconto\s*\}\}/g
  const r = TAG.test(corpo) ? corpo.replace(TAG, desconto)
    : !desconto ? corpo
    : /\{\{\s*botao\s*\}\}/.test(corpo) ? corpo.replace(/\{\{\s*botao\s*\}\}/, `${desconto}\n\n{{botao}}`)
    : `${corpo}\n\n${desconto}`
  return r.replace(/\n{3,}/g, '\n\n')
}
