import type { Session } from 'next-auth'
import Historico from '@/models/crm/Historico'

type Utilizador = { id: string; nome: string }

export const quem = (sessao: Session | null | undefined): Utilizador =>
  sessao ? { id: String(sessao.user.id ?? ''), nome: sessao.user.name ?? '' } : { id: '', nome: 'Sistema' }

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Campos (com pontos para sub-objetos) que mudaram entre dois objetos simples. */
export function diferencas(antes: Record<string, any>, depois: Record<string, any>, prefixo = '') {
  const out: { campo: string; de: unknown; para: unknown }[] = []
  const chaves = new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])
  for (const k of Array.from(chaves)) {
    const a = antes?.[k]
    const d = depois?.[k]
    const ehObj = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)
    if (ehObj(a) || ehObj(d)) out.push(...diferencas(a ?? {}, d ?? {}, `${prefixo}${k}.`))
    else if (!igual(a, d)) out.push({ campo: prefixo + k, de: a ?? null, para: d ?? null })
  }
  return out
}

export async function registarHistorico(
  entidade: string,
  entidadeId: string,
  acao: 'criado' | 'alterado' | 'apagado',
  utilizador: Utilizador,
  alteracoes: { campo: string; de: unknown; para: unknown }[] = [],
) {
  if (acao === 'alterado' && alteracoes.length === 0) return
  try {
    await Historico.create({ entidade, entidadeId, acao, alteracoes, utilizador })
  } catch (e) {
    // O histórico nunca deve impedir a gravação principal
    console.error('Erro ao registar histórico:', e)
  }
}
