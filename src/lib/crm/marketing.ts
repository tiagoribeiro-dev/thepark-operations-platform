// Contas do Marketing. Puro: recebe uma linha por campanha e por dia, que é o que o Facebook, o Google, o TikTok, o LinkedIn e o ChatGPT dão.
import { agrupar, diaLisboa, diasEntre, dividir, dozeMeses, somarDias } from './estatisticas'
import { totais, type Linha } from './precos'

export const CANAIS = ['meta', 'google_ads', 'tiktok', 'linkedin', 'chatgpt'] as const
export type Canal = (typeof CANAIS)[number]
/** Os anúncios e o site: quem lá pediu ou reservou sem se saber de um anúncio */
export const SITIOS = [...CANAIS, 'website'] as const
export type Sitio = (typeof SITIOS)[number]

// semValor = reservas ganhas de que o Office não sabe o preço: o retorno verdadeiro é maior
const NUMEROS = ['gasto', 'impressoes', 'interacoes', 'cliques', 'leads', 'reservas', 'retorno', 'semValor'] as const
type Numeros = Record<(typeof NUMEROS)[number], number>
/** gasto, retorno e liquido em cêntimos; retorno = valor das reservas que vieram do anúncio, com IVA; liquido = o mesmo sem IVA, com a taxa de cada produto */
export type LinhaMarketing = Numeros & { liquido: number; dia: string; campanha: string; canal: Sitio }
/** Uma campanha da conta de anúncios, mesmo que não tenha gasto nada nestas datas */
export type CampanhaMarketing = { canal: Canal; nome: string; ativa: boolean }

/** O que se leu à mão no LinkedIn (RetratoAnuncios). Os públicos vêm com os nomes em inglês, como o LinkedIn os dá. */
export const PUBLICO = ['setores', 'areas', 'niveis', 'cargos', 'pessoas', 'zonas'] as const
export type Retrato = {
  lidoEm: string
  totalEmpresas: number
  campanhas: { nome: string; de: string; ate: string; gasto: number; impressoes: number; cliques: number; aoSite: number; videos: number; interacoes: number; seguidores: number; conversoes: number; pedidos: number }[]
  recentes: { nome: string; pais: string; pessoas: string; vezes: number; interacoes: number }[]
  empresas: { nome: string; vezes: number; cliques: number }[]
  publico: Record<(typeof PUBLICO)[number], { nome: string; vezes: number }[]>
}

// Antes deste dia ninguém guardava que um pedido vinha do LinkedIn: esse gasto não se pode dividir pelos pedidos nem pelas reservas
const LINKEDIN_COM_RASTO = '2026-12-21'

/** Houve anúncios no LinkedIn, mas não se sabe que pedidos trouxeram: "0" seria falso */
export const semSaber = (s: { canal: string; semRasto: number; leads: number; reservas: number }) => s.canal === 'linkedin' && s.semRasto > 0 && !s.leads && !s.reservas

function somar(linhas: LinhaMarketing[]) {
  const s = Object.fromEntries(NUMEROS.map(n => [n, linhas.reduce((t, l) => t + l[n], 0)])) as Numeros
  const semRasto = linhas.reduce((t, l) => t + (l.canal === 'linkedin' && l.dia < LINKEDIN_COM_RASTO ? l.gasto : 0), 0)
  const gasto = s.gasto - semRasto
  return { ...s, semRasto, media: dividir(s.retorno, s.reservas - s.semValor), porClique: dividir(s.gasto, s.cliques), porLead: gasto ? dividir(gasto, s.leads) : null, porReserva: dividir(gasto, s.reservas),
    // Se nenhuma reserva tem preço no Office, não se sabe quanto rendeu: 0 € seria falso
    porEuro: s.reservas && s.reservas === s.semValor ? null : dividir(s.retorno, gasto) }
}

/** Os números entre duas datas (nunca depois de hoje) e os do mesmo número de dias antes. */
export function dadosMarketing(lidas: LinhaMarketing[], { de, ate, canal, hoje, semIva }: { de: string; ate: string; canal: string; hoje: string; semIva?: boolean }, todas: CampanhaMarketing[] = []) {
  const linhas = semIva ? lidas.map(l => ({ ...l, retorno: l.liquido })) : lidas
  const fim = ate < hoje ? ate : hoje
  const dias = diasEntre(de, fim)
  // Sem canal são todos os anúncios. O site fica à parte: o que lá se vende sem anúncio não é retorno do dinheiro gasto
  const doCanal = linhas.filter(l => (canal ? l.canal === canal : l.canal !== 'website'))
  const entre = (a: string, b: string) => doCanal.filter(l => l.dia >= a && l.dia <= b)
  const agora = entre(de, fim)
  // Todas as campanhas que se conhecem, também as desativadas e as que não gastaram nada nestas datas (do site, só o que houve nestas datas)
  const id = (c: { canal: string }, nome: string) => `${c.canal} ${nome}`
  const estados = new Map(todas.filter(c => !canal || c.canal === canal).map(c => [id(c, c.nome), c]))
  const comMovimento = new Map(agrupar(agora, l => id(l, l.campanha)))
  const nomes = new Map([...Array.from(estados.values()), ...doCanal.filter(l => l.campanha && l.canal !== 'website').map(l => ({ canal: l.canal, nome: l.campanha })), ...agora.map(l => ({ canal: l.canal, nome: l.campanha }))].map(c => [id(c, c.nome), c]))
  const meses = new Map(agrupar(doCanal, l => l.dia.slice(0, 7)))
  // Com pedidos sem nome de campanha, o custo e o retorno de cada campanha desse sítio sairiam errados: não se mostram
  const semNome = new Set(agora.filter(l => !l.campanha && l.leads).map(l => l.canal))
  // Só se compara com o período anterior se já houver dados desde o princípio dele: senão a subida é falsa
  const primeiro = (l: LinhaMarketing[]) => l.reduce((p, x) => (!p || x.dia < p ? x.dia : p), '')
  const antesDe = somarDias(de, -dias)
  // No geral, o LinkedIn não conta para isto: foi lido desde 2025, mas os outros sítios só têm dados mais tarde
  const completos = canal ? doCanal : doCanal.filter(l => l.canal !== 'linkedin')
  const desde = primeiro(completos)
  const desdeGasto = primeiro(completos.filter(l => l.gasto || l.impressoes || l.cliques))
  // O gasto por dia só conta os dias desde que há gasto: antes disso não é 0, não se sabe
  const comGasto = primeiro(doCanal.filter(l => l.gasto))
  return {
    dias, desde, desdeGasto, antesDe,
    diasComGasto: comGasto > de && comGasto <= fim ? diasEntre(comGasto, fim) : dias,
    compara: !!desde && desde <= antesDe,
    comparaGasto: !!desdeGasto && desdeGasto <= antesDe,
    semNome: agora.some(l => l.gasto && semNome.has(l.canal)),
    resumo: somar(agora),
    antes: somar(entre(antesDe, somarDias(de, -1))),
    sitios: SITIOS.map(s => ({ canal: s, ...somar(linhas.filter(l => l.canal === s && l.dia >= de && l.dia <= fim)) })),
    // ativa: undefined = a conta de anúncios não está ligada, não se sabe
    campanhas: Array.from(nomes, ([id, c]) => ({ id, nome: c.nome, canal: c.canal, ativa: estados.get(id)?.ativa, ...somar(comMovimento.get(id) ?? []), ...(semNome.has(c.canal) ? { porLead: null, porEuro: null } : {}) }))
      .sort((a, b) => b.retorno - a.retorno || b.gasto - a.gasto || Number(b.ativa ?? 0) - Number(a.ativa ?? 0)),
    meses: dozeMeses(fim).map(mes => ({ mes, ...somar(meses.get(mes) ?? []) })),
  }
}
export type DadosMarketing = ReturnType<typeof dadosMarketing>

// ---------- Do Office ----------
// Os pedidos (leads) que vieram de cada sítio e as reservas feitas no site (as que vieram de um anúncio ou do ChatGPT contam nesse sítio).
// O gasto, as vezes que viram e os cliques vêm das contas dos anúncios (GastoAnuncio) e juntam-se na API.

type LeadM = { createdAt: Date | string; origem?: string; fase?: string; cliente?: unknown; reserva?: unknown; proveniencia?: { campanha?: string; formulario?: string }; linhas?: Linha[]; descontoCentimos?: number }
type ReservaM = { _id?: unknown; referenciaExterna?: string; createdAt: Date | string; origem?: string; tipo?: string; estado?: string; proveniencia?: { canal?: string; campanha?: string }; linhas?: Linha[]; descontoCentimos?: number }
const doSitio = (c: unknown): c is Sitio => SITIOS.includes(c as Sitio)
/** Uma lead ganha é uma reserva. */
export const ganha = (l: { fase?: string }) => l.fase === 'booked' || l.fase === 'invoiced'

// As leads do Salesforce trazem o nome do formulário (ou só "fb", "ig" ou "google"); contam na campanha que o usava (visto dia a dia na conta da Meta)
const CAMPANHA_DO_FORMULARIO: Record<string, string> = {
  'Meta Ads - Natal Empresas': 'Forms Facebook | Team Building | Portugal',
  'Meta Ads - Formulario 15.06': 'Forms Facebook | Team Building | Portugal',
  'Meta Ads - Aniversarios': 'Leads | Aniversários | Portugal',
  'Meta Ads - Grupos 31.07': 'Forms Facebook | Grupos | Portugal',
  fb: '', ig: '', google: '',
}

/** As leads ganhas que vieram do Salesforce não têm preço: fica o da primeira reserva que a mesma pessoa fez a seguir. */
export function comValorDaReserva<L extends LeadM>(leads: L[], reservas: { _id?: unknown; cliente?: unknown; createdAt: Date | string; linhas?: Linha[]; descontoCentimos?: number }[]): L[] {
  const porData = [...reservas].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
  return leads.map(l => {
    if (!ganha(l) || l.linhas?.length || !l.cliente) return l
    const r = porData.find(x => String(x.cliente) === String(l.cliente) && diaLisboa(x.createdAt) >= diaLisboa(l.createdAt))
    return r ? { ...l, reserva: r._id, linhas: r.linhas, descontoCentimos: r.descontoCentimos } : l
  })
}

export function linhasDoOffice(leads: LeadM[], reservas: ReservaM[]): LinhaMarketing[] {
  const porChave = new Map<string, LinhaMarketing>()
  const juntar = (quando: Date | string, canal: Sitio, campanha: string, n: Partial<LinhaMarketing>) => {
    const dia = diaLisboa(quando)
    const chave = `${dia} ${canal} ${campanha}`
    const l = porChave.get(chave) ?? { dia, canal, campanha, gasto: 0, impressoes: 0, interacoes: 0, cliques: 0, leads: 0, reservas: 0, retorno: 0, liquido: 0, semValor: 0 }
    for (const k of ['leads', 'reservas', 'retorno', 'liquido', 'semValor'] as const) l[k] += n[k] ?? 0
    porChave.set(chave, l)
  }
  for (const l of leads) {
    if (!doSitio(l.origem)) continue
    const nome = (l.proveniencia?.campanha || (l.origem === 'website' && (l.proveniencia?.formulario || 'formulario')) || '').trim()
    const { bruto: valor, liquido } = totais(ganha(l) ? l : {})
    juntar(l.createdAt, l.origem, CAMPANHA_DO_FORMULARIO[nome] ?? nome, { leads: 1, reservas: ganha(l) ? 1 : 0, retorno: valor, liquido, semValor: ganha(l) && !valor ? 1 : 0 })
  }
  // A reserva que já conta num pedido não conta outra vez
  const contadas = new Set(leads.flatMap(l => (l.reserva ? [String(l.reserva)] : [])))
  for (const r of reservas) {
    const canal = r.proveniencia?.canal ?? r.origem
    if (!doSitio(canal) || r.estado === 'cancelled' || contadas.has(String(r._id))) continue
    const { bruto: valor, liquido } = totais(r)
    const online = `${r.referenciaExterna?.startsWith('booknow-') ? 'booknow' : 'online'}_${r.tipo}`
    juntar(r.createdAt, canal, canal === 'website' ? online : (r.proveniencia?.campanha ?? '').trim(), { reservas: 1, retorno: valor, liquido, semValor: valor ? 0 : 1 })
  }
  return Array.from(porChave.values()).sort((a, b) => (a.dia + a.canal + a.campanha < b.dia + b.canal + b.campanha ? -1 : 1))
}
