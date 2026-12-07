import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createHash, randomBytes } from 'crypto'
import { Impressora } from '@/models/crm/Impressao'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { talao } from '@/lib/crm/faturacao'
import { proximoTalao, devolverAFila } from '@/lib/crm/impressao'

export const dynamic = 'force-dynamic'

const COOKIE = 'impressora'
const hash = (chave: string) => createHash('sha256').update(chave).digest('hex')

// PUT -> este computador passa a ser o que imprime (o que havia deixa de ser). Um gestor liga-o uma vez e fica ligado
// sem ninguém com a sessão iniciada: o cookie só serve para vir buscar talões.
export async function PUT() {
  const { sessao, erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  await ligarBD()
  const chave = randomBytes(32).toString('hex')
  await Impressora.deleteMany({})
  await Impressora.create({ hash: hash(chave), visto: new Date(), utilizador: quem(sessao) })
  const r = NextResponse.json({ ok: true })
  r.cookies.set(COOKIE, chave, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/impressora', maxAge: 400 * 24 * 60 * 60 })
  return r
}

// POST -> o próximo talão por imprimir, ou {} se não há
export async function POST() {
  const chave = cookies().get(COOKIE)?.value
  if (!chave) return NextResponse.json({ error: 'desligada' }, { status: 401 })
  await ligarBD()
  if (!(await Impressora.findOneAndUpdate({ hash: hash(chave) }, { $set: { visto: new Date() } }))) return NextResponse.json({ error: 'desligada' }, { status: 401 })
  const i = await proximoTalao()
  if (!i) return NextResponse.json({})
  try {
    return NextResponse.json({ numero: i.numero, html: i.html ?? (await talao(i.doc, i.modo)) })
  } catch (e) {
    console.error('Erro ao ir buscar o talão:', e)
    await devolverAFila(i._id)
    return NextResponse.json({ error: 'cloudware' }, { status: 502 })
  }
}
