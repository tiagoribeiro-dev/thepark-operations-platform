// Bar aberto e pack de bebidas de uma reserva: quantas pessoas, quanto tempo e quantas bebidas (só servidor).
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { PRODUTOS_PACK } from './grupos'

export const BEBIDAS_POR_PESSOA = 2 // pack de bebidas: 2 bebidas por pessoa
const BAR_ABERTO_MIN = 60 // se o produto não disser a duração

/** espumante = quantas pessoas têm o pack com espumante */
export type Packs = { barAberto?: { pessoas: number; espumante: number; minutos: number }; bebidas?: { maximo: number; espumante: number } }

type Linhas = { linhas: { produto?: unknown; quantidade: number }[] }
/** Os packs que a reserva comprou, pelas linhas dela e das vendas já pagas que lhe estão ligadas (o produto, não o nome, que pode mudar). */
export async function packsDaReserva(b: Linhas & { _id: unknown }): Promise<Packs> {
  const vendas = await Booking.find({ reservaDe: b._id, estado: { $ne: 'cancelled' } }).select('linhas.produto linhas.quantidade').lean<Linhas[]>()
  const linhas = [b, ...vendas].flatMap(x => x.linhas)
  const ids = linhas.map(l => l.produto).filter(Boolean)
  if (!ids.length) return {}
  const ps = await Produto.find({ _id: { $in: ids }, codigo: { $in: PRODUTOS_PACK } }).select('codigo duracaoMinutos').lean<any[]>()
  const doPack = (codigo: string, fim = '') => ps.filter(p => p.codigo.startsWith(codigo) && p.codigo.endsWith(fim))
  const quantos = (codigo: string, fim = '') =>
    linhas.filter(l => doPack(codigo, fim).some(p => String(p._id) === String(l.produto))).reduce((s, l) => s + l.quantidade, 0)
  const out: Packs = {}
  const bar = quantos('bar-aberto')
  if (bar) out.barAberto = { pessoas: bar, espumante: quantos('bar-aberto', '-espumante'), minutos: Math.max(...doPack('bar-aberto').map(p => p.duracaoMinutos || BAR_ABERTO_MIN)) }
  const bebidas = quantos('bebidas')
  if (bebidas) out.bebidas = { maximo: bebidas * BEBIDAS_POR_PESSOA, espumante: quantos('bebidas', '-espumante') }
  return out
}

export const servidas = (b: { bebidasPacks?: { pack: string; quantidade: number }[] }, pack: string) =>
  (b.bebidasPacks ?? []).filter(x => x.pack === pack).reduce((s, x) => s + x.quantidade, 0)
