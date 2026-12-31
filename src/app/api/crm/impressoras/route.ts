import { NextResponse } from 'next/server'
import Impressao, { Impressora } from '@/models/crm/Impressao'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor, exigirQuadrado } from '@/lib/permissoesServidor'
import { estadoImpressoras, ipDaRede, talaoTeste } from '@/lib/crm/impressao'

export const dynamic = 'force-dynamic'

const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET -> as impressoras da rede e se o computador que imprime está ligado. Quem pergunta está quase a imprimir: o programa
// acelera (menos com ?parada=1, da página Impressoras esquecida aberta)
export async function GET(req: Request) {
  const { erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  await ligarBD()
  if (!new URL(req.url).searchParams.has('parada')) await Impressora.updateOne({ programa: true }, { $set: { emUso: new Date() } })
  return NextResponse.json(await estadoImpressoras())
}

// PUT { lista: [{ ip, nome }] } -> guarda as impressoras
export async function PUT(req: Request) {
  const { erro } = await exigirGestor('bookings')
  if (erro) return erro
  const c = await req.json().catch(() => null)
  if (!Array.isArray(c?.lista) || c.lista.length > 10) return falha('invalido', 400)
  const lista = c.lista.map((x: any) => ({ ip: typeof x?.ip === 'string' ? x.ip.trim() : '', nome: typeof x?.nome === 'string' ? x.nome.trim().slice(0, 30) : '' }))
  if (!lista.every((x: any) => ipDaRede(x.ip))) return falha('Esse IP não é da rede da loja. Tem de ser do género 10.10.0.234.', 400)
  if (!lista.every((x: any) => x.nome)) return falha('Falta o nome da impressora.', 400)
  if (new Set(lista.map((x: any) => x.ip)).size < lista.length) return falha('Essa impressora já está na lista.', 400)
  await ligarBD()
  await Impressora.updateOne({ programa: true }, { $set: { lista } })
  return NextResponse.json({ ok: true })
}

// POST {} -> manda procurar impressoras na rede; POST { ip } -> imprime um teste nessa
export async function POST(req: Request) {
  const { erro } = await exigirGestor('bookings')
  if (erro) return erro
  const ip = (await req.json().catch(() => null))?.ip
  await ligarBD()
  const e = await estadoImpressoras()
  if (!e.programa || !e.ligada) return falha('O programa das impressoras está fechado.', 409)
  if (ip === undefined) await Impressora.updateOne({ programa: true }, { $set: { procurar: new Date() }, $unset: { encontradas: 1 } })
  else if (!ipDaRede(ip)) return falha('invalido', 400)
  else {
    await Impressora.updateOne({ programa: true }, { $unset: { falhou: 1 } })
    await Impressao.create({ numero: 'Teste', formato: 'escpos', talao: talaoTeste(e.lista.find(x => x.ip === ip)?.nome ?? '', ip), ip })
  }
  return NextResponse.json({ ok: true })
}
