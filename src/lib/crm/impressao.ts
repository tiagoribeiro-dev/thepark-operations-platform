// Impressão dos talões (só servidor). A fatura pode ser feita em qualquer aparelho: fica na fila e vem buscá-la o
// computador que imprime, que é só um: com o programa public/impressoras.ps1, que fala com as impressoras pelo IP, ou
// com uma página do Office aberta no browser (app/components/Impressora.tsx).
import { isIPv4 } from 'net'
import Impressao, { Impressora } from '@/models/crm/Impressao'

const NA_FILA_MS = 10 * 60_000 // os que ficaram para trás (ex. o computador estava desligado) já não saem sozinhos
const LIGADA_MS = 2 * 60_000
const recente = (d: Date | undefined, ms: number) => !!d && Date.now() - +d < ms

const horaLisboa = () => Number(new Date().toLocaleTimeString('sv-SE', { timeZone: 'Europe/Lisbon', hour: '2-digit' }))

/** De quantos em quantos segundos o programa vem perguntar por talões: depressa enquanto alguém está a vender, devagar no
 *  resto do dia e quase nada de madrugada (cada pergunta conta para o limite da Vercel). Nunca mais do que LIGADA_MS. */
export const espera = (emUso?: Date, hora = horaLisboa()) => (recente(emUso, 5 * 60_000) ? 3 : hora >= 1 && hora < 8 ? 60 : 10)

/** IP de uma rede interna: o programa nunca manda talões para a internet. */
export const ipDaRede = (ip: unknown): ip is string => typeof ip === 'string' && isIPv4(ip) && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ip)

export async function estadoImpressoras() {
  const p: any = await Impressora.findOne().lean()
  return {
    programa: !!p?.programa,
    ligada: recente(p?.visto, LIGADA_MS),
    lista: (p?.programa ? p.lista ?? [] : []) as { ip: string; nome: string }[],
    aProcurar: recente(p?.procurar, 60_000),
    encontradas: (p?.encontradas ?? null) as string[] | null, // null: ainda não se procurou
    falhou: recente(p?.falhou?.data, 60_000) ? (p.falhou.ip as string) : '',
  }
}

/** O formato em que o computador que imprime quer o talão. */
export const formatoTalao = async () => ((await Impressora.exists({ programa: true })) ? 'escpos' : 'html')

/** Põe o talão na fila da impressora escolhida (ou da primeira). Devolve se ela está ligada. Nunca falha: a fatura já foi emitida. */
export async function porNaFila({ doc, modo, ...resto }: { doc: number; numero: string; modo: string; formato?: string; talao?: string }, escolhida?: unknown): Promise<boolean> {
  try {
    const e = await estadoImpressoras()
    const ip = (e.lista.find(x => x.ip === escolhida) ?? e.lista[0])?.ip
    // Carregar várias vezes em Imprimir com ela desligada não faz sair várias cópias
    await Impressao.updateOne({ doc, modo, impressa: false }, { $set: { ...resto, ...(ip ? { ip } : {}), criadaEm: new Date() }, $unset: { depois: 1 } }, { upsert: true })
    return e.ligada && (!e.programa || (!!ip && e.falhou !== ip))
  } catch (e) {
    console.error('Erro ao pôr o talão na fila:', e)
    return false
  }
}

const ESC = '\x1b'
/** Talão de teste, na língua das impressoras (ESC/POS): grande e ao centro, avança o papel e corta. */
export const talaoTeste = (nome: string, ip: string) =>
  Buffer.from(`${ESC}@${ESC}a1${ESC}!0THE PARK\n${ESC}!\0\n${nome.normalize('NFD').replace(/[^ -~]/g, '')}\n${ip}\n\nSe consegue ler isto, esta tudo bem.\n${ESC}J\xfe${ESC}m`, 'latin1').toString('base64')

/** Um papel só de texto (sem acentos, linhas de 48 letras), com o título grande ao centro. */
export const talaoTexto = (titulo: string, linhas: string[]) =>
  Buffer.from(`${ESC}@${ESC}a1${ESC}!0${titulo}\n${ESC}!\0The Park Porto\n\n${ESC}a0${linhas.join('\n')}\n${ESC}J\xfe${ESC}m`, 'latin1').toString('base64')

/** Põe na fila um papel que não é do Cloudware (ex. o ponto de caixa). Só com o programa: o browser só imprime faturas. */
export async function imprimirTexto(titulo: string, linhas: string[], escolhida?: unknown): Promise<boolean> {
  const e = await estadoImpressoras()
  const ip = (e.lista.find(x => x.ip === escolhida) ?? e.lista[0])?.ip
  if (!e.ligada || !ip) return false
  await Impressao.create({ numero: titulo, formato: 'escpos', talao: talaoTexto(titulo, linhas), ip })
  return e.falhou !== ip
}

/** O rolo de 80 mm leva 48 letras por linha e o Cloudware escreve 40 ou 48 (vê-se pelos traços): com 40, o que não é
 *  centrado ficava encostado à esquerda. Só acrescenta a margem da impressora a seguir a cada "alinhar à esquerda"; o texto
 *  do talão fica igual. Com 48 não há margem, senão as linhas partiam. */
export function centrarTalao(base64: string) {
  const b = Buffer.from(base64, 'base64')
  const letras = Math.max(0, ...(b.toString('latin1').match(/-{20,}/g) ?? []).map(x => x.length))
  const margem = letras ? (48 - letras) * 6 : 0 // metade do que sobra; cada letra tem 12 pontos
  if (margem <= 0) return base64
  const partes: Buffer[] = []
  let de = 0
  for (let i = 0; i < b.length - 2; ) {
    if (b[i] === 0x1d && b[i + 1] === 0x76 && b[i + 2] === 0x30 && i + 8 <= b.length) i += 8 + (b[i + 4] + b[i + 5] * 256) * (b[i + 6] + b[i + 7] * 256) // imagem: não se lê por dentro
    else if (b[i] === 0x1b && b[i + 1] === 0x61) {
      partes.push(b.subarray(de, i + 3), Buffer.from([0x1d, 0x4c, (b[i + 2] & 3) === 0 ? margem : 0, 0]))
      i += 3
      de = i
    } else i++
  }
  return Buffer.concat([...partes, b.subarray(de)]).toString('base64')
}

/** Tira o próximo da fila (cada um só sai uma vez). */
export const proximoTalao = (programa: boolean) =>
  Impressao.findOneAndUpdate(
    { impressa: false, criadaEm: { $gte: new Date(Date.now() - NA_FILA_MS) }, depois: { $not: { $gt: new Date() } }, [programa ? 'ip' : 'doc']: { $ne: null } },
    { $set: { impressa: true } },
    { sort: { criadaEm: 1 } },
  ).lean<any>()

/** Não saiu: tenta-se outra vez daqui a bocado (sem prender os das outras impressoras). */
export const devolverAFila = (id: unknown) => Impressao.findByIdAndUpdate(id, { $set: { impressa: false, depois: new Date(Date.now() + 15_000) } }).lean<any>()
