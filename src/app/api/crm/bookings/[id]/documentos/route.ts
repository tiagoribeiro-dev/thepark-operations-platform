import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { registarHistorico, quem } from '@/lib/crm/historico'
import { emailDocumento } from '@/lib/crm/documentos'
import { configEmail, enderecos, enviarEmail } from '@/lib/crm/email'
import { documentoDaReserva, pdfDocumento, procurarDocumento, temChave } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Ctx = { params: { id: string } }
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// PUT { numero } -> junta à reserva um documento feito no Cloudware (fatura, orçamento, pró-forma, nota de crédito...)
export async function PUT(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const c = await req.json().catch(() => null)
  const escrito = typeof c?.numero === 'string' ? c.numero.trim().slice(0, 60) : ''
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!escrito) return falha('invalido', 400)
  if (!temChave()) return falha('A faturação ainda não está ligada (falta a chave do Cloudware).', 503)
  try {
    await ligarBD()
    const d = await procurarDocumento(escrito)
    if (!d) return falha('Não encontrei esse documento no Cloudware. Escreva o número completo, ex. FT 01CP2026/345.', 404)
    const r = await Booking.updateOne({ _id: params.id }, { $addToSet: { documentos: d.number } })
    if (!r.matchedCount) return falha('nao_encontrado', 404)
    if (r.modifiedCount) await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'documento', de: null, para: d.number }])
    return NextResponse.json({ ok: true, numero: d.number })
  } catch (e) {
    console.error('Erro ao juntar documento:', e)
    return falha('Não foi possível falar com o Cloudware.', 502)
  }
}

// DELETE ?numero= -> tira da reserva um documento juntado por engano (no Cloudware fica igual)
export async function DELETE(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const numero = new URL(req.url).searchParams.get('numero') ?? ''
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  try {
    await ligarBD()
    const r = await Booking.updateOne({ _id: params.id, documentos: numero }, { $pull: { documentos: numero } })
    if (!r.matchedCount) return falha('nao_encontrado', 404)
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'documento', de: numero, para: null }])
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao tirar documento:', e)
    return falha('Erro', 500)
  }
}

// POST { doc, para } -> envia por email o PDF de um documento desta reserva (para: um ou mais emails, separados por vírgulas)
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const c = await req.json().catch(() => null)
  const para = enderecos(c?.para)
  if (!mongoose.Types.ObjectId.isValid(params.id)) return falha('nao_encontrado', 404)
  if (!para?.length) return falha('Escreva um email válido.', 400)
  if (!configEmail()) return falha('O email do Office não está ligado.', 503)
  try {
    await ligarBD()
    const b: any = await Booking.findById(params.id).lean()
    const d = b && (await documentoDaReserva(b, String(c?.doc)))
    if (!d) return falha('nao_encontrado', 404)
    const pdf = await pdfDocumento(d.id, d.modo)
    if (!pdf.ok || !pdf.headers.get('content-type')?.includes('pdf')) return falha('O Cloudware não devolveu o PDF.', 502)
    const idioma = b.cliente ? ((await Cliente.findById(b.cliente).select('idioma').lean<any>())?.idioma ?? 'pt') : 'pt'
    const doProprio = para.length === 1 && para[0].toLowerCase() === b.emailCliente
    const { ficheiro, ...m } = emailDocumento({ numero: d.numero, teste: d.modo !== 'normal', nome: doProprio ? b.nomeCliente : '', data: b.data, venda: b.tipo === 'sale', idioma, quemEnvia: quem(sessao).nome })
    await enviarEmail({ para: para.join(', '), ...m, anexos: [{ filename: ficheiro, content: Buffer.from(await pdf.arrayBuffer()), contentType: 'application/pdf' }] })
    // Já foi: uma falha no histórico não pode dizer que não foi (enviavam outra vez)
    await registarHistorico('booking', params.id, 'alterado', quem(sessao), [{ campo: 'documento enviado', de: null, para: `${d.numero} → ${para.join(', ')}` }]).catch(e => console.error('Documento enviado, mas sem histórico:', e))
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao enviar documento:', e)
    return falha('O email não foi enviado. Tente outra vez.', 502)
  }
}
