import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { responderInquerito } from '@/lib/crm/inquerito'

export const dynamic = 'force-dynamic'

// Página pública do inquérito de satisfação: o token do link do email é a única chave.
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/

// GET ?token= -> o primeiro nome, a língua e a resposta que já houver
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? ''
  if (!TOKEN.test(token)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    await ligarBD()
    const b = await Booking.findOne({ 'inquerito.token': token }).select('nomeCliente cliente inquerito.nota inquerito.comentario').lean<any>()
    if (!b) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const idioma = b.cliente ? ((await Cliente.findById(b.cliente).select('idioma').lean<any>())?.idioma ?? 'pt') : 'pt'
    return NextResponse.json({ nome: String(b.nomeCliente ?? '').trim().split(/\s+/)[0], idioma, nota: b.inquerito?.nota ?? null, comentario: b.inquerito?.comentario ?? '' })
  } catch (e) {
    console.error('Erro ao ler inquérito:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST { token, nota 1-5, comentario } -> guarda (pode mudar a resposta)
export async function POST(req: Request) {
  const b = await req.json().catch(() => null)
  const nota = Number(b?.nota)
  if (!TOKEN.test(String(b?.token ?? '')) || !Number.isInteger(nota) || nota < 1 || nota > 5) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const ok = await responderInquerito(b.token, nota, typeof b.comentario === 'string' ? b.comentario.trim().slice(0, 1000) : '')
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  } catch (e) {
    console.error('Erro ao guardar inquérito:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
