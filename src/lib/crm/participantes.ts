import { precoSemDesconto, precoUnitario, type Desconto, type Escalao } from './precos'

type Linha = { produto?: unknown; nome: string; quantidade: number; precoCentimos: number; descontoCentimos?: number }
type Produto = { _id: unknown; precoCentimos: number; escaloes?: Escalao[]; desconto?: Desconto | null }

/** Mudou o nº de pessoas da reserva: os produtos por pessoa que eram para o grupo todo (ex. 10x Team Building para 10) acompanham.
 *  presa = a linha já está numa fatura e não se mexe. aParte = já está tudo pago: as pessoas a mais vão para uma linha nova, a que falta faturar.
 *  precoFixo = a linha já foi faturada a este preço: com menos pessoas não passa ao de outro escalão.
 *  Devolve as linhas, os produtos que mudaram e quantas pessoas já faturadas ficaram de fora (precisam de nota de crédito). */
export function mudarParticipantes<L extends Linha>(linhas: L[], de: number, para: number, porPessoa: Produto[], presa: (l: L) => boolean, aParte: boolean, precoFixo: (l: L) => boolean = () => false) {
  let novas = linhas.map(l => ({ ...l, _presa: presa(l), _fixo: precoFixo(l) }))
  const nomes: string[] = []
  let sobram = 0
  for (const p of porPessoa) {
    const dele = novas.filter(l => String(l.produto) === String(p._id))
    if (!dele.length || dele.reduce((s, l) => s + l.quantidade, 0) !== de) continue
    nomes.push(dele[0].nome)
    const mudar = (l: (typeof dele)[number], quantidade: number) => {
      // Com outro nº de pessoas o preço pode ser o de outro escalão; um preço que não é o do catálogo fica como está
      if (dele.length === 1 && quantidade > 0 && !l._fixo) {
        const preco = [precoUnitario, precoSemDesconto].find(f => f(p, l.quantidade) === l.precoCentimos)
        if (preco) l.precoCentimos = preco(p, quantidade)
      }
      l.descontoCentimos = Math.min(Math.round(((l.descontoCentimos ?? 0) / l.quantidade) * quantidade), l.precoCentimos * quantidade)
      l.quantidade = quantidade
    }
    const livres = dele.filter(l => !l._presa).reverse()
    let falta = para - de
    if (falta > 0 && livres.length && !aParte) mudar(livres[0], livres[0].quantidade + falta)
    else if (falta > 0) {
      const { _id, ...igual } = dele[dele.length - 1] as any
      novas.push({ ...igual, _presa: false, _fixo: false, quantidade: falta, descontoCentimos: Math.round(((igual.descontoCentimos ?? 0) / igual.quantidade) * falta) })
    }
    for (const l of livres) {
      const tira = Math.min(l.quantidade, Math.max(0, -falta))
      if (tira) mudar(l, l.quantidade - tira)
      falta += tira
    }
    sobram = Math.max(sobram, -falta)
    novas = novas.filter(l => l.quantidade > 0)
  }
  return { linhas: novas.map(({ _presa, _fixo, ...l }) => l as unknown as L), nomes, sobram }
}
