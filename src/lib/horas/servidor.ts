// Utilitários só de servidor para as rotas /api/horas.
import { getServerSession } from 'next-auth'
import { NextResponse } from 'next/server'
import { authOptions } from '@/lib/auth'
import { podeVer } from '@/lib/permissoes'
import HorasRegisto from '@/models/HorasRegisto'
import HorasMarcacao from '@/models/HorasMarcacao'
import HorasLivroNome from '@/models/HorasLivroNome'
import HorasLivro from '@/models/HorasLivro'
import HorasMesFechado from '@/models/HorasMesFechado'
import Shift from '@/models/Shifts'
import { hojeLisboa, normalizarNome, sugerirFuncionario, estaExcluido } from '@/lib/horas/regras'

export { ligarBD } from '@/lib/ligarBD'

/**
 * Garante que quem faz o pedido pode usar a Gestão de Horas (admin, ou Host/Manager com esse quadrado).
 * Devolve { sessao } se estiver tudo bem, ou { erro } com a resposta a devolver.
 */
export async function exigirAdmin() {
  const sessao = await getServerSession(authOptions)
  if (!sessao) return { erro: NextResponse.json({ error: 'Não autenticado.', code: 'unauthenticated' }, { status: 401 }) }
  if (!podeVer(sessao.user.role, sessao.user.permissions, 'horas')) {
    return { erro: NextResponse.json({ error: 'Sem acesso à Gestão de Horas.', code: 'forbidden' }, { status: 403 }) }
  }
  return { sessao }
}

export const semCache = { 'Cache-Control': 'private, no-store' }

/**
 * Dias em que a pessoa trabalhou (picou o ponto no relógio, ou tinha turno no Horário)
 * e ainda não escreveu as horas em "As Minhas Horas". Últimos 31 dias até ontem, sem meses fechados.
 */
const HORAS_NO_SITE_DESDE = '2026-12-01'

export async function diasEsquecidos(emp: { id: string; name: string; code?: string }): Promise<string[]> {
  const hoje = hojeLisboa()
  const d = new Date(`${hoje}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 31)
  const inicio = d.toISOString().slice(0, 10)
  // Antes de dezembro de 2026 as horas eram escritas no Excel: não avisar desses dias
  const periodo = { $gte: inicio > HORAS_NO_SITE_DESDE ? inicio : HORAS_NO_SITE_DESDE, $lt: hoje }

  // ID desta pessoa no relógio: ligação guardada, ou pelo nome
  const ligacao: any = await HorasLivroNome.findOne({ nome: normalizarNome(emp.name) }).lean()
  let idRelogio: number | null = ligacao?.employeeId ?? null
  if (idRelogio == null) {
    const nomes = await HorasMarcacao.aggregate([{ $group: { _id: '$employeeId', name: { $first: '$name' } } }])
    idRelogio = sugerirFuncionario(emp.name, nomes.map((n: any) => [n._id, n.name]))
  }
  if (idRelogio != null && estaExcluido(idRelogio)) return []

  const [relogio, turnos, escritos, fechados, excel] = await Promise.all([
    idRelogio != null ? HorasMarcacao.distinct('date', { employeeId: idRelogio, date: periodo }) : [],
    emp.code ? Shift.distinct('date', { employeeCode: emp.code, date: periodo }) : [],
    HorasRegisto.distinct('date', { userId: emp.id, date: periodo }),
    HorasMesFechado.distinct('month'),
    idRelogio != null ? HorasLivro.distinct('days.date', { employeeId: idRelogio }) : [],
  ])
  // Já escrito no site, ou ainda no livro de ponto em Excel (mês da mudança)
  const feitos = new Set<string>([...(escritos as string[]), ...(excel as string[])])
  return Array.from(new Set<string>([...(relogio as string[]), ...(turnos as string[])]))
    .filter(dia => !feitos.has(dia) && !(fechados as string[]).includes(dia.slice(0, 7)))
    .sort()
}
