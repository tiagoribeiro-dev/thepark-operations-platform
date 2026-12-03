// Limite de tentativas de login falhadas, guardado no MongoDB (funciona com várias instâncias na Vercel).
import LoginTentativa from '@/models/LoginTentativa'
import { ligarBD } from '@/lib/ligarBD'

const JANELA_MS = 15 * 60 * 1000
const MAX_POR_NOME = 5 // por conta, em 15 minutos
const MAX_POR_IP = 20 // por endereço, em 15 minutos

export const ERRO_BLOQUEADO = 'DemasiadasTentativas'

const chaves = (nome: string, ip: string) => [`nome:${nome.trim().toLowerCase()}`, ...(ip ? [`ip:${ip}`] : [])]

export function ipDoPedido(headers: Record<string, unknown> | undefined): string {
  const xff = headers?.['x-forwarded-for']
  const valor = Array.isArray(xff) ? xff[0] : xff
  return typeof valor === 'string' ? valor.split(',')[0].trim().slice(0, 64) : ''
}

/** true se esta conta ou este IP já falharam demasiadas vezes. */
export async function estaBloqueado(nome: string, ip: string): Promise<boolean> {
  await ligarBD()
  const desde = new Date(Date.now() - JANELA_MS)
  const [cNome, cIp] = chaves(nome, ip)
  const [nNome, nIp] = await Promise.all([
    LoginTentativa.countDocuments({ chave: cNome, criadoEm: { $gte: desde } }),
    cIp ? LoginTentativa.countDocuments({ chave: cIp, criadoEm: { $gte: desde } }) : 0,
  ])
  return nNome >= MAX_POR_NOME || nIp >= MAX_POR_IP
}

export async function registarFalha(nome: string, ip: string) {
  await ligarBD()
  await LoginTentativa.insertMany(chaves(nome, ip).map(chave => ({ chave })))
}

/** Login certo: limpa as falhas desta conta (as do IP ficam até expirarem). */
export async function limparFalhas(nome: string) {
  await ligarBD()
  await LoginTentativa.deleteMany({ chave: chaves(nome, '')[0] })
}
