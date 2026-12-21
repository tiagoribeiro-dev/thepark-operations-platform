import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Ocorrencia from '@/models/crm/Ocorrencia'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { tipoDaImagem } from '@/lib/crm/templates'

export const dynamic = 'force-dynamic'

const MAX_FOTO = 2 * 1024 * 1024 // o browser já a reduz para 1600 px
const abertas = { 'resolvida.em': { $exists: false } }

// GET -> { ocorrencias, abertas } as que estão por resolver; ?resolvidas=1 as últimas resolvidas; ?reserva=<id> as dessa reserva
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const p = new URL(req.url).searchParams
  const reserva = p.get('reserva') ?? ''
  const filtro = reserva ? { 'reserva.id': reserva } : p.get('resolvidas') === '1' ? { 'resolvida.em': { $exists: true } } : abertas
  await ligarBD()
  const [ocorrencias, nAbertas] = await Promise.all([
    Ocorrencia.find(filtro).sort(p.get('resolvidas') === '1' ? { 'resolvida.em': -1 } : { createdAt: -1 }).limit(100).lean(),
    Ocorrencia.countDocuments(abertas),
  ])
  return NextResponse.json({ ocorrencias, abertas: nAbertas })
}

// POST (formulário) texto, reservaId (opcional), foto (opcional) -> regista a ocorrência em nome de quem tem a sessão
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const form = await req.formData().catch(() => null)
  const texto = String(form?.get('texto') ?? '').trim()
  const reservaId = String(form?.get('reservaId') ?? '')
  const ficheiro = form?.get('foto')
  if (!texto || texto.length > 2000) return NextResponse.json({ error: 'texto' }, { status: 400 })

  let foto: Buffer | undefined
  let fotoTipo = ''
  if (ficheiro && typeof ficheiro !== 'string' && ficheiro.size) {
    if (ficheiro.size > MAX_FOTO) return NextResponse.json({ error: 'foto_grande' }, { status: 413 })
    foto = Buffer.from(await ficheiro.arrayBuffer())
    fotoTipo = tipoDaImagem(foto) ?? ''
    if (!fotoTipo) return NextResponse.json({ error: 'foto_tipo' }, { status: 400 })
  }

  try {
    await ligarBD()
    let reserva
    if (reservaId) {
      const b: any = mongoose.Types.ObjectId.isValid(reservaId) ? await Booking.findById(reservaId).select('numero nomeCliente').lean() : null
      if (!b) return NextResponse.json({ error: 'reserva' }, { status: 400 })
      reserva = { id: String(b._id), numero: b.numero, nome: b.nomeCliente }
    }
    await Ocorrencia.create({ texto, reserva, foto, fotoTipo, criadoPor: quem(sessao) })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e) {
    console.error('Erro na ocorrência:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
