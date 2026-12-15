import { NextResponse } from 'next/server'
import Filtros from '@/models/crm/Filtros'
import { ligarBD } from '@/lib/ligarBD'
import { exigirSessao } from '@/lib/permissoesServidor'
import { LISTAS } from '@/lib/crm/listasComFiltros'

export const dynamic = 'force-dynamic'

const existe = (lista: unknown): lista is string => (LISTAS as readonly unknown[]).includes(lista)

// GET ?lista=leads -> { valor }: os filtros que a pessoa deixou nessa lista ('' = nenhum, null = nunca mexeu). Cada um só vê e muda os seus.
export async function GET(req: Request) {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  const lista = new URL(req.url).searchParams.get('lista')
  if (!existe(lista)) return NextResponse.json({ error: 'Lista inválida' }, { status: 400 })
  try {
    await ligarBD()
    const f = await Filtros.findById(String(sessao.user.id)).lean<any>()
    return NextResponse.json({ valor: f?.listas?.[lista] ?? null })
  } catch (e) {
    console.error('Erro ao ler os filtros:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PUT { lista, valor } -> grava
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirSessao()
  if (erro) return erro
  const { lista, valor } = await req.json().catch(() => ({}))
  if (!existe(lista) || typeof valor !== 'string' || valor.length > 3000) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
  try {
    await ligarBD()
    await Filtros.updateOne({ _id: String(sessao.user.id) }, { $set: { [`listas.${lista}`]: valor } }, { upsert: true })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro ao gravar os filtros:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
