// Cartões presente: os códigos, saldos e prazos estão no site (plugin "The Park CRM"). Aqui só as contas, que servem no browser e no servidor.
import { eGestor } from '@/lib/permissoes'

export type Movimento = { quando: number; acao: string; valorCentimos: number; nota: string }
export type Cartao = {
  codigo: string; ativo: boolean; validade: string // AAAA-MM-DD; '' = sem prazo
  encomenda: { id: number; numero: string; cliente: string; email: string } | null // null = criado aqui
  venda?: { id: string; numero: string }
  movimentos: Movimento[]; saldoCentimos: number; valorCentimos: number
}

/** "abcd efgh jklm npqr" -> "ABCD-EFGH-JKLM-NPQR" (os códigos do site); os outros ficam como estão. */
export function arrumarCodigo(v: unknown) {
  const s = typeof v === 'string' ? v.trim().toUpperCase().slice(0, 60) : ''
  const so = s.replace(/[^A-Z0-9]/g, '')
  return so.length === 16 ? so.match(/.{4}/g)!.join('-') : s
}

/** O que o site devolve, com as contas feitas. */
export function lerCartao(c: any): Cartao {
  const movimentos: Movimento[] = c.movimentos.map((m: any) => ({ quando: m.quando, acao: m.acao, valorCentimos: Math.round(m.valor * 100), nota: m.nota }))
  return {
    codigo: c.codigo, ativo: c.ativo, validade: c.validade, encomenda: c.encomenda, movimentos,
    saldoCentimos: movimentos.reduce((s, m) => s + m.valorCentimos, 0),
    valorCentimos: movimentos.find(m => m.valorCentimos > 0)?.valorCentimos ?? 0, // com que saldo começou
  }
}

/** O último dia de um cartão novo: hoje (AAAA-MM-DD) mais os meses do prazo; '' = sem prazo */
export function prazoEm(hoje: string, meses: number) {
  if (!meses) return ''
  const d = new Date(`${hoje}T12:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + meses)
  return d.toISOString().slice(0, 10)
}

export type CartaoVendido = { linha: unknown; nome: string; valorCentimos: number; codigo: string; validade: string; utilizador?: { id: string; nome: string } }
type ComCartoes = { linhas: { _id: unknown; produto?: unknown; nome: string; quantidade: number; precoCentimos: number; utilizador?: { id?: string } }[]; cartoes?: { linha: unknown }[] }

/** Os cartões vendidos no Office que ainda não têm código. As linhas do site e as do BookNow não têm utilizador.id: esses códigos já foram dados. */
export function cartoesPorCriar(b: ComCartoes, produtosCartao: Set<string>) {
  return b.linhas.filter(l => l.utilizador?.id && l.precoCentimos > 0 && produtosCartao.has(String(l.produto))).flatMap(l => {
    const ja = (b.cartoes ?? []).filter(c => String(c.linha) === String(l._id)).length
    return Array.from({ length: Math.max(0, l.quantidade - ja) }, () => ({ linha: l._id, nome: l.nome, valorCentimos: l.precoCentimos }))
  })
}

/** Um código é dinheiro: só o veem quem o criou e os gestores. Aos outros vai vazio. */
export const cartoesVisiveis = (lista: CartaoVendido[], eu: { id?: string; role?: string }) =>
  lista.map(c => ({ nome: c.nome, valorCentimos: c.valorCentimos, validade: c.validade, codigo: eGestor(eu.role) || (!!eu.id && c.utilizador?.id === eu.id) ? c.codigo : '' }))

export const ESTADOS_CARTAO = ['ativo', 'usado', 'acabou', 'bloqueado'] as const
/** hoje = AAAA-MM-DD. No último dia do prazo ainda serve. */
export function estadoCartao(c: Pick<Cartao, 'ativo' | 'saldoCentimos' | 'validade'>, hoje: string): (typeof ESTADOS_CARTAO)[number] {
  if (!c.ativo) return 'bloqueado'
  if (c.saldoCentimos <= 0) return 'usado'
  return c.validade && c.validade < hoje ? 'acabou' : 'ativo'
}
