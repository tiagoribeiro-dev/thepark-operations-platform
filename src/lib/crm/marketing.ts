// Contas do Marketing. Puro: recebe uma linha por campanha e por dia, que é o que o Facebook, o Google, o TikTok e o LinkedIn dão.
import { agrupar, diasEntre, dividir, dozeMeses, somarDias } from './estatisticas'

export const CANAIS = ['meta', 'google_ads', 'tiktok', 'linkedin'] as const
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

// ---------- Exemplo ----------
// Números INVENTADOS, só para se ver a página. Apagar daqui para baixo quando se ligarem as contas verdadeiras.

// De quantos dias atrás até quantos dias atrás; cêntimos por dia e por clique; cliques por cada vez que se vê; interações, leads por clique; reservas por lead; cêntimos por reserva
const INVENTADAS: [nome: string, canal: Canal, desde: number, fim: number, porDia: number, porClique: number, taxa: number, interacoes: number, leads: number, reservas: number, valor: number][] = [
  ['Festas de aniversário', 'meta', 700, 0, 700, 31, 0.016, 2.6, 0.026, 0.3, 24000],
  ['Fim de semana em família', 'meta', 420, 0, 520, 28, 0.014, 2.1, 0.03, 0.3, 9200],
  ['Black Friday: cartões presente', 'meta', 24, 10, 1800, 36, 0.019, 1.8, 0.05, 0.6, 4500],
  ['Férias de verão', 'meta', 180, 95, 900, 30, 0.015, 2.3, 0.028, 0.32, 9800],
  ['Pesquisa: realidade virtual Porto', 'google_ads', 700, 0, 800, 54, 0.061, 1.1, 0.04, 0.36, 9500],
  ['Pesquisa: team building Porto', 'google_ads', 330, 0, 420, 86, 0.048, 1.1, 0.04, 0.3, 48000],
  ['Vídeos: dentro da experiência', 'tiktok', 150, 0, 320, 18, 0.009, 4.2, 0.01, 0.24, 6200],
  ['Team building para empresas', 'linkedin', 260, 0, 500, 310, 0.006, 1.6, 0.085, 0.25, 65000],
]

export function exemplo(hoje: string): LinhaMarketing[] {
  return INVENTADAS.flatMap(([campanha, canal, desde, fim, porDia, porClique, taxa, interacoes, leads, reservas, valor], c) => {
    let cliquesAteAqui = 0
    return Array.from({ length: desde - fim + 1 }, (_, i) => {
      const dia = somarDias(hoje, i - desde)
      const gasto = Math.round(porDia * (1 + 0.28 * Math.sin(i / 19 + c * 2) + 0.12 * Math.sin(i * 2.3 + c)))
      const cliques = Math.round(gasto / porClique)
      // Um dia sozinho dá menos de uma reserva: conta-se pelo total desde o princípio
      const novos = (porCada: number) => Math.floor((cliquesAteAqui + cliques) * porCada) - Math.floor(cliquesAteAqui * porCada)
      const n = { leads: novos(leads), reservas: novos(leads * reservas) }
      cliquesAteAqui += cliques
      return { dia, campanha, canal, gasto, cliques, impressoes: Math.round(cliques / taxa), interacoes: Math.round(cliques * interacoes), ...n, retorno: n.reservas * valor }
    })
  })
}
