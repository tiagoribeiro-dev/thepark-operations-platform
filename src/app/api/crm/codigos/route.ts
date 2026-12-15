import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { CATEGORIAS_PRODUTO } from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado, eAdmin } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { nossasCategorias } from '@/lib/crm/produtos'
import { usosDosCodigos } from '@/lib/crm/codigos'
import { randomInt } from 'crypto'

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

// Ex. 6 letras e números sem os que se confundem (0/O, 1/I)
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const aoCalhas = (n: number) => Array.from({ length: n }, () => LETRAS[randomInt(LETRAS.length)]).join('')
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

// POST { codigo, emPercentagem, valor, categorias, ate, nota, limite, dias, horaDe, horaAte, maxDesconto, pinGerente, onde, quantos } -> novo código (só admin).
// quantos > 1: cria esse número de códigos de uso único, CODIGO-XXXXXX (o código escrito é o começo de todos).
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  if (!eAdmin(sessao)) return NextResponse.json({ error: 'admin' }, { status: 403 })
  const b = await req.json().catch(() => null)
  const codigo = limpar(b?.codigo)
  const emPercentagem = b?.emPercentagem !== false
  const valor = Number(b?.valor)
  const quantos = Math.floor(Number(b?.quantos) || 1)
  const limite = Math.floor(Number(b?.limite) || 0)
  const maxDesconto = Math.round(Number(b?.maxDescontoCentimos) || 0)
  const horaDe = HORA.test(b?.horaDe) ? b.horaDe : '', horaAte = HORA.test(b?.horaAte) ? b.horaAte : ''
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo) || !(valor > 0 && valor <= (emPercentagem ? 100 : 10_000_000))) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  if (quantos < 1 || quantos > 500 || (quantos > 1 && codigo.length > 20) || limite < 0 || maxDesconto < 0 || (horaDe && horaAte && horaDe >= horaAte)) return NextResponse.json({ error: 'invalido' }, { status: 400 })
  try {
    await ligarBD()
    const categorias: string[] = [...CATEGORIAS_PRODUTO, ...(await nossasCategorias())]
    const regras = {
      emPercentagem, valor: emPercentagem ? valor : Math.round(valor),
      categorias: (Array.isArray(b.categorias) ? b.categorias : []).filter((c: any) => categorias.includes(c)),
      ate: /^\d{4}-\d{2}-\d{2}$/.test(b.ate) ? b.ate : '',
      nota: typeof b.nota === 'string' ? b.nota.trim().slice(0, 200) : '',
      dias: Array.from(new Set((Array.isArray(b.dias) ? b.dias : []).map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))).sort(),
      horaDe, horaAte,
      maxDescontoCentimos: maxDesconto || undefined,
      pinGerente: b.pinGerente === true,
      onde: ['office', 'site'].includes(b.onde) ? b.onde : 'ambos',
      criadoPor: quem(sessao),
    }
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
