import { NextResponse } from 'next/server'
import HorasMarcacao from '@/models/HorasMarcacao'
import HorasCorrecao from '@/models/HorasCorrecao'
import HorasLivro from '@/models/HorasLivro'
import HorasLivroNome from '@/models/HorasLivroNome'
import HorasRegisto from '@/models/HorasRegisto'
import HorasMesFechado from '@/models/HorasMesFechado'
import { ligarBD, exigirAdmin, semCache } from '@/lib/horas/servidor'
import { IDS_EXCLUIDOS, estaExcluido, normalizarNome, sugerirFuncionario, type Marcacao, type LivroFuncionario } from '@/lib/horas/regras'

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

    // livros[mês][ID do relógio] = horas escritas no livro de ponto
    const livros: Record<string, Record<string, LivroFuncionario>> = {}
    for (const l of livrosBD) {
      livros[l.month] ??= {}
      livros[l.month][String(l.employeeId)] = {
        employeeName: l.employeeName,
        livroName: l.livroName,
        total: l.totalMinutes,
        days: (l.days ?? []).map((d: any) => ({ date: d.date, periods: d.periods, minutes: d.minutes })),
      }
    }
    // nome normalizado no livro -> ID no relógio (escolhas feitas em importações anteriores)
    const nomesLivro: Record<string, number> = Object.fromEntries(nomesBD.map(n => [n.nome, n.employeeId]))


    // Horas escritas no site ("As minhas horas"): ligam ao relógio pelo nome do login.
    // Substituem o livro em Excel desse funcionário/mês. Quem não ligar fica em semLigacao para o admin escolher.
    const nomesRelogio = new Map<number, string>()
    for (const m of marcacoes) nomesRelogio.set(m.employeeId, m.name)
    const pessoasRelogio = Array.from(nomesRelogio.entries())
    const semLigacao = new Set<string>()
    const doSite = new Set<string>()
    for (const r of registos) {
      const id = nomesLivro[normalizarNome(r.userName)] ?? sugerirFuncionario(r.userName, pessoasRelogio)
      if (id == null) {
        semLigacao.add(r.userName)
        continue
      }
      if (estaExcluido(id)) continue
      const month = r.date.slice(0, 7)
      livros[month] ??= {}
      if (!doSite.has(`${month}-${id}`)) {
        doSite.add(`${month}-${id}`)
        // Se já havia livro em Excel neste mês (ex. dezembro, mês da mudança), os dias do Excel ficam
        const excel = livros[month][String(id)]
        livros[month][String(id)] = {
          employeeName: nomesRelogio.get(id) ?? excel?.employeeName ?? r.userName,
          livroName: r.userName, total: 0, days: excel?.days ?? [], site: true,
        }
      }
      const l = livros[month][String(id)]
      // O que se escreveu no site para um dia substitui o desse dia no Excel
      l.days = l.days.filter(d => d.date !== r.date)
      l.days.push({ date: r.date, periods: r.periods, minutes: r.minutes, escritoEm: new Date(r.createdAt).toISOString() })
    }
    for (const chave of Array.from(doSite)) {
      const l = livros[chave.slice(0, 7)][chave.slice(8)]
      l.days.sort((a, b) => a.date.localeCompare(b.date))
      l.total = l.days.reduce((n, d) => n + d.minutes, 0)
    }

    return NextResponse.json(
      {
        records, livros, nomesLivro,
        semLigacao: Array.from(semLigacao).sort((a, b) => a.localeCompare(b, 'pt')),
        fechados: fechadosBD.map(f => f.month),
      },
      { headers: semCache },
    )
  } catch (e) {
    console.error('Erro ao carregar horas:', e)
    return NextResponse.json({ error: 'Não foi possível carregar as horas.', code: 'load_failed' }, { status: 500 })
  }
}
