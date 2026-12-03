import { CATEGORIAS_PRODUTO, TAXAS_IVA } from '@/models/crm/Produto'

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function validarProduto(b: any) {
  const preco = Math.round(Number(b?.precoCentimos))
  const duracao = Math.round(Number(b?.duracaoMinutos))
  const p = {
    nome: txt(b?.nome, 150),
    categoria: (CATEGORIAS_PRODUTO as readonly string[]).includes(b?.categoria) ? b.categoria : 'other',
    precoCentimos: Number.isFinite(preco) && preco >= 0 ? Math.min(preco, 10_000_000) : -1,
    taxaIva: (TAXAS_IVA as readonly number[]).includes(Number(b?.taxaIva)) ? Number(b.taxaIva) : 23,
    duracaoMinutos: Number.isFinite(duracao) && duracao > 0 ? Math.min(duracao, 1440) : 0,
    porPessoa: b?.porPessoa === true,
    ativo: b?.ativo !== false,
    codigo: txt(b?.codigo, 50),
  }
  return p.nome && p.precoCentimos >= 0 ? p : null
}
