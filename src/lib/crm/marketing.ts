// Contas do Marketing. Puro: recebe uma linha por campanha e por dia, que é o que o Facebook, o Google, o TikTok, o LinkedIn e o ChatGPT dão.
import { agrupar, diaLisboa, diasEntre, dividir, dozeMeses, somarDias } from './estatisticas'
import { totais, type Linha } from './precos'

export const CANAIS = ['meta', 'google_ads', 'tiktok', 'linkedin', 'chatgpt'] as const
export type Canal = (typeof CANAIS)[number]

const NUMEROS = ['gasto', 'impressoes', 'interacoes', 'cliques', 'leads', 'reservas', 'retorno'] as const
type Numeros = Record<(typeof NUMEROS)[number], number>
/** gasto e retorno em cêntimos; retorno = valor das reservas que vieram do anúncio */
export type LinhaMarketing = Numeros & { dia: string; campanha: string; canal: Canal }

function somar(linhas: LinhaMarketing[]) {
  const s = Object.fromEntries(NUMEROS.map(n => [n, linhas.reduce((t, l) => t + l[n], 0)])) as Numeros
  return { ...s, porClique: dividir(s.gasto, s.cliques), porReserva: dividir(s.gasto, s.reservas), porEuro: dividir(s.retorno, s.gasto) }
}

/** Os números entre duas datas (nunca depois de hoje) e os do mesmo número de dias antes. */
export function dadosMarketing(linhas: LinhaMarketing[], { de, ate, canal, hoje }: { de: string; ate: string; canal: string; hoje: string }) {
  const fim = ate < hoje ? ate : hoje
  const dias = diasEntre(de, fim)
  const doCanal = linhas.filter(l => !canal || l.canal === canal)
  const entre = (a: string, b: string) => doCanal.filter(l => l.dia >= a && l.dia <= b)
  const agora = entre(de, fim)
  const meses = new Map(agrupar(doCanal, l => l.dia.slice(0, 7)))
  return {
    dias,
    resumo: somar(agora),
    antes: somar(entre(somarDias(de, -dias), somarDias(de, -1))),
    canais: agrupar(agora, l => l.canal).map(([c, g]) => ({ canal: c as Canal, ...somar(g) })).sort((a, b) => b.gasto - a.gasto),
    campanhas: agrupar(agora, l => `${l.canal} ${l.campanha}`)
      .map(([id, g]) => ({ id, nome: g[0].campanha, canal: g[0].canal, ativa: doCanal.some(l => l.dia >= somarDias(hoje, -1) && `${l.canal} ${l.campanha}` === id), ...somar(g) }))
      .sort((a, b) => b.retorno - a.retorno),
    meses: dozeMeses(fim).map(mes => ({ mes, ...somar(meses.get(mes) ?? []) })),
  }
}
export type DadosMarketing = ReturnType<typeof dadosMarketing>

// ---------- Do Office ----------
// O que já sabemos sem as contas dos anúncios: os pedidos (leads) que vieram de cada sítio e as reservas pagas no site
// que vieram de um anúncio ou do ChatGPT. O gasto, as vezes que viram e os cliques ficam a 0 até se ligarem as contas.

type LeadM = { createdAt: Date | string; origem?: string; fase?: string; proveniencia?: { campanha?: string }; linhas?: Linha[] }
type ReservaM = { createdAt: Date | string; estado?: string; proveniencia?: { canal?: string; campanha?: string }; linhas?: Linha[]; descontoCentimos?: number }
const doCanal = (c: unknown): c is Canal => CANAIS.includes(c as Canal)

export function linhasDoOffice(leads: LeadM[], reservas: ReservaM[]): LinhaMarketing[] {
  const porChave = new Map<string, LinhaMarketing>()
  const juntar = (quando: Date | string, canal: Canal, campanha: string, n: Partial<LinhaMarketing>) => {
    const dia = diaLisboa(quando)
    const chave = `${dia} ${canal} ${campanha}`
    const l = porChave.get(chave) ?? { dia, canal, campanha, gasto: 0, impressoes: 0, interacoes: 0, cliques: 0, leads: 0, reservas: 0, retorno: 0 }
    for (const k of ['leads', 'reservas', 'retorno'] as const) l[k] += n[k] ?? 0
    porChave.set(chave, l)
  }
  for (const l of leads) {
    if (!doCanal(l.origem)) continue
    // Uma lead ganha é uma reserva; o valor é o da proposta
    const ganha = l.fase === 'booked' || l.fase === 'invoiced'
    juntar(l.createdAt, l.origem, (l.proveniencia?.campanha ?? '').trim(), { leads: 1, reservas: ganha ? 1 : 0, retorno: ganha ? totais(l).bruto : 0 })
  }
  for (const r of reservas) {
    if (!doCanal(r.proveniencia?.canal) || r.estado === 'cancelled') continue
    juntar(r.createdAt, r.proveniencia!.canal as Canal, (r.proveniencia!.campanha ?? '').trim(), { reservas: 1, retorno: totais(r).bruto })
  }
  return Array.from(porChave.values()).sort((a, b) => (a.dia + a.canal + a.campanha < b.dia + b.canal + b.campanha ? -1 : 1))
}
