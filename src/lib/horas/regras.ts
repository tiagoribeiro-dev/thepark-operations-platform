// Regras da Gestão de Horas, partilhadas entre a página (browser) e a API.
// Não importar aqui nada que só funcione no servidor.

export const VALOR_HORA_CENTIMOS = 700 // 7 €/hora

// IDs do relógio NGTeco que NUNCA entram na gestão de horas (não são pagos à hora):
//   1 = Jose Marques (o chefe)
//   5 = Camila Marques (filha do chefe)
export const IDS_EXCLUIDOS: readonly number[] = [1, 5]
export const estaExcluido = (id: number) => IDS_EXCLUIDOS.includes(id)

export const ESTADOS = ['Completo', 'Por confirmar', 'Corrigido manualmente'] as const
export type Estado = (typeof ESTADOS)[number]

export interface Marcacao {
  key: string
  id: number          // ID do funcionário no relógio NGTeco
  name: string
  date: string        // "2026-10-02"
  start: string       // "10:02" ou "" se em falta
  end: string         // "15:03" ou "" se em falta
  minutes: number | null
  nextDay: boolean
  state: Estado
  revision: number    // 0 = sem correções
}

export interface Correcao {
  start: string
  end: string
  nextDay: boolean
  minutes: number
  state: 'Corrigido manualmente'
  revision: number
}

const RELOGIO = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const DATA = /^\d{4}-\d{2}-\d{2}$/

const paraMinutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))

/** Valida uma correção pedida pelo utilizador e devolve os dados a guardar (ou null). */
export function validarCorrecao(input: any): Correcao | null {
  if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0) return null
  if (typeof input.nextDay !== 'boolean') return null
  if (!RELOGIO.test(input.start) || !RELOGIO.test(input.end)) return null
  const duracao = paraMinutos(input.end) - paraMinutos(input.start) + (input.nextDay ? 1440 : 0)
  if (duracao <= 0 || duracao > 1440) return null
  return {
    start: input.start,
    end: input.end,
    nextDay: input.nextDay,
    minutes: duracao,
    state: 'Corrigido manualmente',
    revision: input.revision + 1,
  }
}

/** Chave estável de uma marcação, para as correções sobreviverem a reimportações. */
export const chaveMarcacao = (id: number, date: string, start: string) => `${id}-${date}-${start || 'sem-entrada'}`

// ---------------------------------------------------------------------------
// Importação do ficheiro exportado do relógio (CSV ou Excel)
// Colunas esperadas: ID; Funcionário; Data; Entrada; Saída; Duração (minutos); Estado
// ---------------------------------------------------------------------------

export interface LinhaImportada {
  id: number
  name: string
  date: string
  start: string
  end: string
  minutes: number | null
  state: Estado
}

const semAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const COLUNAS: Record<string, keyof LinhaImportada> = {
  id: 'id',
  funcionario: 'name',
  nome: 'name',
  data: 'date',
  entrada: 'start',
  saida: 'end',
  'duracao (minutos)': 'minutes',
  duracao: 'minutes',
  minutos: 'minutes',
  estado: 'state',
}

function normalizarData(valor: string): string {
  const v = valor.trim()
  if (DATA.test(v)) return v
  const pt = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/) // 02/10/2026
  if (pt) return `${pt[3]}-${pt[2].padStart(2, '0')}-${pt[1].padStart(2, '0')}`
  return ''
}

function normalizarHora(valor: string): string {
  const m = valor.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}

/**
 * Converte as linhas de um ficheiro (array de objetos por cabeçalho) em marcações.
 * Devolve as linhas válidas e os números das linhas com erro (para mostrar ao utilizador).
 */
export function lerLinhasImportadas(linhas: Record<string, unknown>[]): { validas: LinhaImportada[]; erros: number[] } {
  const validas: LinhaImportada[] = []
  const erros: number[] = []
  linhas.forEach((original, i) => {
    const linha: Partial<Record<keyof LinhaImportada, string>> = {}
    for (const [cabecalho, valor] of Object.entries(original)) {
      const campo = COLUNAS[semAcentos(cabecalho)]
      if (campo) linha[campo] = String(valor ?? '').trim()
    }
    const resultado = validarLinhaImportada(linha)
    if (resultado) validas.push(resultado)
    else if (Object.values(original).some(v => String(v ?? '').trim() !== '')) erros.push(i + 2) // +2: cabeçalho e base 1
  })
  return { validas, erros }
}

/** Valida uma linha já mapeada. Usada no browser e outra vez no servidor. */
export function validarLinhaImportada(linha: any): LinhaImportada | null {
  if (!linha) return null
  const id = Number(linha.id)
  const name = String(linha.name ?? '').trim().slice(0, 100)
  const date = normalizarData(String(linha.date ?? ''))
  const start = normalizarHora(String(linha.start ?? ''))
  const end = normalizarHora(String(linha.end ?? ''))
  if (!Number.isSafeInteger(id) || id < 0 || !name || !date) return null
  if (!start && !end) return null

  const textoMinutos = String(linha.minutes ?? '').trim()
  let minutes: number | null = textoMinutos === '' ? null : Number(textoMinutos)
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) return null
  if (!start || !end) minutes = null

  let state = ESTADOS.find(e => semAcentos(e) === semAcentos(String(linha.state ?? '')))
  if (!state) state = minutes === null ? 'Por confirmar' : 'Completo'
  if (minutes === null) state = 'Por confirmar'

  return { id, name, date, start, end, minutes, state }
}

// ---------------------------------------------------------------------------
// Relatório "Timecard Report" exportado pelo NGTeco Time
// ---------------------------------------------------------------------------
// O ficheiro tem um bloco por funcionário:
//
//   ,,,,Timecard Report,
//   Pay Period,,,01/10/2026-31/10/2026,
//   Employee,,,Matilde Osorio (2),
//   Date,,IN,OUT,Work Time, Daily Total, Note,
//   THU,01/10/2026,10:02 AM,03:03 PM,05:01,05:01,      <- 1.ª marcação do dia
//   ,,01:37 PM,04:55 PM,03:18,05:43,                   <- outra marcação no mesmo dia
//   SAT,03/10/2026,08:37 AM,,,,Missing OUT             <- falta a saída
//   FRI,02/10/2026,                                    <- dia sem marcações
//   Total Hours,,,,,90:01,
//
// As horas vêm em formato 12h (AM/PM) e a "Work Time" em HH:MM.

/** true se o texto parece um relatório do NGTeco Time (e não o CSV simples). */
export const eRelatorioNGTeco = (texto: string) => /^Employee,/m.test(texto) && /Timecard Report|Pay Period/.test(texto)

/** "07:51 AM" -> "07:51", "12:20 PM" -> "12:20", "12:05 AM" -> "00:05" */
function hora12para24(valor: string): string | null {
  const m = valor.trim().match(/^(\d{1,2}):(\d{2})\s*([AP])M$/i)
  if (!m) return null
  const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'P' ? 12 : 0)
  if (h > 23 || Number(m[2]) > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/** "04:51" -> 291 */
function duracaoParaMinutos(valor: string): number | null {
  const m = valor.trim().match(/^(\d{1,3}):(\d{2})$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export interface ResultadoRelatorio {
  validas: LinhaImportada[]
  erros: number[]                       // números das linhas que não se perceberam
  totais: Record<string, number>        // "Total Hours" de cada funcionário (minutos), por ID
}

/** Lê o "Timecard Report" do NGTeco Time e devolve uma marcação por cada par entrada/saída. */
export function lerRelatorioNGTeco(texto: string): ResultadoRelatorio {
  const validas: LinhaImportada[] = []
  const erros: number[] = []
  const totais: Record<string, number> = {}
  let funcionario: { id: number; name: string } | null = null
  let data = ''

  texto.replace(/^﻿/, '').split(/\r?\n/).forEach((linha, i) => {
    const numero = i + 1
    const c = linha.split(',').map(v => v.trim())
    if (c.every(v => v === '')) return

    if (c[0] === 'Employee') {
      // "Miguel  Santos  (12)" -> nome "Miguel Santos", ID 12
      const m = c.slice(1).join(' ').match(/^\s*(.+?)\s*\((\d+)\)\s*$/)
      funcionario = m ? { id: Number(m[2]), name: m[1].replace(/\s+/g, ' ') } : null
      if (!m) erros.push(numero)
      data = ''
      return
    }
    if (c[0] === 'Total Hours') {
      const total = duracaoParaMinutos(c[5] ?? '')
      if (funcionario && total != null) totais[String(funcionario.id)] = total
      funcionario = null
      return
    }
    if (c[0] === 'Pay Period' || c[0] === 'Date' || c[4] === 'Timecard Report') return
    if (!funcionario) return

    // Linha de dia ("THU,01/10/2026,...") ou continuação do mesmo dia (",,01:37 PM,...")
    if (c[0] !== '') {
      const d = c[1]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
      if (!d) { erros.push(numero); return }
      data = `${d[3]}-${d[2]}-${d[1]}`
    } else if (!data) {
      erros.push(numero)
      return
    }

    const entradaTexto = c[2] ?? ''
    const saidaTexto = c[3] ?? ''
    if (!entradaTexto && !saidaTexto) return // dia sem marcações

    const start = entradaTexto ? hora12para24(entradaTexto) : ''
    const end = saidaTexto ? hora12para24(saidaTexto) : ''
    if (start === null || end === null) { erros.push(numero); return }

    let minutes: number | null = null
    if (start && end) {
      minutes = duracaoParaMinutos(c[4] ?? '')
      if (minutes == null) {
        // Sem "Work Time": calcula pela diferença (saída depois da meia-noite conta como dia seguinte)
        const diff = paraMinutos(end) - paraMinutos(start)
        minutes = diff >= 0 ? diff : diff + 1440
      }
    }

    validas.push({
      id: funcionario.id,
      name: funcionario.name,
      date: data,
      start,
      end,
      minutes,
      state: minutes == null ? 'Por confirmar' : 'Completo',
    })
  })

  return { validas, erros, totais }
}

// ---------------------------------------------------------------------------
// Livro de ponto (Excel escrito pelos funcionários) - para comparar com o relógio
// ---------------------------------------------------------------------------

export interface DiaLivro {
  date: string                 // "2026-10-04"
  periods: [string, string][]  // [["15:00","19:05"]]
  minutes: number
  escritoEm?: string           // só nas horas escritas no site: quando foi escrito (ISO)
}

/** Horas do livro de ponto de um funcionário, como a API as devolve. */
export interface LivroFuncionario {
  employeeName: string
  livroName: string
  total: number
  days: DiaLivro[]
  site?: boolean               // true = escrito no site ("As minhas horas"), não importado do Excel
}

/** Normaliza um nome para comparar ("Inês  Paquete" -> "ines paquete"). */
export const normalizarNome = (s: string) => semAcentos(s).replace(/\s+/g, ' ')

/**
 * Sugere o funcionário do relógio para um nome do livro de ponto.
 * Os livros usam nomes completos ("Miguel Marques Santos") e o relógio nomes curtos
 * ("Miguel Santos"): é o mesmo se todas as palavras do nome do relógio estiverem no do livro.
 */
export function sugerirFuncionario(livroName: string, pessoas: [number, string][]): number | null {
  const palavrasLivro = new Set(normalizarNome(livroName).split(' '))
  const candidatos = pessoas.filter(([, nome]) => {
    const palavras = normalizarNome(nome).split(' ').filter(Boolean)
    return palavras.length > 0 && palavras.every(p => palavrasLivro.has(p))
  })
  return candidatos.length === 1 ? candidatos[0][0] : null
}

/**
 * Valida os períodos de um dia ([["10:00","14:00"], ...], 1 a 4, sem se sobreporem).
 * Devolve-os por ordem e os minutos (calculados aqui, não se confia no browser), ou null.
 */
export function validarPeriodos(input: unknown): { periods: [string, string][]; minutes: number } | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 4) return null
  const periods: [string, string][] = []
  for (const p of input) {
    if (!Array.isArray(p) || !RELOGIO.test(p[0]) || !RELOGIO.test(p[1])) return null
    if (paraMinutos(p[1]) <= paraMinutos(p[0])) return null
    periods.push([p[0], p[1]])
  }
  periods.sort((a, b) => a[0].localeCompare(b[0]))
  for (let i = 1; i < periods.length; i++) if (periods[i][0] < periods[i - 1][1]) return null
  return { periods, minutes: periods.reduce((n, p) => n + paraMinutos(p[1]) - paraMinutos(p[0]), 0) }
}

/** Data de hoje em Portugal ("2026-12-04"), igual no servidor e no browser. */
export const hojeLisboa = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------

export const formatarHoras = (m: number | null, porConfirmar = 'Por confirmar') =>
  m == null ? porConfirmar : (m < 0 ? '−' : '') + Math.floor(Math.abs(m) / 60) + 'h ' + String(Math.abs(m) % 60).padStart(2, '0') + 'm'

export const dataPT = (d: string) => d.split('-').reverse().join('/')

/** Segunda-feira da semana de uma data ("2026-10-08" -> "2026-10-05"). */
export function segundaFeira(date: string): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export const centimosAPagar = (minutos: number) => Math.round((minutos * VALOR_HORA_CENTIMOS) / 60)

/**
 * As horas que cada pessoa escreveu: o livro em Excel e o que se escreveu no site, sem contar duas vezes o mesmo dia.
 * Usado na Gestão de Horas e na Gestão Financeira, para darem o mesmo. semLigacao = quem escreveu no site e ainda não está ligado ao relógio.
 */
export function juntarLivros(marcacoes: { employeeId: number; name: string }[], livrosBD: any[], nomesBD: any[], registos: any[]) {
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
  const semLigacao: Record<string, DiaLivro[]> = {}
  const doSite = new Set<string>()
  for (const r of registos) {
    const id = nomesLivro[normalizarNome(r.userName)] ?? sugerirFuncionario(r.userName, pessoasRelogio)
    if (id == null) {
      (semLigacao[r.userName] ??= []).push({ date: r.date, periods: r.periods, minutes: r.minutes })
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
  return { livros, nomesLivro, semLigacao }
}
