// Limite de tentativas de login falhadas, guardado no MongoDB (funciona com várias instâncias na Vercel).
// Um PIN só tem 4 números e o site está na internet, por isso há um limite por dia além do de 15 minutos.
import LoginTentativa from '@/models/LoginTentativa'
import { ligarBD } from '@/lib/ligarBD'

const QUARTO_DE_HORA = 15 * 60 * 1000
const DIA = 24 * 60 * 60 * 1000

export const ERRO_BLOQUEADO = 'DemasiadasTentativas'
export const ERRO_PIN_FRACO = 'PinFraco'

/**
 * password = primeira vez, ainda sem PIN; conhecido = PIN num aparelho onde a pessoa já entrou; novo = PIN noutro aparelho;
 * codigo = PIN de um gestor para deixar usar um código de desconto no balcão.
 * Contam em separado: um estranho a adivinhar de longe não deixa a loja sem conseguir entrar.
 */
export type ModoLogin = 'password' | 'conhecido' | 'novo' | 'codigo'

function limites(id: string, ip: string, modo: ModoLogin) {
  const pessoa = `${modo}:${id}`
  return [
    { chave: pessoa, janela: QUARTO_DE_HORA, max: 5 },
    { chave: pessoa, janela: DIA, max: 20 },
    ...(modo === 'novo' ? [{ chave: 'novos', janela: DIA, max: 60 }] : []), // todas as pessoas juntas
    ...(ip ? [{ chave: `ip:${ip}`, janela: QUARTO_DE_HORA, max: 20 }] : []),
  ]
}

export function ipDoPedido(headers: Record<string, unknown> | undefined): string {
  const xff = headers?.['x-forwarded-for']
  const valor = Array.isArray(xff) ? xff[0] : xff
  return typeof valor === 'string' ? valor.split(',')[0].trim().slice(0, 64) : ''
}

/**
 * Conta esta tentativa ANTES de ver o PIN (assim, muitas ao mesmo tempo não passam o limite).
 * Devolve null se já foram demasiadas; senão, a função a chamar quando o login dá certo, que apaga as falhas.
 */
export async function contarTentativa(id: string, ip: string, modo: ModoLogin): Promise<null | (() => Promise<unknown>)> {
  await ligarBD()
  const lista = limites(id, ip, modo)
  const chaves = Array.from(new Set(lista.map(l => l.chave)))
  const minhas = (await LoginTentativa.insertMany(chaves.map(chave => ({ chave })))).map(x => x._id)
  const contas = await Promise.all(
    lista.map(l => LoginTentativa.countDocuments({ chave: l.chave, criadoEm: { $gte: new Date(Date.now() - l.janela) } })),
  )
  if (lista.some((l, i) => contas[i] > l.max)) {
    await LoginTentativa.deleteMany({ _id: { $in: minhas } }) // insistir não aumenta a espera
    return null
  }
  return () => LoginTentativa.deleteMany({ $or: [{ _id: { $in: minhas } }, { chave: `${modo}:${id}` }] })
}
