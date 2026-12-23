import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { editarBooking } from '@/lib/crm/editarBooking'
import { aTempo, CLIENTE_SITE, ehPack, encomendaDoToken, horasCheiasSem, MAX_PESSOAS, podeAlterar, TIPOS_ALTERAVEIS } from '@/lib/crm/alterarReserva'
import { horasDoSite } from '@/lib/crm/campos'

export const dynamic = 'force-dynamic'

const dia = (d: string) => d.split('-').reverse().slice(0, 2).join('/')
const eur = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`

// POST { t, b, data, hora, pessoas } -> o cliente muda a reserva do site. Só para mais pessoas (as a mais pagam-se no dia).
export async function POST(req: Request) {
  const c = await req.json().catch(() => null)
  const id = encomendaDoToken(String(c?.t ?? ''))
  if (!id || !mongoose.Types.ObjectId.isValid(String(c?.b))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const data = String(c.data ?? '')
  const hora = String(c.hora ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(hora)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const b: any = await Booking.findOne({ _id: c.b, 'encomenda.id': id, origem: 'website', tipo: { $in: TIPOS_ALTERAVEIS } }).lean()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (!podeAlterar(b)) return NextResponse.json({ error: 'prazo' }, { status: 409 })
    const pessoas = ehPack(b) ? b.pessoas : Number(c.pessoas)
    if (!Number.isInteger(pessoas) || pessoas < b.pessoas || pessoas > Math.max(MAX_PESSOAS, b.pessoas)) return NextResponse.json({ error: 'pessoas' }, { status: 400 })
    if (!aTempo(data, hora)) return NextResponse.json({ error: 'prazo_novo' }, { status: 409 })
    const mudaLugar = data !== b.data || hora !== b.hora
    if (!mudaLugar && pessoas === b.pessoas) return NextResponse.json({ error: 'igual' }, { status: 400 })
    if (mudaLugar && !horasDoSite(b.tipo, pessoas).includes(hora)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    if ((await horasCheiasSem(data, pessoas, String(b._id))).includes(hora)) return NextResponse.json({ error: 'cheio' }, { status: 409 })

    // Noutro dia ou hora os campos escolhidos pela equipa já não valem
    // forcar: o lugar já se viu acima, com as regras do site
    const [status, r] = await editarBooking(String(b._id), { data, hora, pessoas, forcar: true, ...(mudaLugar ? { campos: [] } : {}) }, CLIENTE_SITE)
    if (status !== 200) return NextResponse.json({ error: r.error === 'pre_reserva' || r.error === 'fechado' ? 'cheio' : r.error }, { status })
    const emFalta = Number((r.participantes as any)?.emFalta ?? 0)
    const texto = `O cliente mudou a reserva no site: de ${dia(b.data)} às ${b.hora}, ${b.pessoas} pessoas, para ${dia(data)} às ${hora}, ${pessoas} pessoas.${emFalta > 0 ? ` Falta pagar ${eur(emFalta)} no dia.` : ''}`
    await Booking.updateOne({ _id: b._id }, { $push: { mensagens: { texto, tipo: 'sistema', importante: true, utilizador: CLIENTE_SITE } } })
    return NextResponse.json({ ok: true, emFalta })
  } catch (e) {
    console.error('Erro ao alterar a reserva pelo cliente:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
