// Contas dos dashboards (leads e reservas). Puro: recebe os registos já lidos, não vai à base de dados.
import { nomesResponsaveis } from './responsaveis'
import { totais } from './precos'
import { fimDeSemana } from './feriados'
import { camposDoGrupo, CAMPOS, SESSAO_MIN } from './campos'

const HORA = 3_600_000
const DIA = 86_400_000

export const diaLisboa = (d: Date | string | number) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
export const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)
export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA) + 1
/** Segunda = 0 ... domingo = 6 */
export const diaDaSemana = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7
const media = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null)
export const dividir = (a: number, b: number) => (b ? a / b : null)
/** Os 12 meses (AAAA-MM) que acabam no mês desta data */
export const dozeMeses = (ate: string) => Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(Number(ate.slice(0, 4)), Number(ate.slice(5, 7)) - 12 + i, 1)).toISOString().slice(0, 7))

export function agrupar<T>(lista: T[], chave: (x: T) => string) {
  const m = new Map<string, T[]>()
  for (const x of lista) {
    const k = chave(x)
    const g = m.get(k)
    if (g) g.push(x)
    else m.set(k, [x])
  }
  return Array.from(m)
}

// ---------- Leads ----------

export const CAMINHO = ['new', 'contacted', 'offer_sent', 'slots_blocked', 'booked', 'invoiced']
const GANHA = CAMINHO.indexOf('booked')
// Fases que já não se usam, mas aparecem no histórico
const ANTIGAS: Record<string, string> = { follow_up: 'contacted', venue_visit: 'offer_sent', offer_accepted: 'offer_sent', aftersales: 'invoiced' }

export type Mudanca = { de: string; para: string; em: Date }
export type Lead = {
  _id: unknown; fase: string; faseAnterior?: string; faseDesde?: Date; createdAt: Date; contactadaEm?: Date; ultimoMovimento?: Date
  dataPretendida?: string; tipoCliente?: string; tipoEvento?: string; origem?: string; motivoPerda?: string; motivoPerdaTexto?: string
  nome?: string; apelido?: string; empresa?: string; responsavel?: { nome?: string }; outrosResponsaveis?: { nome?: string }[]; proveniencia?: { formulario?: string; campanha?: string }
  mudancas: Mudanca[] // do histórico, da mais antiga para a mais recente
}

/** Até onde chegou a lead (a fase de agora; se se perdeu, a mais longe por onde passou) e quando foi ganha. */
function percurso(l: Lead) {
  const fases = l.fase === 'lost' ? [l.faseAnterior ?? '', ...l.mudancas.flatMap(m => [m.de, m.para])] : [l.fase]
  const chegou = Math.max(0, ...fases.map(f => CAMINHO.indexOf(ANTIGAS[f] ?? f)))
  const ganha = l.fase === 'booked' || l.fase === 'invoiced'
  const em = l.mudancas.find(m => m.para === 'booked' || m.para === 'invoiced')?.em ?? l.faseDesde
  return { chegou, ganha, ganhaEm: ganha && em ? new Date(em) : null }
}

const horasAteContacto = (l: Lead) => (l.contactadaEm ? Math.max(0, +new Date(l.contactadaEm) - +new Date(l.createdAt)) / HORA : null)

function resumoLeads(leads: Lead[], agora: Date) {
  const horas = leads.map(horasAteContacto).filter((h): h is number => h !== null)
  // Só conta para as "24 horas" quem já foi contactado ou já as deixou passar
  const avaliadas = leads.filter(l => l.contactadaEm || +agora - +new Date(l.createdAt) > 24 * HORA)
  const percursos = leads.map(l => ({ l, ...percurso(l) }))
  const ganhas = percursos.filter(p => p.ganha)
  const perdidas = leads.filter(l => l.fase === 'lost').length
  return {
    recebidas: leads.length,
    horasContacto: media(horas),
    em24h: dividir(horas.filter(h => h <= 24).length, avaliadas.length),
    ganhas: ganhas.length,
    perdidas,
    abertas: leads.length - ganhas.length - perdidas,
    conversao: dividir(ganhas.length, leads.length),
    conversaoFechadas: dividir(ganhas.length, ganhas.length + perdidas),
    taxaPerda: dividir(perdidas, leads.length),
    diasGanhar: media(ganhas.filter(p => p.ganhaEm).map(p => Math.max(0, +p.ganhaEm! - +new Date(p.l.createdAt)) / DIA)),
  }
}

const gruposLeads = (leads: Lead[], agora: Date, chave: (l: Lead) => string) =>
  agrupar(leads, chave).map(([k, g]) => ({ chave: k, ...resumoLeads(g, agora) })).sort((a, b) => b.recebidas - a.recebidas)

const PARADAS = [30, 20, 10, 5, 4, 3, 2, 0]

/** leads = as dos últimos tempos (têm de cobrir o período, o anterior e 12 meses); abertas = todas as que estão em aberto agora. */
export function estatisticasLeads(leads: Lead[], abertas: Lead[], de: string, ate: string, agora: Date) {
  const hoje = diaLisboa(agora)
  const entre = (a: string, b: string) => leads.filter(l => { const d = diaLisboa(l.createdAt); return d >= a && d <= b })
  const n = diasEntre(de, ate)
  const atuais = entre(de, ate)

  const chegaram = atuais.map(percurso)
  const funil = CAMINHO.map((fase, i) => ({ fase, n: chegaram.filter(p => p.chegou >= i).length }))
    .map((f, i, todas) => ({ ...f, doTotal: dividir(f.n, atuais.length), daAnterior: i ? dividir(f.n, todas[i - 1].n) : null }))

  // Quanto tempo fica em cada fase (só as passagens que já aconteceram)
  const tempos: Record<string, number[]> = {}
  for (const l of atuais) {
    let desde = +new Date(l.createdAt)
    for (const m of l.mudancas) {
      (tempos[ANTIGAS[m.de] ?? m.de] ??= []).push(Math.max(0, +new Date(m.em) - desde) / DIA)
      desde = +new Date(m.em)
    }
  }

  const perdidas = atuais.filter(l => l.fase === 'lost')
  const contar = (l: Lead[], chave: (x: Lead) => string) => agrupar(l, chave).map(([k, g]) => ({ chave: k, n: g.length })).sort((a, b) => b.n - a.n)
  const curta = (l: Lead) => ({ _id: String(l._id), nome: [l.nome, l.apelido].filter(Boolean).join(' '), empresa: l.empresa ?? '', fase: l.fase, responsavel: nomesResponsaveis(l) })
  const paradas = abertas.map(l => ({ ...curta(l), dias: Math.max(0, Math.floor((+agora - +new Date(l.ultimoMovimento ?? l.createdAt)) / DIA)) })).sort((a, b) => b.dias - a.dias)

  const semana = Array(7).fill(0) as number[]
  const horas = Array(24).fill(0) as number[]
  for (const l of atuais) {
    semana[diaDaSemana(diaLisboa(l.createdAt))]++
    horas[Number(new Date(l.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon' }).slice(0, 2))]++
  }

  return {
    resumo: resumoLeads(atuais, agora),
    antes: resumoLeads(entre(somarDias(de, -n), somarDias(de, -1)), agora),
    agora: { abertas: abertas.length, paradas7: paradas.filter(p => p.dias > 7).length },
    funil,
    temposFase: CAMINHO.filter(f => tempos[f]).map(fase => ({ fase, dias: media(tempos[fase])!, n: tempos[fase].length })),
    perdas: { motivos: contar(perdidas, l => l.motivoPerda || ''), fases: contar(perdidas, l => ANTIGAS[l.faseAnterior ?? ''] ?? (l.faseAnterior || 'new')) },
    // A taxa de conversão ao contrário: as que não foram ganhas, perdidas (por motivo; sem ele, pela fase onde se perderam) ou ainda em aberto (por fase)
    naoFechadas: contar(atuais.filter((l, i) => !chegaram[i].ganha), l => (l.fase === 'lost' ? (!l.motivoPerda && l.faseAnterior ? `semMotivo:${ANTIGAS[l.faseAnterior] ?? l.faseAnterior}` : `lost:${l.motivoPerda || ''}`) : `open:${ANTIGAS[l.fase] ?? l.fase}`)),
    motivosEscritos: perdidas.filter(l => l.motivoPerdaTexto?.trim()).sort((a, b) => +new Date(b.ultimoMovimento ?? b.createdAt) - +new Date(a.ultimoMovimento ?? a.createdAt))
      .slice(0, 50).map(l => ({ ...curta(l), texto: l.motivoPerdaTexto!.trim() })),
    fases: [...CAMINHO, 'lost'].map(fase => ({ chave: fase, n: atuais.filter(l => l.fase === fase).length })),
    tipoCliente: gruposLeads(atuais, agora, l => l.tipoCliente || 'B2C'),
    origem: gruposLeads(atuais, agora, l => l.origem || 'other'),
    tipoEvento: gruposLeads(atuais, agora, l => l.tipoEvento || ''),
    // Uma lead de várias pessoas conta em cada uma delas
    responsavel: gruposLeads(atuais.flatMap(l => [l, ...(l.outrosResponsaveis ?? []).map(responsavel => ({ ...l, responsavel }))]), agora, l => l.responsavel?.nome || ''),
    campanha: gruposLeads(atuais.filter(l => l.proveniencia?.campanha), agora, l => l.proveniencia!.campanha!),
    formulario: gruposLeads(atuais.filter(l => l.proveniencia?.formulario), agora, l => l.proveniencia!.formulario!),
    meses: dozeMeses(ate).map(mes => {
      const r = resumoLeads(leads.filter(l => diaLisboa(l.createdAt).startsWith(mes)), agora)
      return { mes, recebidas: r.recebidas, ganhas: r.ganhas, perdidas: r.perdidas }
    }),
    semana, horas,
    paradas: PARADAS.map((desde, i) => ({ desde, ate: i ? PARADAS[i - 1] - 1 : null, n: paradas.filter(p => p.dias >= desde && (!i || p.dias < PARADAS[i - 1])).length })),
    listaParadas: paradas.filter(p => p.dias >= 2).slice(0, 30),
    dataPassada: abertas.filter(l => l.dataPretendida && l.dataPretendida < hoje).map(l => ({ ...curta(l), data: l.dataPretendida! })).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 30),
  }
}

// ---------- Reservas ----------

export type Reserva = {
  estado: string; tipo: string; origem?: string; data: string; hora: string; pessoas: number; tipoCliente?: string
  linhas: { produto?: unknown; nome: string; quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number }[]
  descontoCentimos?: number; pagamentos: { valorCentimos: number; metodo: string; data: Date; emissao?: boolean }[]
  criadoPor?: { nome?: string }; cliente?: unknown; createdAt?: Date; codigoPromocional?: string
  antiga?: boolean // veio do BookNow: tem pessoas e hora, mas não tem valores
}
type Produto = { codigo?: string; categoria?: string }

const inativa = (r: Reserva) => r.estado === 'cancelled' || r.estado === 'no_show'
const JOGAM = ['experience', 'kids_party', 'teambuilding', 'school']

function resumoReservas(lista: Reserva[]) {
  const ativas = lista.filter(r => !inativa(r))
  const comValor = ativas.filter(r => r.linhas.length).map(r => ({ r, t: totais(r) }))
  const soma = (f: (x: (typeof comValor)[number]) => number) => comValor.reduce((s, x) => s + f(x), 0)
  const valor = soma(x => x.t.bruto)
  const pessoas = ativas.reduce((s, r) => s + (r.pessoas || 0), 0)
  return {
    n: ativas.length, pessoas, valor,
    liquido: soma(x => x.t.liquido), pago: soma(x => x.t.pago), emFalta: soma(x => Math.max(0, x.t.emFalta)), desconto: soma(x => x.t.desconto),
    media: dividir(pessoas, ativas.length),
    ticket: dividir(valor, comValor.length),
    porPessoa: dividir(valor, soma(x => x.r.pessoas || 0)),
    canceladas: lista.filter(r => r.estado === 'cancelled').length,
    naoVieram: lista.filter(r => r.estado === 'no_show').length,
    taxaCancelamento: dividir(lista.length - ativas.length, lista.length),
  }
}

/** Que parte de uma festa é esta linha: experiência, um dos menus (o lanche próprio acabou a 23/12/2026, só há nas antigas), ou outra coisa */
function parteDaFesta(nome: string, p?: Produto) {
  if (p?.codigo === 'menu-no-cake' || /sem bolo/i.test(nome)) return 'semBolo'
  if (p?.codigo === 'menu-cake' || /com bolo/i.test(nome)) return 'comBolo'
  if (p?.codigo === 'menu-own' || /lanche pr[óo]prio|taxa de ocupa/i.test(nome)) return 'proprio'
  if (p?.categoria === 'party' || p?.categoria === 'experience' || /festa|anivers/i.test(nome)) return 'experiencia'
  return 'outros'
}

/** reservas = as que cobrem o período, o anterior e 12 meses, mais as que receberam pagamentos no período; vendas ao balcão incluídas (tipo 'sale'). */
export function estatisticasReservas(reservas: Reserva[], produtos: Map<string, Produto>, de: string, ate: string) {
  const n = diasEntre(de, ate)
  const entre = (a: string, b: string) => reservas.filter(r => r.data >= a && r.data <= b)
  const eVenda = (r: Reserva) => r.tipo === 'sale'
  const doPeriodo = entre(de, ate)
  const jogos = doPeriodo.filter(r => !eVenda(r))
  const ativas = jogos.filter(r => !inativa(r))
  const vendas = doPeriodo.filter(r => eVenda(r) && !inativa(r))
  const antes = entre(somarDias(de, -n), somarDias(de, -1))
  const resumo = resumoReservas(jogos)

  const atividades = agrupar(ativas, r => r.tipo).map(([tipo, g]) => {
    const dias = Array(7).fill(0) as number[]
    for (const r of g) dias[diaDaSemana(r.data)]++
    return { tipo, dias, peso: dividir(g.length, ativas.length), ...resumoReservas(g) }
  }).sort((a, b) => b.n - a.n)

  const festas = [false, true].map(fds => {
    const g = ativas.filter(r => r.tipo === 'kids_party' && fimDeSemana(r.data) === fds)
    const partes: Record<string, { qtd: number; valor: number }> = {}
    for (const k of ['experiencia', 'comBolo', 'semBolo', 'proprio', 'outros']) partes[k] = { qtd: 0, valor: 0 }
    for (const r of g) for (const l of r.linhas) {
      const p = partes[parteDaFesta(l.nome, produtos.get(String(l.produto ?? '')))]
      p.qtd += l.quantidade
      p.valor += Math.max(0, l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0))
    }
    const r = resumoReservas(g)
    return { fds, n: r.n, pessoas: r.pessoas, valor: r.valor, partes }
  })

  // Dia da semana x hora de início, em pessoas
  const mapa = Array.from({ length: 7 }, () => ({} as Record<string, number>))
  let minutosCampo = 0
  for (const r of ativas) {
    const h = /^\d{2}:/.test(r.hora) ? r.hora.slice(0, 2) : ''
    if (h) { const d = mapa[diaDaSemana(r.data)]; d[h] = (d[h] ?? 0) + (r.pessoas || 0) }
    if (JOGAM.includes(r.tipo) && r.pessoas > 0) { const g = camposDoGrupo(r.pessoas); minutosCampo += g.campos * g.rondas * SESSAO_MIN }
  }

  const porProduto = new Map<string, { nome: string; categoria: string; qtd: number; valor: number }>()
  const taxas = new Map<number, { base: number; iva: number }>()
  const comValor = [...ativas, ...vendas].filter(r => r.linhas.length)
  for (const r of comValor) {
    for (const l of r.linhas) {
      const x = porProduto.get(l.nome) ?? { nome: l.nome, categoria: produtos.get(String(l.produto ?? ''))?.categoria ?? 'other', qtd: 0, valor: 0 }
      x.qtd += l.quantidade
      x.valor += Math.max(0, l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0))
      porProduto.set(l.nome, x)
    }
    for (const t of totais(r).porTaxa) {
      const x = taxas.get(t.taxa) ?? { base: 0, iva: 0 }
      taxas.set(t.taxa, { base: x.base + t.base, iva: x.iva + t.iva })
    }
  }
  const listaProdutos = Array.from(porProduto.values()).sort((a, b) => b.valor - a.valor)

  const metodos = new Map<string, { n: number; valor: number }>()
  for (const r of reservas) for (const p of r.pagamentos) {
    if (p.emissao) continue // passou para um voucher: não é um pagamento
    const d = diaLisboa(p.data)
    if (d < de || d > ate) continue
    const x = metodos.get(p.metodo) ?? { n: 0, valor: 0 }
    metodos.set(p.metodo, { n: x.n + 1, valor: x.valor + p.valorCentimos })
  }

  const grupos = (lista: Reserva[], chave: (r: Reserva) => string) => agrupar(lista, chave).map(([k, g]) => { const x = resumoReservas(g); return { chave: k, n: x.n, pessoas: x.pessoas, valor: x.valor, desconto: x.desconto } }).sort((a, b) => b.valor - a.valor || b.n - a.n)
  const nossas = ativas.filter(r => !r.antiga)

  return {
    resumo, antes: resumoReservas(antes.filter(r => !eVenda(r))),
    vendas: { n: vendas.length, valor: resumoReservas(vendas).valor, antes: resumoReservas(antes.filter(eVenda)).valor },
    antigas: ativas.length - nossas.length,
    ocupacao: minutosCampo / (n * CAMPOS * 600), // 10 horas abertas por dia
    antecedencia: media(nossas.filter(r => r.createdAt).map(r => Math.max(0, diasEntre(diaLisboa(r.createdAt!), r.data) - 1))),
    meses: dozeMeses(ate).map(mes => {
      const g = reservas.filter(r => r.data.startsWith(mes))
      const x = resumoReservas(g.filter(r => !eVenda(r)))
      return { mes, n: x.n, pessoas: x.pessoas, valor: x.valor, vendas: resumoReservas(g.filter(eVenda)).valor }
    }),
    atividades, festas, mapa,
    produtos: listaProdutos.slice(0, 20),
    categorias: agrupar(listaProdutos, p => p.categoria).map(([chave, g]) => ({ chave, qtd: g.reduce((s, p) => s + p.qtd, 0), valor: g.reduce((s, p) => s + p.valor, 0) })).sort((a, b) => b.valor - a.valor),
    metodos: Array.from(metodos, ([chave, v]) => ({ chave, ...v })).sort((a, b) => b.valor - a.valor),
    iva: Array.from(taxas, ([taxa, v]) => ({ taxa, ...v })).sort((a, b) => b.taxa - a.taxa),
    origem: grupos(nossas, r => r.origem || 'other'),
    tipoCliente: grupos(nossas, r => r.tipoCliente || 'B2C'),
    equipa: grupos([...nossas, ...vendas], r => r.criadoPor?.nome || ''),
    codigos: grupos(nossas.filter(r => r.codigoPromocional), r => r.codigoPromocional!),
  }
}
