import { NextResponse } from 'next/server'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { temChave, produtosPos, categoriasPos, TAXA } from '@/lib/crm/faturacao'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Categorias do Cloudware que se vendem como extras (os menus e experiências já cá estão, vindos do site)
const CATEGORIA: Record<string, string> = {
  'Águas': 'drinks', 'Café': 'drinks', 'Chá': 'drinks', Cerveja: 'drinks', Refrigerantes: 'drinks', Vinhos: 'drinks', 'Vinho do Porto': 'drinks', Gin: 'drinks', Whisky: 'drinks', Champanhe: 'drinks',
  Snacks: 'snacks', Chocolates: 'chocolates', Gelados: 'ice_cream', 'Pastilha Elástica': 'snacks', Comida: 'food',
}

// Produtos do site (código) -> o mesmo produto no Cloudware (referência), para a fatura
const LIGAR: Record<string, string> = {
  'the-break-in': 'VMAS8-24061049', 'mask-of-the-pharaoh': 'VDON7-24061097', 'dont-scream': 'VNAN6-24061024', roboclash: 'VNAN90-25092850',
  'nanoclash-focus': 'VMIS5-24061068', 'mission-planet-x': 'VMIS4-24061084', 'abyss-vault': 'VROB124-26050850', 'carnival-showdown': 'VPLA77-2501216',
  'play-again': 'VPLA46-24061855', 'aniversarios-semana': 'VAFT115-26010819', 'aniversarios-fim-de-semana': 'VWEE116-26010890',
  'menu-cake': 'VMEN113-26010743', 'menu-no-cake': 'VMEN114-26010798', bebidas: 'V1H-10-24061093', 'bar-aberto': 'V1H-9-24061024', 'bebidas-espumante': 'PACK2-ESPUMANTE', 'bar-aberto-espumante': 'BAR1H-ESPUMANTE', 'bar-aberto-2h': 'V1H-66-24110556', 'bar-aberto-2h-espumante': 'V1H-66-24110556',
  'coffee-break': 'VMEN118-26021351', sandochas: 'VMEN119-2602133', 'sandochas-vegan': 'VMEN120-26021313', volante: 'VMEN121-26021329', 'volante-vegan': 'VMEN122-26021374',
  'sala-reuniao': 'VSAL43-24061836', 'sala-formacao': 'VSAL42-24061877', 'visitas-estudo': 'VVIR125-26051379',
}

// POST -> traz as bebidas, snacks e comida do Cloudware. O preço e o IVA de lá mandam; o resto que se mude aqui fica.
export async function POST() {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'Só o admin.' }, { status: 403 })
  if (!temChave()) return NextResponse.json({ error: 'Falta a chave do Cloudware.' }, { status: 503 })
  try {
    const [produtos, categorias] = await Promise.all([produtosPos(), categoriasPos()])
    const nomeCategoria = new Map(categorias.map(c => [c.id, c.title]))
    await ligarBD()
    let criados = 0
    let atualizados = 0
    for (const p of produtos) {
      const subcategoria = nomeCategoria.get(p.category_id) ?? ''
      const categoria = CATEGORIA[subcategoria]
      const precoCentimos = Math.round(Number(p.gross_price) * 100)
      if (!categoria || !p.reference || !(precoCentimos > 0) || TAXA[p.tax_id] === undefined) continue
      const r = await Produto.updateOne(
        { codigo: p.reference },
        { $set: { posId: p.id, subcategoria, precoCentimos, taxaIva: TAXA[p.tax_id] }, $setOnInsert: { nome: p.title.replace(/\s*\\s*/g, ' / ').slice(0, 150), categoria, ativo: true } },
        { upsert: true },
      )
      criados += r.upsertedCount
      atualizados += r.matchedCount
    }
    for (const [codigo, ref] of Object.entries(LIGAR)) {
      const p = produtos.find(x => x.reference === ref)
      if (p) await Produto.updateOne({ codigo, posId: { $exists: false } }, { $set: { posId: p.id } })
    }
    return NextResponse.json({ criados, atualizados })
  } catch (e) {
    console.error('Erro ao importar do Cloudware:', e)
    return NextResponse.json({ error: 'Não foi possível falar com o Cloudware.' }, { status: 502 })
  }
}
