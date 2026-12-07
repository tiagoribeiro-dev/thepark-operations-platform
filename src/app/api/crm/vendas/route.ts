import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { SEM_EMISSAO } from '@/lib/crm/bookings'
import { totais } from '@/lib/crm/precos'
import { linhasDosItens, lerPagamentos } from '@/lib/crm/linhas'

export const dynamic = 'force-dynamic'

const METODOS = ['cash', 'card', 'mbway', 'transfer', 'voucher']
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// POST { itens: [{ produtoId, quantidade, descontoCentimos }], pagamentos: [{ metodo, valorCentimos }], fatura, faturar, codigo, empresa, bookingId }
// Sem bookingId: venda ao balcão já paga (Booking do tipo "sale", sem cliente nem campos, para usar a mesma fatura).
// Com bookingId: junta os produtos à conta dessa reserva (ex. 10 finos da empresa X); sem pagamentos = pagam depois.
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const falha = (error: string, status = 400) => NextResponse.json({ error }, { status })
  const bookingId = b?.bookingId || ''
  if (bookingId && !mongoose.Types.ObjectId.isValid(bookingId)) return falha('invalido')
  const partes: any[] = Array.isArray(b?.pagamentos) ? b.pagamentos : []
  if (partes.length ? !partes.every(x => METODOS.includes(x?.metodo) && x.valorCentimos > 0) : !bookingId) return falha('invalido')
  try {
    await ligarBD()
    const autor = quem(sessao)
    const agora = new Date()
    const lisboa = agora.toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }) // "2026-12-06 17:45:00"
    const linhas = await linhasDosItens(b.itens, autor, lisboa.slice(11, 16))
    if (!linhas?.length) return falha('invalido')
    const { bruto } = totais({ linhas })
    if (bruto <= 0) return falha('invalido')
    const p = partes.length ? lerPagamentos({ partes, fatura: b.fatura, faturar: b.faturar }, autor) : null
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

    const e = b.empresa ?? {}
    const empresa = { nome: txt(e.nome, 200), nif: txt(e.nif, 30), po: txt(e.po, 50), email: txt(e.email, 200).toLowerCase(), morada: txt(e.morada, 300), cidade: txt(e.cidade, 80), codigoPostal: txt(e.codigoPostal, 20), pais: /^[A-Z]{2}$/.test(e.pais) ? e.pais : 'PT' }
    const venda = await Booking.create({
      numero: await proximoNumero('VND', 6),
      estado: 'completed',
      tipo: 'sale',
      origem: 'walk_in',
      data: lisboa.slice(0, 10),
      hora: lisboa.slice(11, 16),
      nomeCliente: empresa.nome.slice(0, 160) || 'Consumidor Final',
      empresa,
      descricao: resumo.slice(0, 500),
      codigoPromocional: txt(b.codigo, 50).toUpperCase(),
      linhas,
      pagamentos: p!.pagamentos,
      responsavel: autor,
      criadoPor: autor,
    })
    await registarHistorico('booking', String(venda._id), 'criado', autor)
    return NextResponse.json({ _id: String(venda._id), numero: venda.numero, total: bruto }, { status: 201 })
  } catch (e) {
    console.error('Erro ao registar venda:', e)
    return falha('Erro', 500)
  }
}
