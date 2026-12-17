import { NextResponse } from 'next/server'
import Enquiry from '@/models/crm/Enquiry'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'

export const dynamic = 'force-dynamic'

// GET -> leads que chegaram a quem pergunta e ainda não abriu (as que os funcionários registaram, ou as que lhe enviaram)
export async function GET() {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  try {
    await ligarBD()
    const leads = await Enquiry.find({ porVer: String(sessao.user.id), ...(await leadsVisiveis(sessao)) })
      .sort({ createdAt: -1 }).limit(1000).select('numero nome apelido empresa tipoCliente tipoEvento criadoPor responsavel outrosResponsaveis enviada createdAt').lean()
    return NextResponse.json(leads)
  } catch (e) {
    console.error('Erro nos avisos de leads:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH -> marca todas como vistas
export async function PATCH() {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  try {
    await ligarBD()
    const eu = String(sessao.user.id)
    await Enquiry.updateMany({ porVer: eu }, { $pull: { porVer: eu } }, { timestamps: false })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Erro nos avisos de leads:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
