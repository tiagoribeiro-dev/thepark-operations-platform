// As contas da caixa do balcão e o papel do "ponto de caixa". Partilhado entre o browser e o servidor.

export const MINIMO_CAIXA = 5000 // tem de haver sempre pelo menos 50 € na gaveta
export type PagamentoCaixa = { metodo: string; valorCentimos: number; data: string | Date }
export type CaixaDia = {
  _id: string; abertaEm: string | Date; abertaPor?: { nome?: string }; desde: string | Date; trocoCentimos: number
  movimentos: { centimos: number; motivo: string; data: string | Date; utilizador?: { nome?: string } }[]
  fechadaEm?: string | Date; fechadaPor?: { nome?: string }; pagamentos?: PagamentoCaixa[]
  contadoCentimos?: number; ficaCentimos?: number; terminalCentimos?: number; motivo?: string; corrigida?: { por?: { nome?: string }; em?: string | Date }
}

/** Quanto se recebeu por cada método e quanto dinheiro deve estar na gaveta. */
export function contasDaCaixa(c: Pick<CaixaDia, 'abertaEm' | 'desde' | 'trocoCentimos' | 'movimentos' | 'fechadaEm'>, pagamentos: PagamentoCaixa[]) {
  const metodos: Record<string, { n: number; centimos: number }> = {}
  let antesDeAbrir = 0
  for (const p of pagamentos) {
    const quando = +new Date(p.data)
    if (quando < +new Date(c.desde) || (c.fechadaEm && quando > +new Date(c.fechadaEm))) continue
    // Dinheiro recebido antes de abrir já estava na gaveta quando se contou o troco
    if (p.metodo === 'cash' && quando < +new Date(c.abertaEm)) { antesDeAbrir += p.valorCentimos; continue }
    const m = (metodos[p.metodo] ??= { n: 0, centimos: 0 })
    m.n++
    m.centimos += p.valorCentimos
  }
  const mexido = c.movimentos.reduce((s, m) => s + m.centimos, 0)
  return {
    metodos, antesDeAbrir, mexido,
    // Um voucher não é dinheiro que entra: já foi pago por quem o comprou
    recebido: Object.entries(metodos).reduce((s, [m, x]) => s + (m === 'voucher' ? 0 : x.centimos), 0),
    esperado: c.trocoCentimos + (metodos.cash?.centimos ?? 0) + mexido,
  }
}

const NOMES: [string, string][] = [['cash', 'Dinheiro'], ['card', 'Cartao'], ['mbway', 'MB WAY'], ['transfer', 'Transferencia'], ['stripe', 'Online, no site'], ['other', 'Outro']]
const LARGURA = 48
const valor = (c: number) => (c / 100).toFixed(2).replace('.', ',')
const semAcentos = (s: string) => s.normalize('NFD').replace(/[^ -~]/g, '')
const quando = (d: string | Date) => new Date(d).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')
/** Nome à esquerda e valor à direita, numa linha de 48 letras; um nome comprido é cortado para o valor caber. */
const linha = (nome: string, v: string) => {
  const n = semAcentos(nome).slice(0, LARGURA - v.length - 1)
  return n + v.padStart(LARGURA - n.length)
}
const partir = (s: string) => semAcentos(s).match(/.{1,48}(\s|$)|.{48}/g)?.map(x => x.trimEnd()) ?? []

/** O texto do ponto de caixa, para o rolo de 80 mm: linhas de 48 letras, sem acentos (como os talões do Cloudware). */
export function pontoDeCaixa(c: CaixaDia, pagamentos: PagamentoCaixa[], agora = new Date()): string[] {
  const x = contasDaCaixa(c, pagamentos), traco = '-'.repeat(LARGURA)
  const fechada = c.fechadaEm && c.contadoCentimos !== undefined
  const diferenca = (c.contadoCentimos ?? 0) - x.esperado
  return [
    linha(`Aberta por ${c.abertaPor?.nome ?? ''}`, quando(c.abertaEm)),
    fechada ? linha(`Fechada por ${c.fechadaPor?.nome ?? ''}`, quando(c.fechadaEm!)) : 'Caixa ainda aberta',
    linha('Impresso', quando(agora)),
    traco,
    'RECEBIDO (EUR)',
    ...NOMES.filter(([m]) => x.metodos[m] || !['stripe', 'other'].includes(m)).map(([m, nome]) => linha(`${nome} (${x.metodos[m]?.n ?? 0})`, valor(x.metodos[m]?.centimos ?? 0))),
    linha('TOTAL RECEBIDO', valor(x.recebido)),
    ...(x.metodos.voucher ? [linha(`Vouchers usados, fora do total (${x.metodos.voucher.n})`, valor(x.metodos.voucher.centimos))] : []),
    ...(x.antesDeAbrir ? [linha('Dinheiro antes de abrir, ja no troco', valor(x.antesDeAbrir))] : []),
    traco,
    'DINHEIRO NA GAVETA (EUR)',
    linha('Troco ao abrir', valor(c.trocoCentimos)),
    linha('Recebido em dinheiro', valor(x.metodos.cash?.centimos ?? 0)),
    ...c.movimentos.map(m => linha(`${m.centimos < 0 ? 'Saiu' : 'Entrou'}: ${m.motivo}`, valor(m.centimos))),
    linha('DEVE ESTAR NA GAVETA', valor(x.esperado)),
    ...(fechada
      ? [
          linha('Contado', valor(c.contadoCentimos!)),
          linha(diferenca < 0 ? 'FALTAM' : diferenca > 0 ? 'SOBRAM' : 'Certo', valor(Math.abs(diferenca))),
          linha('Retirado', valor(c.contadoCentimos! - (c.ficaCentimos ?? 0))),
          linha('Fica na caixa', valor(c.ficaCentimos ?? 0)),
        ]
      : []),
    ...(fechada && c.terminalCentimos !== undefined ? [traco, linha('Cartao no terminal', valor(c.terminalCentimos)), linha('Diferenca para o Office', valor(c.terminalCentimos - (x.metodos.card?.centimos ?? 0)))] : []),
    ...(c.motivo ? [traco, ...partir(`Motivo: ${c.motivo}`)] : []),
    traco,
    'Documento interno. Nao serve de fatura.',
  ]
}
