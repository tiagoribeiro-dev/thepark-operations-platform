import { NextResponse } from 'next/server'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { CATALOGO_SITE } from '@/lib/crm/catalogoSite'

export const dynamic = 'force-dynamic'

// POST -> cria os Products que o site vende. Os que já existem (mesmo código) não são mexidos.
export async function POST() {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin.' }, { status: 403 })
  await ligarBD()
  let criados = 0
  for (const p of CATALOGO_SITE) {
    const r = await Produto.updateOne({ codigo: p.codigo }, { $setOnInsert: { ...p, ativo: true } }, { upsert: true })
    criados += r.upsertedCount
  }
  return NextResponse.json({ criados, jaExistiam: CATALOGO_SITE.length - criados })
}
