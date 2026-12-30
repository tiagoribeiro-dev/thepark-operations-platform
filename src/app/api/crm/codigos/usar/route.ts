import { NextResponse } from 'next/server'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { codigoNaoServe, usosDosCodigos } from '@/lib/crm/codigos'
import { getEmployeeForAuth } from '@/lib/employeeService'
import { decifrarPin } from '@/lib/pin'
import { contarTentativa, ipDoPedido } from '@/lib/limiteLogin'
import { deOnde, registar } from '@/lib/registarSeguranca'

export const dynamic = 'force-dynamic'

const DIA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const lisboa = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }) // "2026-12-15 16:05:00"

// POST { codigo, data, hora, gerenteId, pin } -> o código, se serve para esta visita (data e hora: sem elas, agora).
// Se o código pede o PIN de um gestor e quem está no Office não é gestor: { error: 'pin' } até vir o PIN certo.
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado(['bookings', 'crm'])
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const codigo = typeof b?.codigo === 'string' ? b.codigo.trim().toUpperCase().slice(0, 30) : ''
  if (!codigo) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  const [hoje, agora] = lisboa().split(' ')
  const data = DIA.test(b?.data) ? b.data : hoje
  const hora = HORA.test(b?.hora) ? b.hora : agora.slice(0, 5)
  try {
    await ligarBD()
    const c: any = await CodigoPromo.findOne({ codigo }).lean()
    if (!c) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const usos = (await usosDosCodigos([codigo]))[codigo] ?? 0
    const motivo = codigoNaoServe(c, { hoje, data, hora, usos, onde: 'office' })
    if (motivo) return NextResponse.json({ error: motivo }, { status: 409 })

    if (c.pinGerente && !eGestor(sessao.user.role)) {
      if (!b.gerenteId || typeof b.pin !== 'string') return NextResponse.json({ error: 'pin' }, { status: 403 })
      const g = await getEmployeeForAuth(String(b.gerenteId))
      if (!g || !eGestor(g.role)) return NextResponse.json({ error: 'pin_errado' }, { status: 403 })
      // Conta antes de ver o PIN, como no login (4 números adivinham-se depressa)
      const limpar = await contarTentativa(String(b.gerenteId), ipDoPedido(Object.fromEntries(req.headers)), 'codigo')
      const certo = limpar && decifrarPin(g.pin, String(b.gerenteId)) === b.pin
      if (!certo) await registar(limpar ? 'falhou' : 'bloqueado', { ...deOnde(Object.fromEntries(req.headers)), nome: g.name, texto: `PIN de gestor para um código, na conta de ${sessao.user.name}` })
      if (!limpar) return NextResponse.json({ error: 'bloqueado' }, { status: 429 })
      if (!certo) return NextResponse.json({ error: 'pin_errado' }, { status: 403 })
      await limpar()
    }
    return NextResponse.json({ codigo: c.codigo, emPercentagem: c.emPercentagem, valor: c.valor, categorias: c.categorias, maxDescontoCentimos: c.maxDescontoCentimos ?? null })
  } catch (e) {
    console.error('Erro ao usar código:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
