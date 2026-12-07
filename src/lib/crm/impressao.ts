// Impressão dos talões no balcão (só servidor). A fatura pode ser feita em qualquer aparelho: fica na fila e
// imprime-a o computador ao lado da impressora (ver app/components/Impressora.tsx).
import Impressao, { Impressora } from '@/models/crm/Impressao'

const NA_FILA_MS = 10 * 60_000 // os que ficaram para trás (ex. o computador estava desligado) já não saem sozinhos
const LIGADA_MS = 60_000

/** Põe o talão na fila. Devolve se a impressora está ligada. Nunca falha: a fatura já foi emitida. */
export async function porNaFila(doc: number, numero: string, modo: string, html?: string): Promise<boolean> {
  try {
    await Impressao.create({ doc, numero, modo, html })
    return !!(await Impressora.exists({ visto: { $gte: new Date(Date.now() - LIGADA_MS) } }))
  } catch (e) {
    console.error('Erro ao pôr o talão na fila:', e)
    return false
  }
}

/** Tira o próximo da fila (cada um só sai uma vez). */
export const proximoTalao = () =>
  Impressao.findOneAndUpdate({ impressa: false, criadaEm: { $gte: new Date(Date.now() - NA_FILA_MS) } }, { $set: { impressa: true } }, { sort: { criadaEm: 1 } }).lean<any>()

export const devolverAFila = (id: unknown) => Impressao.updateOne({ _id: id }, { $set: { impressa: false } })
