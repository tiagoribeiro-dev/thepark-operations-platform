import { FASES, FASES_FECHADAS, ORIGENS_ENQUIRY, TIPOS_EVENTO } from '@/models/crm/Enquiry'
import { nomesResponsaveis } from './responsaveis'
import { tipoLead } from './tipoLead'

const naLista = (lista: readonly string[], v: string) => { const i = lista.indexOf(v); return i < 0 ? undefined : i }
const data = (v: unknown) => (v ? +new Date(v as string) : undefined)

/** O que se compara em cada coluna da lista. Fase, evento e origem seguem a ordem do menu dos filtros, e não o alfabeto. */
const VALORES: Record<string, (l: any) => string | number | undefined> = {
  nome: l => l.nome, apelido: l => l.apelido, numero: l => l.numero, empresa: l => l.empresa, contacto: l => l.telefone || l.email,
  tipoCliente: tipoLead,
  tipoEvento: l => naLista(TIPOS_EVENTO, l.tipoEvento), fase: l => naLista(FASES, l.fase), origem: l => naLista(ORIGENS_ENQUIRY, l.origem),
  parada: l => (FASES_FECHADAS.includes(l.fase) ? undefined : -data(l.ultimoMovimento ?? l.createdAt)!), // menos dias sem mexer primeiro; as fechadas não mostram dias
  responsavel: l => (l.enviada?.todos ? 'Todos os funcionários' : nomesResponsaveis(l)),
  dataPretendida: l => l.dataPretendida, pessoas: l => l.pessoas || undefined, createdAt: l => data(l.createdAt), criadoPor: l => l.criadoPor?.nome,
}
/** Campos que é preciso ler da base de dados para ordenar por qualquer coluna */
export const CAMPOS_ORDEM = 'nome apelido numero empresa telefone email tipoCliente tipoEvento fase origem ultimoMovimento enviada.todos responsavel outrosResponsaveis dataPretendida pessoas createdAt criadoPor'

const collator = new Intl.Collator('pt', { numeric: true, sensitivity: 'base' })

/** ordem = "nome" (A a Z) ou "-nome" (Z a A). Quem não tem nada nessa coluna fica sempre no fim. null = coluna desconhecida. */
export function ordenarLeads<T>(leads: T[], ordem: string): T[] | null {
  const desc = ordem.startsWith('-')
  const coluna = desc ? ordem.slice(1) : ordem
  if (!Object.keys(VALORES).includes(coluna)) return null
  const vazio = (v: unknown) => v === undefined || v === null || v === ''
  return leads.map(l => ({ l, v: VALORES[coluna](l) })).sort((a, b) => {
    if (vazio(a.v) || vazio(b.v)) return Number(vazio(a.v)) - Number(vazio(b.v))
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : collator.compare(String(a.v), String(b.v))
    return desc ? -c : c
  }).map(x => x.l)
}
