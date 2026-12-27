// Bot de WhatsApp: uma aplicação de fora que fala com os clientes, cria a lead e vai-a completando durante a conversa (só servidor).
import Enquiry, { FASES_FECHADAS, TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import { ligarCliente, tituloEnquiry, validarEnquiry } from './enquiries'
import { diaLisboa } from './estatisticas'
import { diferencas, registarHistorico } from './historico'
import { proximoNumero } from './numeracao'
import { BOT_WHATSAPP } from './responsaveis'

const CAMPOS = ['nome', 'apelido', 'email', 'idioma', 'tipoCliente', 'empresa', 'dataNascimento', 'tipoEvento', 'dataPretendida', 'horaPretendida', 'pessoas'] as const
const OBRIGATORIOS = ['nome', 'apelido', 'email', 'tipoCliente'] as const // além do telefone
const RESUMO = 'Conversa no WhatsApp:'
const RECENTE = 90 * 86400000 // uma lead parada há mais tempo é outro pedido: cria-se uma nova

/** "351 912 345 678", "00351912345678" ou "912345678" -> só algarismos, sem os 00. '' se não chegar a ser um telefone. */
export function limparTelefone(v: unknown) {
  const n = String(v ?? '').replace(/\D/g, '').replace(/^00/, '')
  return n.length >= 9 && n.length <= 15 ? n : ''
}
/** O mesmo número, escrito com ou sem indicativo, espaços e traços */
export const mesmoTelefone = (n: string) => new RegExp(`${n.slice(-9).split('').join('\\D*')}\\D*$`)

/** O comentário da lead com o resumo da conversa no fim; o que lá estava antes fica, e o resumo anterior é trocado pelo novo. */
export const comResumo = (comentario: string, resumo: string) =>
  resumo ? [comentario.split(RESUMO)[0].trim(), `${RESUMO}\n${resumo}`].filter(Boolean).join('\n\n') : comentario

/** O que o bot pode mudar numa lead que já existe: corrige as que criou enquanto ninguém da equipa lhes mexeu; nas outras só preenche o que falta. */
export function mudancasDoBot(antes: Record<string, any>, b: Record<string, any>) {
  const soDele = String(antes.referenciaExterna ?? '').startsWith('whatsapp-') && +new Date(antes.ultimoMovimento) - +new Date(antes.createdAt) < 5000
  return Object.fromEntries(CAMPOS.filter(k => b[k] && (soDele || !antes[k])).map(k => [k, b[k]]))
}

type Resposta = { estado: number; corpo: Record<string, unknown> }

/** Um pedido do bot: atualiza a lead em aberto com o mesmo telefone ou, se não houver, cria-a. */
export async function receberDoBot(b: any, outraVez = true): Promise<Resposta> {
  const n = limparTelefone(b?.telefone)
  if (!n) return { estado: 400, corpo: { error: 'telefone' } }
  if (b.tipoCliente && !['B2B', 'B2C'].includes(b.tipoCliente)) return { estado: 400, corpo: { error: 'tipoCliente' } }
  const resumo = typeof b.resumo === 'string' ? b.resumo.trim().slice(0, 5000) : ''
  // Só conta o que o Office aceita: uma data mal escrita ou um tipo que não existe não apagam o que já lá está, e o bot fica a saber quais foram
  const { dados: lidos, erro: mal } = validarEnquiry({ ...Object.fromEntries(CAMPOS.map(k => [k, b[k]])), nome: b.nome || '?', telefone: n })
  if (!lidos) return { estado: 400, corpo: { error: mal } }
  const aceite = (k: (typeof CAMPOS)[number]) => !!lidos[k] && (k !== 'idioma' || lidos[k] === b[k]) // uma língua que o Office não tem é lida como português
  const enviados = Object.fromEntries(CAMPOS.filter(k => b[k] && aceite(k)).map(k => [k, lidos[k]])) as Record<string, any>
  const ignorados = CAMPOS.filter(k => b[k] && !aceite(k))

  // Conta-se antes de procurar: com dois pedidos ao mesmo tempo, o segundo bate na referência repetida e volta para atualizar
  const vezes = await Enquiry.countDocuments({ referenciaExterna: { $regex: `^whatsapp-${n}-` }, ...TAMBEM_APAGADAS })
  const antes = await Enquiry.findOne({ telefone: mesmoTelefone(n), fase: { $nin: FASES_FECHADAS }, ultimoMovimento: { $gte: new Date(Date.now() - RECENTE) } })
    .sort({ createdAt: -1 }).lean<any>()

  if (antes) {
    const { dados: d, erro } = validarEnquiry({ ...antes, ...mudancasDoBot(antes, enviados), comentario: comResumo(antes.comentario ?? '', resumo) })
    if (!d) return { estado: 400, corpo: { error: erro } }
    const mudou = diferencas(Object.fromEntries(Object.keys(d).map(k => [k, antes[k]])), d)
    if (mudou.length) {
      const novo: Record<string, unknown> = { ...Object.fromEntries(mudou.map(m => [m.campo, m.para])), titulo: tituloEnquiry(d) }
      if (d.email !== antes.email) novo.cliente = await ligarCliente(d, 'website', BOT_WHATSAPP)
      await Enquiry.updateOne({ _id: antes._id }, { $set: novo }, { runValidators: true })
      await registarHistorico('enquiry', String(antes._id), 'alterado', BOT_WHATSAPP, mudou)
    }
    return { estado: 200, corpo: { ok: true, numero: antes.numero, criada: false, ignorados } }
  }

  const faltam = OBRIGATORIOS.filter(k => !enviados[k])
  if (faltam.length) return { estado: 400, corpo: { error: 'faltam', campos: faltam } }
  const { dados: d, erro } = validarEnquiry({
    ...enviados, telefone: n.length > 9 ? `+${n}` : n,
    comentario: comResumo('', resumo), origem: 'whatsapp', dataPrimeiroContacto: diaLisboa(new Date()), fase: 'new',
  })
  if (!d) return { estado: 400, corpo: { error: erro } }
  try {
    const lead = await Enquiry.create({
      ...d,
      numero: await proximoNumero('ENQ', 6),
      titulo: tituloEnquiry(d),
      cliente: await ligarCliente(d, 'website', BOT_WHATSAPP),
      responsavel: BOT_WHATSAPP,
      criadoPor: BOT_WHATSAPP,
      referenciaExterna: `whatsapp-${n}-${vezes + 1}`,
    })
    await registarHistorico('enquiry', String(lead._id), 'criado', BOT_WHATSAPP)
    return { estado: 201, corpo: { ok: true, numero: lead.numero, criada: true, ignorados } }
  } catch (e: any) {
    if (e?.code === 11000 && outraVez) return receberDoBot(b, false)
    throw e
  }
}
