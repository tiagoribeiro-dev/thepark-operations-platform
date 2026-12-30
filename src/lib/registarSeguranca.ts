// Guarda o que aparece na página Segurança (só servidor).
import Seguranca from '@/models/Seguranca'
import { ligarBD } from '@/lib/ligarBD'
import { ipDoPedido } from '@/lib/limiteLogin'
import { nomeAparelho, type TipoSeguranca } from '@/lib/seguranca'

type Dados = { nome?: string; ip?: string; sitio?: string; aparelho?: string; texto?: string }

/** De onde vem o pedido: o IP, a terra (quem a diz é a Vercel) e o aparelho. */
export function deOnde(headers: Record<string, unknown> | undefined) {
  const ler = (k: string) => (typeof headers?.[k] === 'string' ? (headers[k] as string) : '')
  let cidade = ler('x-vercel-ip-city')
  try { cidade = decodeURIComponent(cidade) } catch { /* fica como veio */ }
  return {
    ip: ipDoPedido(headers),
    sitio: [cidade, ler('x-vercel-ip-country')].filter(Boolean).join(', ').slice(0, 80),
    aparelho: nomeAparelho(ler('user-agent')),
  }
}

export async function registar(tipo: TipoSeguranca, dados: Dados) {
  const agora = new Date()
  const { nome = '', ip = '', sitio = '', aparelho = '', texto = '' } = dados
  const _id = [agora.toISOString().slice(0, 13), tipo, nome, ip, aparelho, texto].join('|')
  try {
    await ligarBD()
    await Seguranca.updateOne(
      { _id },
      { $inc: { vezes: 1 }, $set: { ultimo: agora }, $setOnInsert: { tipo, nome, ip, sitio, aparelho, texto, primeiro: agora } },
      { upsert: true },
    )
  } catch {
    // Nunca impede o que a pessoa estava a fazer. Sem console.error: voltava a chamar isto (ver instrumentation.ts)
  }
}
