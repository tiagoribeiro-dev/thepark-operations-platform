import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { podeVer } from '@/lib/permissoes'
import { getEmployeeById } from '@/lib/employeeService'
import HorasRegisto from '@/models/HorasRegisto'
import HorasMesFechado from '@/models/HorasMesFechado'
import Shift from '@/models/Shifts'
import { ligarBD, semCache, diasEsquecidos } from '@/lib/horas/servidor'
import { validarPeriodos, hojeLisboa } from '@/lib/horas/regras'

export const dynamic = 'force-dynamic'

// "As minhas horas": cada funcionário escreve as horas que trabalhou (das X às Y), dia a dia.
// Quem tem a Gestão de Horas pode ver e escrever as de outra pessoa com ?userId= / { userId }.

const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/** Quem é a pessoa das horas e se quem pede pode mexer nelas */
async function pessoa(pedido: string | null) {
  const sessao = await getServerSession(authOptions)
  if (!sessao?.user?.id) return { erro: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }) }
  const gestor = podeVer(sessao.user.role, sessao.user.permissions, 'horas')
  const userId = pedido && pedido !== sessao.user.id ? pedido : sessao.user.id
  if (userId !== sessao.user.id && !gestor) return { erro: NextResponse.json({ error: 'Sem acesso.' }, { status: 403 }) }
  const emp = await getEmployeeById(userId)
  if (!emp) return { erro: NextResponse.json({ error: 'Funcionário não encontrado.' }, { status: 404 }) }
  return { sessao, gestor, emp, proprio: userId === sessao.user.id }
}

// GET ?month=2026-12[&userId=] -> dias escritos, turnos do Horário (sugestão) e se o mês está fechado
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const month = searchParams.get('month') ?? hojeLisboa().slice(0, 7)
  if (!MES.test(month)) return NextResponse.json({ error: 'Mês inválido.' }, { status: 400 })
  await ligarBD()
  const p = await pessoa(searchParams.get('userId'))
  if (p.erro) return p.erro
  const doMes = { $gte: `${month}-01`, $lte: `${month}-31` }
  const [dias, turnos, fechado, esquecidos] = await Promise.all([
    HorasRegisto.find({ userId: p.emp.id, date: doMes }).sort({ date: 1 }).lean<any[]>(),
    p.emp.code ? Shift.find({ employeeCode: p.emp.code, date: doMes }).sort({ date: 1, startTime: 1 }).lean<any[]>() : [],
    HorasMesFechado.exists({ month }),
    diasEsquecidos(p.emp),
  ])
  return NextResponse.json(
    {
      nome: p.emp.name,
      meuId: p.sessao!.user.id,
      gestor: p.gestor,
      fechado: !!fechado,
      hoje: hojeLisboa(),
      esquecidos, // dias que trabalhou e não escreveu (últimos 31 dias)
      dias: dias.map(d => ({
        date: d.date, periods: d.periods, minutes: d.minutes,
        escritoEm: d.createdAt, alteradoEm: d.updatedAt, escritoPor: d.escritoPor || '',
      })),
      turnos: turnos.map(s => ({ date: s.date, start: s.startTime, end: s.endTime })),
    },
    { headers: semCache },
  )
}

// PUT { date, periods, userId? } -> guarda as horas desse dia (periods vazio = apagar o dia)
export async function PUT(req: Request) {
  const b = await req.json().catch(() => null)
  const date = typeof b?.date === 'string' ? b.date : ''
  if (!DATA.test(date)) return NextResponse.json({ error: 'Data inválida.', code: 'data' }, { status: 400 })
  if (date > hojeLisboa()) return NextResponse.json({ error: 'Não se pode escrever horas de dias que ainda não chegaram.', code: 'futuro' }, { status: 400 })
  const apagar = Array.isArray(b?.periods) && b.periods.length === 0
  const v = apagar ? null : validarPeriodos(b?.periods)
  if (!apagar && !v) return NextResponse.json({ error: 'Horas inválidas: a saída tem de ser depois da entrada e os períodos não se podem sobrepor.', code: 'horas' }, { status: 400 })

  await ligarBD()
  const p = await pessoa(typeof b?.userId === 'string' ? b.userId : null)
  if (p.erro) return p.erro
  if (!p.gestor && (await HorasMesFechado.exists({ month: date.slice(0, 7) }))) {
    return NextResponse.json({ error: 'Este mês já foi fechado. Fala com o admin.', code: 'fechado' }, { status: 403 })
  }
  try {
    if (apagar) {
      await HorasRegisto.deleteOne({ userId: p.emp.id, date })
    } else {
      await HorasRegisto.updateOne(
        { userId: p.emp.id, date },
        {
          $set: { userName: p.emp.name, periods: v!.periods, minutes: v!.minutes, escritoPor: p.proprio ? '' : p.sessao!.user.name ?? '' },
        },
        { upsert: true },
      )
    }
    return NextResponse.json({ ok: true }, { headers: semCache })
  } catch (e) {
    console.error('Erro ao guardar horas:', e)
    return NextResponse.json({ error: 'Não foi possível guardar. Tenta novamente.' }, { status: 500 })
  }
}
