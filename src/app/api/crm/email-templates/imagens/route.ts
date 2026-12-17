import { NextResponse } from 'next/server'
import ImagemEmail from '@/models/crm/ImagemEmail'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestorCrm } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { IMAGENS_EMAIL, MAX_IMAGEM, tipoDaImagem } from '@/lib/crm/templates'

export const dynamic = 'force-dynamic'

// POST (formulário) imagem = ficheiro PNG, JPG ou GIF -> { url } para usar num modelo de email
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestorCrm()
  if (erro) return erro
  const f = (await req.formData().catch(() => null))?.get('imagem')
  if (!f || typeof f === 'string' || f.size > MAX_IMAGEM) return NextResponse.json({ error: 'imagem_invalida' }, { status: 400 })
  const dados = Buffer.from(await f.arrayBuffer())
  const tipo = tipoDaImagem(dados)
  if (!tipo) return NextResponse.json({ error: 'imagem_invalida' }, { status: 400 })
  try {
    await ligarBD()
    const nova = await ImagemEmail.create({ dados, tipo, criadoPor: quem(sessao) })
    return NextResponse.json({ url: `${IMAGENS_EMAIL}${nova._id}.${tipo}` }, { status: 201 })
  } catch (e) {
    console.error('Erro ao guardar a imagem do email:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
