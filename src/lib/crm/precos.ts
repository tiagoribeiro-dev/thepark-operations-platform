// Contas de preços, descontos e IVA. Tudo em cêntimos e com IVA incluído (serve no browser e no servidor).

export type Escalao = { de: number; precoCentimos: number }
export type Desconto = { valor: number; emPercentagem: boolean; de?: string; ate?: string } // valor em % ou em cêntimos; datas AAAA-MM-DD, vazias = sempre
type ComPreco = { precoCentimos: number; escaloes?: Escalao[]; desconto?: Desconto | null }

/** Preço normal de cada unidade: o do escalão mais alto que a quantidade atinge (ex. a partir de 20 pessoas). */
export function precoSemDesconto(p: ComPreco, quantidade: number) {
  const serve = (p.escaloes ?? []).filter(e => quantidade >= e.de).sort((a, b) => b.de - a.de)[0]
  return serve ? serve.precoCentimos : p.precoCentimos
}

/** Preço a cobrar por cada unidade, já com o desconto que o produto tiver nesse dia (o da venda, não o do jogo). */
export function precoUnitario(p: ComPreco, quantidade: number, dia?: string) {
  const preco = precoSemDesconto(p, quantidade)
  if (!p.desconto || estadoDesconto(p.desconto, dia) !== 'ativo') return preco
  return Math.max(0, Math.round(p.desconto.emPercentagem ? (preco * (100 - p.desconto.valor)) / 100 : preco - p.desconto.valor))
}

export function estadoDesconto(d: Desconto, dia = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })) {
  return d.de && dia < d.de ? 'futuro' : d.ate && dia > d.ate ? 'acabou' : 'ativo'
}

export const descontoValido = (d: Desconto, precoCentimos: number) =>
  d.valor > 0 && d.valor <= (d.emPercentagem ? 100 : precoCentimos) && !(d.de && d.ate && d.ate < d.de)

/** Reparte um desconto (em % ou cêntimos) pelas linhas que entram; a última leva o acerto dos cêntimos. */
export function repartirDesconto(linhas: { valor: number; entra: boolean }[], desconto: number, emPercentagem: boolean): number[] {
  const soma = linhas.reduce((s, l) => s + (l.entra ? l.valor : 0), 0)
  if (!(desconto > 0) || soma <= 0) return linhas.map(() => 0)
  const total = emPercentagem ? Math.round((soma * Math.min(desconto, 100)) / 100) : Math.min(Math.round(desconto), soma)
  const ultima = linhas.map(l => l.entra && l.valor > 0).lastIndexOf(true)
  let dado = 0
  return linhas.map((l, i) => {
    if (!l.entra || l.valor <= 0) return 0
    const parte = i === ultima ? total - dado : Math.floor((total * l.valor) / soma)
    dado += parte
    return parte
  })
}

/** Linha do site: do que se pagou (total) e do valor antes do código (subtotal, 0 = não se sabe) tira o preço inicial de cada unidade e o desconto da linha. */
export function precoDaLinha(quantidade: number, total: number, subtotal: number) {
  const inicial = Math.round(subtotal / quantidade)
  const descontoCentimos = inicial * quantidade - total
  if (subtotal > total && descontoCentimos > 0) return { precoCentimos: inicial, descontoCentimos }
  return { precoCentimos: Math.max(0, Math.round(total / quantidade)), descontoCentimos: 0 }
}

/** Pagamento em vários métodos: cada parte em cêntimos; as vazias (null) são o resto, que fica na última delas. */
export function repartirPagamento(partes: (number | null)[], total: number): number[] {
  const resto = total - partes.reduce<number>((s, v) => s + (v ?? 0), 0)
  const ultima = partes.lastIndexOf(null)
  return partes.map((v, i) => v ?? (i === ultima ? Math.max(0, resto) : 0))
}

/** Comissão do mês: a percentagem do escalão mais alto que a base (sem IVA) atinge conta para a base toda. */
export type Linha = { quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number }
type Pagamento = { valorCentimos: number }

/** Totais: bruto (com IVA), líquido, IVA (também por taxa), pago e em falta.
 *  O desconto de cada linha fica nela; o desconto geral da reserva reparte-se por todas. */
export function totais(b: { linhas?: Linha[]; descontoCentimos?: number; pagamentos?: Pagamento[] }) {
  const linhas = (b.linhas ?? []).map(l => ({ taxa: l.taxaIva, cheio: l.quantidade * l.precoCentimos, valor: Math.max(0, l.quantidade * l.precoCentimos - (l.descontoCentimos ?? 0)) }))
  const subtotal = linhas.reduce((s, l) => s + l.cheio, 0)
  const soma = linhas.reduce((s, l) => s + l.valor, 0)
  const geral = Math.min(b.descontoCentimos ?? 0, soma)
  const fator = soma > 0 ? (soma - geral) / soma : 0
  const taxas = new Map<number, number>()
  for (const l of linhas) taxas.set(l.taxa, (taxas.get(l.taxa) ?? 0) + (l.valor * fator) / (1 + l.taxa / 100))
  const bruto = soma - geral
  const liquido = Math.round(Array.from(taxas.values()).reduce((s, v) => s + v, 0))
  const porTaxa = Array.from(taxas, ([taxa, base]) => ({ taxa, base: Math.round(base), iva: Math.round((base * taxa) / 100) })).filter(x => x.base > 0).sort((x, y) => y.taxa - x.taxa)
  const pago = (b.pagamentos ?? []).reduce((s, p) => s + p.valorCentimos, 0)
  return { subtotal, desconto: subtotal - bruto, descontoGeral: geral, bruto, liquido, iva: bruto - liquido, porTaxa, pago, emFalta: bruto - pago }
}
