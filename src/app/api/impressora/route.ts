import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createHash, randomBytes } from 'crypto'
import mongoose from 'mongoose'
import { Impressora } from '@/models/crm/Impressao'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor } from '@/lib/permissoesServidor'
import { ipDoPedido } from '@/lib/limiteLogin'
import { quem } from '@/lib/crm/historico'
import { talao, lerTalao } from '@/lib/crm/faturacao'
import { centrarTalao, proximoTalao, devolverAFila, espera, ipDaRede } from '@/lib/crm/impressao'

export const dynamic = 'force-dynamic'

const COOKIE = 'impressora'
const hash = (chave: string) => createHash('sha256').update(chave).digest('hex')
const desligada = () => NextResponse.json({ error: 'desligada' }, { status: 401 })

// PUT { programa? } -> este computador passa a ser o que imprime (o que havia deixa de ser). Um gestor liga-o uma vez e
// fica ligado sem ninguém com a sessão iniciada: a chave (no cookie ou no programa) só serve para vir buscar talões.
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirGestor('bookings')
  if (erro) return erro
  const programa = (await req.json().catch(() => null))?.programa === true
  await ligarBD()
  const chave = randomBytes(32).toString('hex')
  // O programa só conta como ligado quando o abrirem
  await Impressora.findOneAndUpdate({}, { $set: { hash: hash(chave), visto: programa ? new Date(0) : new Date(), utilizador: quem(sessao), programa } }, { upsert: true })
  if (programa) return NextResponse.json({ chave })
  const r = NextResponse.json({ ok: true })
  r.cookies.set(COOKIE, chave, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/impressora', maxAge: 400 * 24 * 60 * 60 })
  return r
}

// POST -> o próximo talão por imprimir.
// O programa manda também o que fez: { encontradas: [ips] } depois de procurar, { falhou: id } se a impressora não respondeu
export async function POST(req: Request) {
  const programa = req.headers.get('authorization')?.match(/^Bearer (\w+)$/)?.[1]
  const chave = programa ?? cookies().get(COOKIE)?.value
  if (!chave) return desligada()
  const c = programa ? await req.json().catch(() => null) : null
  const encontradas: string[] | null = Array.isArray(c?.encontradas) ? c.encontradas.filter(ipDaRede).slice(0, 50) : null
  await ligarBD()
  const eu: any = await Impressora.findOneAndUpdate(
    { hash: hash(chave), programa: programa ? true : { $ne: true } },
    { $set: { visto: new Date(), ...(programa ? { ipLoja: ipDoPedido(Object.fromEntries(req.headers)) } : {}), ...(encontradas ? { encontradas } : {}) }, ...(encontradas ? { $unset: { procurar: 1 } } : {}) },
    { new: true },
  ).lean()
  if (!eu) return desligada()

  if (typeof c?.falhou === 'string' && mongoose.Types.ObjectId.isValid(c.falhou)) {
    const i = await devolverAFila(c.falhou)
    if (i) await Impressora.updateOne({ _id: eu._id }, { $set: { falhou: { ip: i.ip, data: new Date() } } })
  }
  if (programa && eu.procurar && Date.now() - +eu.procurar < 60_000) return NextResponse.json({ procurar: true })

  const i = await proximoTalao(!!programa)
  if (!i) return NextResponse.json({ espera: espera(eu.emUso) })
  try {
    const formato = programa ? 'escpos' : 'html'
    const dados = i.talao && i.formato === formato ? i.talao : await talao(i.doc, i.modo, formato)
    return NextResponse.json(programa ? { id: String(i._id), ip: i.ip, dados: centrarTalao(dados) } : { numero: i.numero, html: lerTalao(dados) })
  } catch (e) {
    console.error('Erro ao ir buscar o talão:', e)
    await devolverAFila(i._id)
    return NextResponse.json({ error: 'cloudware' }, { status: 502 })
  }
}
