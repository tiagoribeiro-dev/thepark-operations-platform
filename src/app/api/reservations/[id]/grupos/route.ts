import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Reservation from '@/models/Reservation'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { podeVer } from '@/lib/permissoes'
import { limparGrupos } from '@/lib/crm/gruposCheckin'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const naoExiste = () => NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

// GET -> quem fez check-in nesta reserva e os grupos já feitos
export async function GET(_req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado(['checkin', 'bookings'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return naoExiste()
  // Os contactos só vão para quem já os pode ver noutro lado (como no Check-in Diário)
  const comDados = (['crm', 'bookings', 'clientes'] as const).some(q => podeVer(sessao.user.role, sessao.user.permissions, q))
  try {
    await ligarBD()
    const r: any = await Reservation.findById(params.id).select('customerName date startTime datetime people adults children clients grupos').lean()
    if (!r) return naoExiste()
    return NextResponse.json({
      nome: r.customerName ?? '',
      dia: r.date || (r.datetime ?? '').slice(0, 10),
      hora: r.startTime || (r.datetime ?? '').slice(11, 16),
      total: Math.max(r.people || 0, (r.adults || 0) + (r.children || 0)),
      pessoas: (r.clients ?? []).map((c: any) => ({
        id: String(c._id), nome: [c.firstName, c.lastName].filter(Boolean).join(' '),
        ...(comDados ? { email: c.email, telefone: c.phone } : {}),
      })),
      grupos: (r.grupos ?? []).map((g: any) => ({ lugares: g.lugares, pessoas: g.pessoas ?? [] })),
    })
  } catch (e) {
    console.error('Erro ao ler os grupos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PUT { grupos } -> guarda a divisão toda
// shortcut: se duas pessoas mexerem ao mesmo tempo fica a última divisão, juntar uma versão se isso acontecer
export async function PUT(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado(['checkin', 'bookings'])
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return naoExiste()
  const corpo = await req.json().catch(() => null)
  try {
    await ligarBD()
    const r: any = await Reservation.findById(params.id).select('clients._id').lean()
    if (!r) return naoExiste()
    const grupos = limparGrupos(corpo?.grupos, (r.clients ?? []).map((c: any) => String(c._id)))
    if (!grupos) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    await Reservation.updateOne({ _id: params.id }, { $set: { grupos } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao guardar os grupos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
