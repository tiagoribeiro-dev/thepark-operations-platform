// Guarda o que aparece na página Segurança (só servidor).
import Seguranca from '@/models/Seguranca'
import { Impressora } from '@/models/crm/Impressao'
import { ligarBD } from '@/lib/ligarBD'
import { ipDoPedido } from '@/lib/limiteLogin'
import { nomeAparelho, versaoAparelho, type TipoSeguranca } from '@/lib/seguranca'

type Dados = Partial<ReturnType<typeof deOnde>> & { nome?: string; texto?: string }

/** De onde vem o pedido: o IP, a terra e a operadora (quem as diz é a Vercel) e o aparelho. As coordenadas e o código postal, que
 *  também vêm, não se guardam: são os da operadora, não os da pessoa. */
export function deOnde(headers: Record<string, unknown> | undefined) {
  const ler = (k: string) => (typeof headers?.[k] === 'string' ? (headers[k] as string) : '')
  let cidade = ler('x-vercel-ip-city')
  try { cidade = decodeURIComponent(cidade) } catch { /* fica como veio */ }
  return {
    ip: ipDoPedido(headers),
    sitio: [cidade, ler('x-vercel-ip-country')].filter(Boolean).join(', ').slice(0, 80),
    aparelho: nomeAparelho(ler('user-agent')),
    detalhe: versaoAparelho(ler('user-agent'), ler('sec-ch-ua-platform-version'), ler('sec-ch-ua-model')),
    lingua: ler('accept-language').match(/^[a-z]{2,3}(-[a-z]{2})?/i)?.[0] ?? '',
    asn: Number(ler('x-vercel-ip-as-number')) || undefined,
  }
}

/** Este IP é o da loja? É o do computador das impressoras, que está sempre lá. undefined = não se sabe. */
export async function daLoja(ip: string): Promise<boolean | undefined> {
  const loja = ip && ((await Impressora.findOne({ programa: true }).select('ipLoja').lean()) as { ipLoja?: string } | null)?.ipLoja
  return loja ? loja === ip : undefined
}

export async function registar(tipo: TipoSeguranca, dados: Dados) {
  const agora = new Date()
  const { nome = '', ip = '', sitio = '', aparelho = '', texto = '', detalhe, lingua, asn } = dados
  const _id = [agora.toISOString().slice(0, 13), tipo, nome, ip, aparelho, texto].join('|')
  try {
    await ligarBD()
    await Seguranca.updateOne(
      { _id },
      { $inc: { vezes: 1 }, $set: { ultimo: agora }, $setOnInsert: { tipo, nome, ip, sitio, aparelho, texto, detalhe, lingua, asn, loja: await daLoja(ip), primeiro: agora } },
      { upsert: true },
    )
  } catch {
    // Nunca impede o que a pessoa estava a fazer. Sem console.error: voltava a chamar isto (ver instrumentation.ts)
  }
}
