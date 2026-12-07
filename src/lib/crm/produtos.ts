import { CATEGORIAS_PRODUTO, TAXAS_IVA } from '@/models/crm/Produto'
import { descontoValido, type Desconto } from './precos'

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const dia = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')
const lerDesconto = (d: any): Desconto => ({
  valor: d.emPercentagem === true ? Math.round(Number(d.valor) * 100) / 100 : Math.round(Number(d.valor)),
  emPercentagem: d.emPercentagem === true,
  de: dia(d.de),
  ate: dia(d.ate),
})

export function validarProduto(b: any) {
  const preco = Math.round(Number(b?.precoCentimos))
  const duracao = Math.round(Number(b?.duracaoMinutos))
  const minimo = b?.stockMinimo === undefined || b.stockMinimo === '' ? 10 : Math.round(Number(b.stockMinimo))
  const p = {
    nome: txt(b?.nome, 150),
    categoria: (CATEGORIAS_PRODUTO as readonly string[]).includes(b?.categoria) ? b.categoria : 'other',
    precoCentimos: Number.isFinite(preco) && preco >= 0 ? Math.min(preco, 10_000_000) : -1,
    taxaIva: (TAXAS_IVA as readonly number[]).includes(Number(b?.taxaIva)) ? Number(b.taxaIva) : 23,
    duracaoMinutos: Number.isFinite(duracao) && duracao > 0 ? Math.min(duracao, 1440) : 0,
    porPessoa: b?.porPessoa === true,
    escaloes: (Array.isArray(b?.escaloes) ? b.escaloes : [])
      .map((e: any) => ({ de: Math.round(Number(e?.de)), precoCentimos: Math.round(Number(e?.precoCentimos)) }))
      .filter((e: any) => e.de >= 2 && e.de <= 10000 && e.precoCentimos >= 0)
      .sort((x: any, y: any) => x.de - y.de)
      .slice(0, 10),
    desconto: b?.desconto ? lerDesconto(b.desconto) : null,
    stockMinimo: minimo >= 0 ? Math.min(minimo, 100_000) : 10,
    ativo: b?.ativo !== false,
    codigo: txt(b?.codigo, 50),
  }
  return p.nome && p.precoCentimos >= 0 && (!p.desconto || descontoValido(p.desconto, p.precoCentimos)) ? p : null
}
