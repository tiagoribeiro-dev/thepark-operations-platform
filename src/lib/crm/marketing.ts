// Contas do Marketing. Puro: recebe uma linha por campanha e por dia, que é o que o Facebook, o Google, o TikTok, o LinkedIn e o ChatGPT dão.
import { agrupar, diaLisboa, diasEntre, dividir, dozeMeses, somarDias } from './estatisticas'
import { totais, type Linha } from './precos'

export const CANAIS = ['meta', 'google_ads', 'tiktok', 'linkedin', 'chatgpt'] as const
export type Canal = (typeof CANAIS)[number]

// semValor = reservas ganhas de que o Office não sabe o preço: o retorno verdadeiro é maior
const NUMEROS = ['gasto', 'impressoes', 'interacoes', 'cliques', 'leads', 'reservas', 'retorno', 'semValor'] as const
type Numeros = Record<(typeof NUMEROS)[number], number>
/** gasto e retorno em cêntimos; retorno = valor das reservas que vieram do anúncio */
export type LinhaMarketing = Numeros & { dia: string; campanha: string; canal: Canal }
/** Uma campanha da conta de anúncios, mesmo que não tenha gasto nada nestas datas */
export type CampanhaMarketing = { canal: Canal; nome: string; ativa: boolean }

function somar(linhas: LinhaMarketing[]) {
  const s = Object.fromEntries(NUMEROS.map(n => [n, linhas.reduce((t, l) => t + l[n], 0)])) as Numeros
  return { ...s, porClique: dividir(s.gasto, s.cliques), porLead: s.gasto ? dividir(s.gasto, s.leads) : null, porReserva: dividir(s.gasto, s.reservas), porEuro: dividir(s.retorno, s.gasto) }
}

/** Os números entre duas datas (nunca depois de hoje) e os do mesmo número de dias antes. */
export function dadosMarketing(linhas: LinhaMarketing[], { de, ate, canal, hoje }: { de: string; ate: string; canal: string; hoje: string }, todas: CampanhaMarketing[] = []) {
  const fim = ate < hoje ? ate : hoje
  const dias = diasEntre(de, fim)
  const doCanal = linhas.filter(l => !canal || l.canal === canal)
  const entre = (a: string, b: string) => doCanal.filter(l => l.dia >= a && l.dia <= b)
  const agora = entre(de, fim)
  // Todas as campanhas que se conhecem, também as desativadas e as que não gastaram nada nestas datas
  const id = (c: { canal: string }, nome: string) => `${c.canal} ${nome}`
  const estados = new Map(todas.filter(c => !canal || c.canal === canal).map(c => [id(c, c.nome), c]))
  const comMovimento = new Map(agrupar(agora, l => id(l, l.campanha)))
  const nomes = new Map([...Array.from(estados.values()), ...doCanal.filter(l => l.campanha).map(l => ({ canal: l.canal, nome: l.campanha })), ...agora.map(l => ({ canal: l.canal, nome: l.campanha }))].map(c => [id(c, c.nome), c]))
  const meses = new Map(agrupar(doCanal, l => l.dia.slice(0, 7)))
  // Com pedidos sem nome de campanha, o custo e o retorno de cada campanha desse sítio sairiam errados: não se mostram
  const semNome = new Set(agora.filter(l => !l.campanha && l.leads).map(l => l.canal))
  return {
    dias,
    semNome: agora.some(l => l.gasto && semNome.has(l.canal)),
    resumo: somar(agora),
    antes: somar(entre(somarDias(de, -dias), somarDias(de, -1))),
    canais: agrupar(agora, l => l.canal).map(([c, g]) => ({ canal: c as Canal, ...somar(g) })).sort((a, b) => b.gasto - a.gasto),
    // ativa: undefined = a conta de anúncios não está ligada, não se sabe
    campanhas: Array.from(nomes, ([id, c]) => ({ id, nome: c.nome, canal: c.canal, ativa: estados.get(id)?.ativa, ...somar(comMovimento.get(id) ?? []), ...(semNome.has(c.canal) ? { porLead: null, porEuro: null } : {}) }))
      .sort((a, b) => b.retorno - a.retorno || b.gasto - a.gasto || Number(b.ativa ?? 0) - Number(a.ativa ?? 0)),
    meses: dozeMeses(fim).map(mes => ({ mes, ...somar(meses.get(mes) ?? []) })),
  }
}
export type DadosMarketing = ReturnType<typeof dadosMarketing>

// ---------- Do Office ----------
// Os pedidos (leads) que vieram de cada sítio e as reservas pagas no site que vieram de um anúncio ou do ChatGPT.
// O gasto, as vezes que viram e os cliques vêm das contas dos anúncios (GastoAnuncio) e juntam-se na API.

type LeadM = { createdAt: Date | string; origem?: string; fase?: string; cliente?: unknown; proveniencia?: { campanha?: string }; linhas?: Linha[]; descontoCentimos?: number }
type ReservaM = { createdAt: Date | string; estado?: string; proveniencia?: { canal?: string; campanha?: string }; linhas?: Linha[]; descontoCentimos?: number }
const doCanal = (c: unknown): c is Canal => CANAIS.includes(c as Canal)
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
export function comValorDaReserva<L extends LeadM>(leads: L[], reservas: { cliente?: unknown; createdAt: Date | string; linhas?: Linha[]; descontoCentimos?: number }[]): L[] {
  const porData = [...reservas].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
  return leads.map(l => {
    if (!ganha(l) || l.linhas?.length || !l.cliente) return l
    const r = porData.find(x => String(x.cliente) === String(l.cliente) && diaLisboa(x.createdAt) >= diaLisboa(l.createdAt))
    return r ? { ...l, linhas: r.linhas, descontoCentimos: r.descontoCentimos } : l
  })
}

export function linhasDoOffice(leads: LeadM[], reservas: ReservaM[]): LinhaMarketing[] {
  const porChave = new Map<string, LinhaMarketing>()
  const juntar = (quando: Date | string, canal: Canal, campanha: string, n: Partial<LinhaMarketing>) => {
    const dia = diaLisboa(quando)
    const chave = `${dia} ${canal} ${campanha}`
    const l = porChave.get(chave) ?? { dia, canal, campanha, gasto: 0, impressoes: 0, interacoes: 0, cliques: 0, leads: 0, reservas: 0, retorno: 0, semValor: 0 }
    for (const k of ['leads', 'reservas', 'retorno', 'semValor'] as const) l[k] += n[k] ?? 0
    porChave.set(chave, l)
  }
  for (const l of leads) {
    if (!doCanal(l.origem)) continue
    const nome = (l.proveniencia?.campanha ?? '').trim()
    const valor = ganha(l) ? totais(l).bruto : 0
    juntar(l.createdAt, l.origem, CAMPANHA_DO_FORMULARIO[nome] ?? nome, { leads: 1, reservas: ganha(l) ? 1 : 0, retorno: valor, semValor: ganha(l) && !valor ? 1 : 0 })
  }
  for (const r of reservas) {
    if (!doCanal(r.proveniencia?.canal) || r.estado === 'cancelled') continue
    juntar(r.createdAt, r.proveniencia!.canal as Canal, (r.proveniencia!.campanha ?? '').trim(), { reservas: 1, retorno: totais(r).bruto })
  }
  return Array.from(porChave.values()).sort((a, b) => (a.dia + a.canal + a.campanha < b.dia + b.canal + b.campanha ? -1 : 1))
}
