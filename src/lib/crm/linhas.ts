// Produtos e pagamentos vindos do browser -> o que se grava na reserva ou na venda (só servidor).
// O preço e o IVA vêm sempre do produto na base de dados.
import mongoose from 'mongoose'
import Produto from '@/models/crm/Produto'
import { METODOS_PAGAMENTO } from '@/models/crm/Booking'
import { precoUnitario } from './precos'
import { modo } from './faturacao'

type Autor = { id: string; nome: string }
const HORA = /^\d{2}:\d{2}$/

/** [{ produtoId, quantidade, descontoCentimos? }] -> linhas, ou null se algum não é válido */
export async function linhasDosItens(itens: any, autor: Autor, hora: unknown = '') {
  if (!Array.isArray(itens) || itens.length > 100) return null
  const bom = (i: any) => mongoose.Types.ObjectId.isValid(i?.produtoId) && Number.isInteger(i.quantidade) && i.quantidade >= 1 && i.quantidade <= 10000
  if (!itens.every(bom)) return null
  const produtos: any[] = await Produto.find({ _id: { $in: itens.map(i => i.produtoId) }, ativo: true }).lean()
  const linhas = []
  for (const i of itens) {
    const p = produtos.find(x => String(x._id) === String(i.produtoId))
    const desconto = Math.round(Number(i.descontoCentimos ?? 0))
    if (!p) return null
    const precoCentimos = precoUnitario(p, i.quantidade)
    if (!(desconto >= 0 && desconto <= precoCentimos * i.quantidade)) return null
    linhas.push({
      produto: p._id, nome: p.nome as string, quantidade: i.quantidade as number, precoCentimos, taxaIva: p.taxaIva as number, descontoCentimos: desconto,
      hora: typeof hora === 'string' && HORA.test(hora) ? hora : '', utilizador: autor,
    })
  }
  return linhas
}

// Já têm a fatura feita noutro lado: pagamentos do site e cartões presente
const SEM_NUMERO = ['stripe', 'voucher']

/** Pagamento (negativo = reembolso). Para ficar pago é preciso o nº da fatura, a não ser que ela saia já daqui (faturar). */
function lerPagamento(b: any, autor: Autor) {
  const valor = Math.round(Number(b?.valorCentimos))
  if (!(METODOS_PAGAMENTO as readonly string[]).includes(b?.metodo) || !Number.isFinite(valor) || valor === 0 || Math.abs(valor) > 10_000_000) return { erro: 'invalido' as const }
  const fatura = typeof b.fatura === 'string' ? b.fatura.trim().slice(0, 60) : ''
  const saiJa = b.faturar === true && modo() === 'normal'
  if (valor > 0 && !fatura && !saiJa && !SEM_NUMERO.includes(b.metodo)) return { erro: 'falta_fatura' as const }
  return { pagamento: { valorCentimos: valor, metodo: b.metodo as string, data: new Date(), nota: typeof b.nota === 'string' ? b.nota.trim().slice(0, 300) : '', fatura, utilizador: autor } }
}

/** Um pagamento, ou vários de uma vez e com a mesma fatura (ex. metade em cartão e metade em dinheiro): { partes: [{ metodo, valorCentimos }], fatura, nota } */
export function lerPagamentos(b: any, autor: Autor) {
  const partes: any[] = Array.isArray(b?.partes) ? b.partes : [b]
  if (!partes.length || partes.length > 10) return { erro: 'invalido' as const }
  const lidas = partes.map(x => lerPagamento({ ...b, ...x }, autor))
  const erro = lidas.find(x => x.erro)?.erro
  return erro ? { erro } : { pagamentos: lidas.map(x => x.pagamento!) }
}
