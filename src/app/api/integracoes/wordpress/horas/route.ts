import { NextResponse } from 'next/server'
import { ligarBD } from '@/lib/ligarBD'
import { ocupacao } from '@/lib/crm/disponibilidade'
import { horasCheias } from '@/lib/crm/campos'
import { tipoDaOferta } from '@/lib/crm/catalogoSite'
import { chaveCerta } from '@/lib/crm/segredo'

export const dynamic = 'force-dynamic'

// GET ?data=AAAA-MM-DD&pessoas=N&oferta=X -> { cheias: ["15:00", ...] }: horas em que esse grupo já não cabe.
// Só diz as horas (nunca quem reservou). Protegido pela mesma chave das encomendas e formulários.
export async function GET(req: Request) {
  if (!chaveCerta(req.headers.get('x-thepark-secret'), process.env.WORDPRESS_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const p = new URL(req.url).searchParams
  const data = p.get('data') ?? ''
  const pessoas = Number(p.get('pessoas'))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !(pessoas >= 1 && pessoas <= 1000)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  // As salas não usam os campos de jogo
  if (tipoDaOferta(p.get('oferta') ?? '', pessoas).tipo === 'room_rental') return NextResponse.json({ cheias: [] })
  try {
    await ligarBD()
    // Os dados de demonstração não tapam horas aos clientes verdadeiros (pode sair quando forem apagados)
    const doDia = ((await ocupacao(data, data))[data] ?? []).filter(o => !o.demo)
    return NextResponse.json({ cheias: horasCheias(doDia, Math.ceil(pessoas)) })
  } catch (e) {
    console.error('Erro nas horas para o site:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
