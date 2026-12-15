// Regras dos códigos de desconto (models/crm/CodigoPromo): servem para o Office e para o site.
import Booking from '@/models/crm/Booking'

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
