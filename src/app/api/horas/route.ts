import { NextResponse } from 'next/server'
import HorasMarcacao from '@/models/HorasMarcacao'
import HorasCorrecao from '@/models/HorasCorrecao'
import HorasLivro from '@/models/HorasLivro'
import HorasLivroNome from '@/models/HorasLivroNome'
import HorasRegisto from '@/models/HorasRegisto'
import HorasMesFechado from '@/models/HorasMesFechado'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'
import { IDS_EXCLUIDOS, juntarLivros, type Marcacao } from '@/lib/horas/regras'

export const dynamic = 'force-dynamic'

// GET /api/horas -> todas as marcações já com as correções aplicadas,
// mais os livros de ponto importados (para comparar com o relógio)
export async function GET() {
  const { erro } = await exigirAdmin()
  if (erro) return erro

  try {
    await ligarBD()
    const [marcacoes, correcoes, livrosBD, nomesBD, registos, fechadosBD] = await Promise.all([
      HorasMarcacao.find({ employeeId: { $nin: IDS_EXCLUIDOS } }).sort({ date: 1, start: 1 }).lean<any[]>(),
      HorasCorrecao.find().lean<any[]>(),
      HorasLivro.find({ employeeId: { $nin: IDS_EXCLUIDOS } }).lean<any[]>(),
      HorasLivroNome.find().lean<any[]>(),
      HorasRegisto.find().sort({ date: 1 }).lean<any[]>(),
      HorasMesFechado.find().lean<any[]>(),
    ])
    const porChave = new Map(correcoes.map(c => [c.key, c]))

    const records: Marcacao[] = marcacoes.map(m => {
      const c = porChave.get(m.key)
      const base: Marcacao = {
        key: m.key,
        id: m.employeeId,
        name: m.name,
        date: m.date,
        start: m.start,
        end: m.end,
        minutes: m.minutes,
        nextDay: m.nextDay,
        state: m.state,
        revision: 0,
      }
      return c
        ? { ...base, start: c.start, end: c.end, nextDay: c.nextDay, minutes: c.minutes, state: c.state, revision: c.revision }
        : base
    })

    const { livros, nomesLivro, semLigacao } = juntarLivros(marcacoes, livrosBD, nomesBD, registos)

    return NextResponse.json(
      {
        records, livros, nomesLivro,
        semLigacao: Object.keys(semLigacao).sort((a, b) => a.localeCompare(b, 'pt')),
        fechados: fechadosBD.map(f => f.month),
      },
      { headers: semCache },
    )
  } catch (e) {
    console.error('Erro ao carregar horas:', e)
    return NextResponse.json({ error: 'Não foi possível carregar as horas.', code: 'load_failed' }, { status: 500 })
  }
}
