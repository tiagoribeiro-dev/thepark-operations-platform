// Contas de preços, descontos e IVA. Tudo em cêntimos e com IVA incluído (serve no browser e no servidor).

export type Escalao = { de: number; precoCentimos: number }
type ComPreco = { precoCentimos: number; escaloes?: Escalao[] }

/** Preço de cada unidade: o do escalão mais alto que a quantidade atinge (ex. a partir de 20 pessoas). */
export function precoUnitario(p: ComPreco, quantidade: number) {
  const serve = (p.escaloes ?? []).filter(e => quantidade >= e.de).sort((a, b) => b.de - a.de)[0]
  return serve ? serve.precoCentimos : p.precoCentimos
}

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

/** Comissão do mês: a percentagem do escalão mais alto que a base (sem IVA) atinge conta para a base toda. */
export function comissao(base: number, escaloes: { de: number; percentagem: number }[]) {
  const percentagem = escaloes.filter(e => base >= e.de).sort((a, b) => b.de - a.de)[0]?.percentagem ?? 0
  return { percentagem, valor: Math.max(0, Math.round((base * percentagem) / 100)) }
}

type Linha = { quantidade: number; precoCentimos: number; taxaIva: number; descontoCentimos?: number }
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
