// Validação dos dados de um cliente do CRM (vindos do browser). Só aceita campos conhecidos.
import { TIPOS_CLIENTE } from '@/models/crm/Cliente'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const IDIOMAS = ['pt', 'en', 'es', 'fr', 'nl']

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export type DadosCliente = {
  tipo: 'B2C' | 'B2B'
  nome: string
  apelido: string
  email?: string
  telefone: string
  dataNascimento: string
  nif: string
  morada: string
  codigoPostal: string
  cidade: string
  funcao: string
  idioma: string
  aceitaMarketing: boolean
  notas: string
  empresa?: DadosEmpresa
}
export type DadosEmpresa = { nome: string; nif: string; email: string; morada: string; cidade: string; codigoPostal: string }

export const lerEmpresa = (e: any): DadosEmpresa => ({
  nome: txt(e?.nome, 200),
  nif: txt(e?.nif, 30),
  email: txt(e?.email, 200).toLowerCase(),
  morada: txt(e?.morada, 300),
  cidade: txt(e?.cidade, 80),
  codigoPostal: txt(e?.codigoPostal, 20),
})

/** Devolve { dados } ou { erro } (código curto para o browser traduzir). */
export function validarCliente(b: any): { dados: DadosCliente; erro?: undefined } | { erro: string; dados?: undefined } {
  if (!b || typeof b !== 'object') return { erro: 'invalido' }
  const email = txt(b.email, 200).toLowerCase()
  const dados: DadosCliente = {
    tipo: TIPOS_CLIENTE.includes(b.tipo) ? b.tipo : 'B2C',
    nome: txt(b.nome, 80),
    apelido: txt(b.apelido, 80),
    telefone: txt(b.telefone, 30),
    dataNascimento: DATA.test(b.dataNascimento) ? b.dataNascimento : '',
    nif: txt(b.nif, 30),
    morada: txt(b.morada, 300),
    codigoPostal: txt(b.codigoPostal, 20),
    cidade: txt(b.cidade, 80),
    funcao: txt(b.funcao, 100),
    idioma: IDIOMAS.includes(b.idioma) ? b.idioma : 'pt',
    aceitaMarketing: b.aceitaMarketing === true,
    notas: txt(b.notas, 5000),
  }
  if (email) {
    if (!EMAIL.test(email)) return { erro: 'email' }
    dados.email = email
  }
  if (!dados.nome || (!dados.email && !dados.telefone)) return { erro: 'obrigatorio' }
  const empresa = lerEmpresa(b.empresa)
  if (empresa.nome) dados.empresa = empresa
  return { dados }
}

/** Texto do utilizador para usar dentro de uma RegExp sem perigo. */
export const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
