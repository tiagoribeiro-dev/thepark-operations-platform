// Verificação de permissões nas rotas da API (só servidor).
import { getServerSession, type Session } from 'next-auth'
import { NextResponse } from 'next/server'
import { authOptions } from '@/lib/auth'
import { DONO } from '@/lib/seguranca'
import { eGestor, podeVer, normalizarRole, type Quadrado } from '@/lib/permissoes'

type Resultado = { sessao: Session; erro?: undefined } | { sessao?: undefined; erro: NextResponse }

/** Exige sessão e acesso ao quadrado (ou a um deles, se for uma lista; admin tem sempre). Devolve { sessao } ou { erro }. */
export async function exigirQuadrado(quadrado: Quadrado | Quadrado[]): Promise<Resultado> {
  const sessao = await getServerSession(authOptions)
  if (!sessao) return { erro: NextResponse.json({ error: 'Não autenticado.', code: 'unauthenticated' }, { status: 401 }) }
  const lista = Array.isArray(quadrado) ? quadrado : [quadrado]
  if (!lista.some(q => podeVer(sessao.user.role, sessao.user.permissions, q))) {
    return { erro: NextResponse.json({ error: 'Sem permissão para esta área.', code: 'forbidden' }, { status: 403 }) }
  }
  return { sessao }
}

/** O CRM que não é dos funcionários (contas, empresas, dashboards...): só admins e managers. */
export const exigirGestorCrm = () => exigirGestor('crm')

/** Como exigirQuadrado, mas só para admins e managers. */
export async function exigirGestor(quadrado: Quadrado | Quadrado[]): Promise<Resultado> {
  const r = await exigirQuadrado(quadrado)
  if (r.erro || eGestor(r.sessao.user.role)) return r
  return { erro: NextResponse.json({ error: 'Sem permissão para esta área.', code: 'forbidden' }, { status: 403 }) }
}

/** Exige sessão (qualquer role). */
export async function exigirSessao(): Promise<Resultado> {
  const sessao = await getServerSession(authOptions)
  if (!sessao) return { erro: NextResponse.json({ error: 'Não autenticado.', code: 'unauthenticated' }, { status: 401 }) }
  return { sessao }
}

/** Só admins (a Gestão Financeira) */
export async function exigirAdmin(): Promise<Resultado> {
  const r = await exigirSessao()
  if (r.erro || eAdmin(r.sessao)) return r
  return { erro: NextResponse.json({ error: 'Sem permissão para esta área.', code: 'forbidden' }, { status: 403 }) }
}

/** Só a conta que trata do Office (a página Segurança): nem os outros admins. */
export async function exigirDono(): Promise<Resultado> {
  const r = await exigirSessao()
  if (r.erro || r.sessao.user.id === DONO) return r
  return { erro: NextResponse.json({ error: 'Sem permissão para esta área.', code: 'forbidden' }, { status: 403 }) }
}

export const eAdmin = (sessao: Session) => normalizarRole(sessao.user.role) === 'admin'
