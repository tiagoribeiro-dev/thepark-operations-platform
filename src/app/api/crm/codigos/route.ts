import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { CATEGORIAS_PRODUTO } from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { nossasCategorias } from '@/lib/crm/produtos'
import { usosDosCodigos, aoCalhas, lerRegras } from '@/lib/crm/codigos'

export const dynamic = 'force-dynamic'

const limpar = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase().slice(0, 30) : '')

// GET -> todos, com quantas vezes cada um já foi usado (usar um código: POST /api/crm/codigos/usar)
export async function GET() {
  const { erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    const lista = await CodigoPromo.find().sort({ createdAt: -1 }).limit(2000).lean<any[]>()
    const usos = await usosDosCodigos(lista.map(c => c.codigo))
    return NextResponse.json(lista.map(c => ({ ...c, usos: usos[c.codigo] ?? 0 })))
  } catch (e) {
    console.error('Erro nos códigos:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST { codigo, emPercentagem, valor, categorias, ate, nota, limite, dias, horaDe, horaAte, maxDesconto, pinGerente, onde, quantos } -> novo código (só admin).
// quantos > 1: cria esse número de códigos de uso único, CODIGO-XXXXXX (o código escrito é o começo de todos).
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const codigo = limpar(b?.codigo)
  const quantos = Math.floor(Number(b?.quantos) || 1)
  const limite = Math.floor(Number(b?.limite) || 0)
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo) || quantos < 1 || quantos > 500 || (quantos > 1 && codigo.length > 20) || limite < 0) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const lidas = lerRegras(b, [...CATEGORIAS_PRODUTO, ...(await nossasCategorias())])
    if (!lidas) return NextResponse.json({ error: 'invalido' }, { status: 400 })
    const regras = { ...lidas, criadoPor: quem(sessao) }
    if (quantos === 1) {
      await CodigoPromo.create({ codigo, ...regras, limite: limite || undefined })
      return NextResponse.json({ ok: true, codigos: [codigo] }, { status: 201 })
    }
    // Muitos de uma vez: cada um só se usa uma vez; se calhar um repetido, esse fica de fora e faz-se outro
    const feitos: string[] = []
    const desde = new Date()
    for (let volta = 0; feitos.length < quantos && volta < 5; volta++) {
      const novos = Array.from(new Set(Array.from({ length: quantos - feitos.length }, () => `${codigo}-${aoCalhas(6)}`)))
      await CodigoPromo.insertMany(novos.map(c => ({ codigo: c, ...regras, limite: 1, lote: codigo })), { ordered: false }).catch(() => null)
      feitos.push(...(await CodigoPromo.find({ codigo: { $in: novos }, lote: codigo, createdAt: { $gte: desde } }).distinct('codigo')))
    }
    return NextResponse.json({ ok: true, codigos: feitos }, { status: 201 })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ error: 'existe' }, { status: 409 })
    console.error('Erro ao criar código:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// PATCH { id, ativo } ou { lote, ativo } -> ligar ou desligar (só admin)
export async function PATCH(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const lote = limpar(b?.lote)
  if (!lote && !mongoose.Types.ObjectId.isValid(b?.id)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  await CodigoPromo.updateMany(lote ? { lote } : { _id: b.id }, { $set: { ativo: b.ativo === true } })
  return NextResponse.json({ ok: true })
}

// PUT { id | lote, ...regras, limite } -> muda as regras de um código ou de um lote (só admin). O código em si não muda: pode já estar usado.
export async function PUT(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const lote = limpar(b?.lote)
  const limite = Math.floor(Number(b?.limite) || 0)
  if ((!lote && !mongoose.Types.ObjectId.isValid(b?.id)) || limite < 0) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  await ligarBD()
  const regras = lerRegras(b, [...CATEGORIAS_PRODUTO, ...(await nossasCategorias())])
  if (!regras) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  // Os de um lote são de uso único: o limite fica 1. O que ficar vazio sai do código (senão o undefined não apagava nada).
  const tudo: Record<string, unknown> = lote ? regras : { ...regras, limite: limite || undefined }
  const $set = Object.fromEntries(Object.entries(tudo).filter(([, v]) => v !== undefined))
  const $unset = Object.fromEntries(Object.keys(tudo).filter(k => tudo[k] === undefined).map(k => [k, 1]))
  const r = await CodigoPromo.updateMany(lote ? { lote } : { _id: b.id }, { $set, ...(Object.keys($unset).length ? { $unset } : {}) })
  if (!r.matchedCount) return NextResponse.json({ error: 'nao_existe' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
