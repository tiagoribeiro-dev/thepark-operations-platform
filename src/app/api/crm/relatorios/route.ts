import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Anthropic from '@anthropic-ai/sdk'
import Relatorio from '@/models/crm/Relatorio'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { leadsVisiveis } from '@/lib/crm/acessoLeads'
import { fazerRelatorio, iaLigada } from '@/lib/crm/relatorios'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// GET -> { ligada, relatorios } (os da própria pessoa); GET ?id= -> um deles, inteiro
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const id = new URL(req.url).searchParams.get('id')
  const meus = { 'autor.id': quem(sessao).id }
  await ligarBD()
  if (id) {
    const um = mongoose.Types.ObjectId.isValid(id) ? await Relatorio.findOne({ _id: id, ...meus }).lean() : null
    return um ? NextResponse.json(um) : NextResponse.json({ error: 'nao_existe' }, { status: 404 })
  }
  return NextResponse.json({ ligada: iaLigada(), relatorios: await Relatorio.find(meus).sort({ createdAt: -1 }).limit(50).select('titulo pedido createdAt').lean() })
}

// POST { pedido, lingua } -> a IA faz o relatório (demora) e fica guardado
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const pedido = String(b?.pedido ?? '').trim()
  if (pedido.length < 5 || pedido.length > 2000) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  if (!iaLigada()) return NextResponse.json({ error: 'desligada' }, { status: 503 })
  try {
    await ligarBD()
    const relatorio = await fazerRelatorio(pedido, eAdmin(sessao), b.lingua === 'en' ? 'en' : 'pt', await leadsVisiveis(sessao))
    return NextResponse.json(await Relatorio.create({ ...relatorio, pedido, autor: quem(sessao) }), { status: 201 })
  } catch (e) {
    console.error('Erro no relatório da IA:', e)
    const codigo = e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? 'chave'
      : e instanceof Anthropic.RateLimitError ? 'ocupada'
      : e instanceof Anthropic.APIError && e.status === 402 ? 'saldo' : 'falhou'
    return NextResponse.json({ error: codigo }, { status: 502 })
  }
}
