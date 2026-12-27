import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { chaveCerta } from '@/lib/crm/segredo'
import { receberDoBot } from '@/lib/crm/whatsapp'

export const dynamic = 'force-dynamic'

// POST /api/integracoes/whatsapp -> o bot de WhatsApp cria ou completa a lead de quem está a falar com ele (pelo telefone).
// Sem sessão: só aceita pedidos com "Authorization: Bearer <WHATSAPP_BOT_KEY>". Só escreve; nunca devolve dados de clientes.
export async function POST(req: Request) {
  if (!process.env.WHATSAPP_BOT_KEY) return NextResponse.json({ error: 'Integração não configurada' }, { status: 503 })
  const chave = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!chaveCerta(chave, process.env.WHATSAPP_BOT_KEY)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const b = await req.json().catch(() => null)
  if (!b || typeof b !== 'object' || Array.isArray(b)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const { estado, corpo } = await receberDoBot(b)
    return NextResponse.json(corpo, { status: estado })
  } catch (e) {
    console.error('Erro ao receber lead do WhatsApp:', e)
    return NextResponse.json({ error: 'Erro ao guardar' }, { status: 500 })
  }
}
