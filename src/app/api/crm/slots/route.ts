import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Fecho from '@/models/crm/Fecho'
import { ligarBD } from '@/lib/ligarBD'
import { exigirGestor } from '@/lib/permissoesServidor'
import { quem } from '@/lib/crm/historico'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { CAMPOS, lerCampos } from '@/lib/crm/campos'

export const dynamic = 'force-dynamic'

const DIA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/
const falha = (error: string, status: number) => NextResponse.json({ error }, { status })

// GET -> as horas fechadas de hoje em diante (só gestores)
export async function GET() {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  try {
    await ligarBD()
    return NextResponse.json(await Fecho.find({ ate: { $gte: diaLisboa(new Date()) } }).sort({ de: 1, horaDe: 1 }).limit(300).lean())
  } catch (e) {
    console.error('Erro ao ler as horas fechadas:', e)
    return falha('Erro', 500)
  }
}

// POST { de, ate, horaDe, horaAte, campos: [1..3], motivo } -> fecha essas horas, em cada dia de "de" a "ate"
export async function POST(req: Request) {
  const { sessao, erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const dias = (Date.parse(b?.ate) - Date.parse(b?.de)) / 86_400_000
  const campos = lerCampos(b?.campos)
  if (!DIA.test(b?.de) || !DIA.test(b?.ate) || !(dias >= 0 && dias <= 366) || !HORA.test(b?.horaDe) || !HORA.test(b?.horaAte) || b.horaDe >= b.horaAte || !campos.length) {
    return falha('invalido', 400)
  }
  try {
    await ligarBD()
    const f = await Fecho.create({
      de: b.de, ate: b.ate, horaDe: b.horaDe, horaAte: b.horaAte, campos: campos.length === CAMPOS ? [] : campos,
      motivo: typeof b.motivo === 'string' ? b.motivo.trim().slice(0, 120) : '', criadoPor: quem(sessao),
    })
    return NextResponse.json(f, { status: 201 })
  } catch (e) {
    console.error('Erro ao fechar horas:', e)
    return falha('Erro', 500)
  }
}

// DELETE ?id= -> volta a abrir essas horas
export async function DELETE(req: Request) {
  const { erro } = await exigirGestor(['bookings', 'crm'])
  if (erro) return erro
  const id = new URL(req.url).searchParams.get('id') ?? ''
  if (!mongoose.Types.ObjectId.isValid(id)) return falha('nao_encontrado', 404)
  try {
    await ligarBD()
    const r = await Fecho.deleteOne({ _id: id })
    return r.deletedCount ? NextResponse.json({ ok: true }) : falha('nao_encontrado', 404)
  } catch (e) {
    console.error('Erro ao abrir horas:', e)
    return falha('Erro', 500)
  }
}
