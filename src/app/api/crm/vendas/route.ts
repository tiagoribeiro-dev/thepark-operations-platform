import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { getEmployeeById } from '@/lib/employeeService'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { SEM_EMISSAO } from '@/lib/crm/bookings'
import { totais } from '@/lib/crm/precos'
import { linhasDosItens, lerPagamentos } from '@/lib/crm/linhas'

export const dynamic = 'force-dynamic'

const METODOS = ['cash', 'card', 'mbway', 'transfer', 'voucher']
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// POST { itens: [{ produtoId, quantidade, descontoCentimos }], pagamentos: [{ metodo, valorCentimos }], codigo, empresa, bookingId, comprador, reservaDe, vendedorId }
// Sem bookingId: venda ao balcão já paga (Booking do tipo "sale", sem cliente nem campos, para usar a mesma fatura).
// Com bookingId: junta os produtos à conta dessa reserva (ex. 10 finos da empresa X); sem pagamentos = pagam depois.
// Um Play Again é uma venda à parte: comprador = quem o comprou, reservaDe = a reserva dessa pessoa (não mexe na conta dela),
// vendedorId = quem o vendeu e recebe a comissão (sem isto, quem tem a sessão iniciada).
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const falha = (error: string, status = 400) => NextResponse.json({ error }, { status })
  const bookingId = b?.bookingId || ''
  const reservaDe = b?.reservaDe || ''
  const vendedorId = b?.vendedorId || ''
  if ([bookingId, reservaDe, vendedorId].some(id => id && !mongoose.Types.ObjectId.isValid(id))) return falha('invalido')
  const partes: any[] = Array.isArray(b?.pagamentos) ? b.pagamentos : []
  if (partes.length ? !partes.every(x => METODOS.includes(x?.metodo) && x.valorCentimos > 0) : !bookingId) return falha('invalido')
  try {
    await ligarBD()
    const autor = quem(sessao)
    const outro = vendedorId && vendedorId !== autor.id ? await getEmployeeById(vendedorId) : null
    if (vendedorId && vendedorId !== autor.id && !outro) return falha('invalido')
    const vendedor = outro ? { id: outro.id, nome: outro.name } : autor
    const agora = new Date()
    const lisboa = agora.toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }) // "2026-12-06 17:45:00"
    const linhas = await linhasDosItens(b.itens, vendedor, lisboa.slice(11, 16))
    if (!linhas?.length) return falha('invalido')
    const { bruto } = totais({ linhas })
    if (bruto <= 0) return falha('invalido')
    const p = partes.length ? lerPagamentos({ partes }, autor) : null
    if (p && !p.pagamentos) return falha(p.erro ?? 'invalido')
    if (p?.pagamentos && p.pagamentos.reduce((s, x) => s + x.valorCentimos, 0) !== bruto) return falha('invalido')
    const resumo = linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', ')

    if (bookingId) {
      const r: any = await Booking.findOneAndUpdate(
        { _id: bookingId, tipo: { $ne: 'sale' }, estado: { $ne: 'cancelled' }, ...SEM_EMISSAO },
        { $push: { linhas: { $each: linhas }, ...(p?.pagamentos ? { pagamentos: { $each: p.pagamentos } } : {}) } },
        { new: true },
      ).select('numero').lean()
      if (!r) return falha('faturada', 409)
      await registarHistorico('booking', bookingId, 'alterado', autor, [
        { campo: 'produtos', de: null, para: `+ ${resumo}`.slice(0, 500) },
        ...(p?.pagamentos ?? []).map(x => ({ campo: 'pagamento', de: null, para: `${(x.valorCentimos / 100).toFixed(2)} € (${x.metodo})` })),
      ])
      return NextResponse.json({ _id: bookingId, numero: r.numero, total: bruto }, { status: 201 })
    }

    const comprador = txt(b.comprador, 160)
    const dela: any = reservaDe ? await Booking.findOne({ _id: reservaDe, tipo: { $ne: 'sale' } }).select('cliente nomeCliente').lean() : null
    if (reservaDe && !dela) return falha('invalido')
    const e = b.empresa ?? {}
    const empresa = { nome: txt(e.nome, 200), nif: txt(e.nif, 30), po: txt(e.po, 50), email: txt(e.email, 200).toLowerCase(), morada: txt(e.morada, 300), cidade: txt(e.cidade, 80), codigoPostal: txt(e.codigoPostal, 20), pais: /^[A-Z]{2}$/.test(e.pais) ? e.pais : 'PT' }
    const venda = await Booking.create({
      numero: await proximoNumero('VND', 6),
      estado: 'completed',
      tipo: 'sale',
      origem: 'walk_in',
      data: lisboa.slice(0, 10),
      hora: lisboa.slice(11, 16),
      nomeCliente: comprador || empresa.nome.slice(0, 160) || 'Consumidor Final',
      reservaDe: dela?._id,
      cliente: dela && dela.nomeCliente === comprador ? dela.cliente : undefined, // pode ter comprado outra pessoa do grupo
      empresa,
      descricao: resumo.slice(0, 500),
      codigoPromocional: txt(b.codigo, 50).toUpperCase(),
      linhas,
      pagamentos: p!.pagamentos,
      responsavel: vendedor,
      criadoPor: autor,
    })
    await registarHistorico('booking', String(venda._id), 'criado', autor)
    if (dela) await registarHistorico('booking', reservaDe, 'alterado', autor, [{ campo: 'venda', de: null, para: `${venda.numero}: ${resumo}`.slice(0, 500) }])
    return NextResponse.json({ _id: String(venda._id), numero: venda.numero, total: bruto }, { status: 201 })
  } catch (e) {
    console.error('Erro ao registar venda:', e)
    return falha('Erro', 500)
  }
}
