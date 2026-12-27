// Meta (Facebook e Instagram): os pedidos dos formulários dos anúncios viram leads, e os números das campanhas vão para o Marketing.
import Enquiry, { TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import CampanhaAnuncio from '@/models/crm/CampanhaAnuncio'
import GastoAnuncio from '@/models/crm/GastoAnuncio'
import { ligarCliente, tituloEnquiry, validarEnquiry } from '@/lib/crm/enquiries'
import { registarHistorico } from '@/lib/crm/historico'
import { proximoNumero } from '@/lib/crm/numeracao'
import { diaLisboa, somarDias } from '@/lib/crm/estatisticas'

const FACEBOOK = { id: '', nome: 'Facebook' }
const API = 'https://graph.facebook.com/v27.0'
const DIA = 86400000

/** Um pedido como a Meta o dá (GET /{formulário}/leads). */
export type PedidoMeta = { id?: string; created_time: string; campaign_name?: string; field_data: { name: string; values: string[] }[] }

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "16/1/2027", "26/12", "9 janeiro" ou "6. de Abril" -> AAAA-MM-DD. Sem ano, é a próxima vez que esse dia chega. "Próximo mês" -> '' */
export function dataEscrita(texto: string, pedidoEm: string): string {
  const n = texto.trim().toLowerCase().match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}))?$/)
  const p = texto.trim().toLowerCase().match(/^(\d{1,2})\.?\s*(?:de\s+)?([a-zç]{3})[a-zç]*(?:\s+(?:de\s+)?(\d{4}))?$/)
  const dia = Number((n ?? p)?.[1])
  const mes = n ? Number(n[2]) : p ? MESES.indexOf(p[2]) + 1 : 0
  if (!dia || dia > 31 || mes < 1 || mes > 12) return ''
  const comAno = (ano: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
  const ano = (n ?? p)?.[3]
  if (ano) return comAno(Number(ano))
  const esteAno = comAno(Number(pedidoEm.slice(0, 4)))
  return esteAno >= pedidoEm ? esteAno : comAno(Number(pedidoEm.slice(0, 4)) + 1)
}

/** O pedido da Meta com os campos de uma lead. As perguntas mudam de formulário para formulário: procura-se pelas palavras. */
export function leadDoPedido(pedido: PedidoMeta, formulario: string) {
  const limpo = (s: string) => s.replace(/_/g, ' ').trim()
  const respostas = pedido.field_data.map(f => ({ chave: f.name.toLowerCase(), pergunta: limpo(f.name), valor: (f.values ?? []).join(', ').trim() }))
  const de = (re: RegExp) => respostas.find(r => re.test(r.pergunta.toLowerCase()))?.valor ?? ''
  const [nome, ...apelido] = de(/^(full name|nome completo|nome)$/).split(/\s+/)
  const email = de(/^e-?mail$/)
  // Há quem escreva o indicativo outra vez: +351351912345678
  const telefone = de(/^(phone number|telefone|telem[oó]vel)$/).replace(/^\+351351(?=\d{9}$)/, '+351')
  const perguntas = respostas.map(r => r.pergunta.toLowerCase()).join(' ')
  const tipo = limpo(de(/tipo de (evento|atividade)/)).toLowerCase()
  const tipoEvento = /anivers/.test(tipo) || (!tipo && /festa|anivers/.test(perguntas)) ? 'kids_party'
    : /team/.test(tipo) || (!tipo && /empresa|corporativo/.test(perguntas)) ? 'teambuilding'
    : /amigos|fam[ií]lia|grupo/.test(tipo) ? 'experience'
    : 'other'
  const pessoas = de(/participantes/).match(/\d+/g) ?? []
  const hora = de(/hor[aá]rio/).match(/^(\d{1,2})(?:h|:)(\d{2})?$/)
  const dia = diaLisboa(pedido.created_time)
  return {
    nome: nome || '?',
    apelido: apelido.join(' '),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '', // um email mal escrito não pode fazer perder o pedido: fica no comentário
    telefone,
    tipoCliente: tipoEvento === 'teambuilding' ? 'B2B' : 'B2C',
    origem: 'meta',
    tipoEvento,
    dataPretendida: dataEscrita(de(/\bdata\b|que dia/), dia),
    horaPretendida: hora && Number(hora[1]) >= 9 && Number(hora[1]) <= 20 ? `${hora[1].padStart(2, '0')}:${hora[2] ?? '00'}` : '',
    pessoas: pessoas.length === 1 ? Number(pessoas[0]) : 0, // "20-50" fica só no comentário
    comentario: [`Formulário do Facebook: ${formulario}`, ...respostas.map(r => `${r.pergunta}: ${/^e-?mail$/.test(r.chave) ? r.valor : limpo(r.valor)}`)].join('\n'),
    dataPrimeiroContacto: dia,
    fase: 'new',
  }
}

/** Cria a lead, se ainda não existir. Devolve o número, ou undefined se já cá estava (também conta quem a equipa escreveu à mão). */
export async function criarLeadDaMeta(pedido: PedidoMeta, formulario: string): Promise<string | undefined> {
  const { dados: d, erro } = validarEnquiry(leadDoPedido(pedido, formulario))
  if (!d) throw new Error(`Pedido do Facebook sem ${erro}`)
  const quando = new Date(pedido.created_time)
  const referenciaExterna = pedido.id ? `meta-${pedido.id}` : undefined
  const mesmaPessoa = [...(d.email ? [{ email: d.email }] : []), ...(d.telefone ? [{ telefone: { $regex: `${d.telefone.replace(/\D/g, '').slice(-9)}$` } }] : [])]
  const jaExiste = await Enquiry.exists({
    $or: [...(referenciaExterna ? [{ referenciaExterna }] : []), { $or: mesmaPessoa, createdAt: { $gte: new Date(quando.getTime() - DIA) } }],
    ...TAMBEM_APAGADAS,
  })
  if (jaExiste) return undefined
  const lead = await Enquiry.create({
    ...d,
    numero: await proximoNumero('ENQ', 6),
    titulo: tituloEnquiry(d),
    cliente: await ligarCliente(d, 'website', FACEBOOK),
    responsavel: FACEBOOK,
    criadoPor: FACEBOOK,
    proveniencia: { formulario, campanha: pedido.campaign_name ?? '' },
    referenciaExterna,
    createdAt: quando, faseDesde: quando, ultimoMovimento: quando, // o dia em que a pessoa pediu
  })
  await registarHistorico('enquiry', String(lead._id), 'criado', FACEBOOK)
  return lead.numero
}

// ---------- Ligação à Meta ----------
// META_TOKEN: token do utilizador do sistema "Office"; META_PAGINA: id da página; META_CONTA_ANUNCIOS: id da conta de anúncios (sem "act_").

async function pedir(caminho: string, parametros: Record<string, string>, token: string): Promise<any> {
  const url = new URL(caminho.startsWith('https://') ? caminho : `${API}/${caminho}`)
  for (const [k, v] of Object.entries(parametros)) url.searchParams.set(k, v)
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`Meta ${r.status}: ${j?.error?.message ?? 'sem resposta'}`)
  return j
}

async function todas(caminho: string, parametros: Record<string, string>, token: string) {
  const linhas: any[] = []
  let j = await pedir(caminho, parametros, token)
  linhas.push(...(j.data ?? []))
  while (j.paging?.next) {
    j = await pedir(j.paging.next, {}, token)
    linhas.push(...(j.data ?? []))
  }
  return linhas
}

/** Os pedidos dos últimos 30 dias que ainda não estão no Office. Assim, se a ligação falhar uns dias, nenhum se perde. */
export async function buscarLeadsDaMeta(): Promise<number> {
  const { META_TOKEN, META_PAGINA } = process.env
  if (!META_TOKEN || !META_PAGINA) return 0
  const { access_token } = await pedir(META_PAGINA, { fields: 'access_token' }, META_TOKEN)
  const desde = Math.floor((Date.now() - 30 * DIA) / 1000)
  const formularios = await todas(`${META_PAGINA}/leadgen_forms`, { fields: 'id,name', limit: '100' }, access_token)
  const pedidos = (await Promise.all(formularios.map(async f =>
    (await todas(`${f.id}/leads`, {
      fields: 'id,created_time,campaign_name,field_data', limit: '100',
      filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: desde }]),
    }, access_token)).map(p => ({ p: p as PedidoMeta, formulario: String(f.name) })),
  ))).flat().sort((a, b) => a.p.created_time.localeCompare(b.p.created_time))
  let novas = 0
  for (const { p, formulario } of pedidos) {
    // Um pedido estragado não pode travar os seguintes
    try { if (await criarLeadDaMeta(p, formulario)) novas++ } catch (e: any) { console.error(`Pedido ${p.id} do Facebook por criar:`, e?.message ?? e) }
  }
  return novas
}

/** Todas as campanhas da conta e se estão ligadas, também as desativadas. */
export async function buscarCampanhasDaMeta(): Promise<number> {
  const { META_TOKEN, META_CONTA_ANUNCIOS } = process.env
  if (!META_TOKEN || !META_CONTA_ANUNCIOS) return 0
  const campanhas = await todas(`act_${META_CONTA_ANUNCIOS}/campaigns`, { fields: 'name,effective_status', limit: '200' }, META_TOKEN)
  await gravarCampanhas('meta', campanhas.map(c => ({ nome: String(c.name), ativa: c.effective_status === 'ACTIVE' })))
  return campanhas.length
}

/** lista = todas as que existem na conta: as que já lá não estão ficam como desativadas */
export async function gravarCampanhas(canal: string, lista: { nome: string; ativa: boolean }[]) {
  if (!lista.length) return
  const ativas = new Set(lista.filter(c => c.ativa).map(c => c.nome)) // pode haver duas com o mesmo nome
  const nomes = Array.from(new Set(lista.map(c => c.nome)))
  await CampanhaAnuncio.bulkWrite([
    ...nomes.map(nome => ({ updateOne: { filter: { canal, nome }, update: { $set: { ativa: ativas.has(nome) } }, upsert: true } })),
    { updateMany: { filter: { canal, nome: { $nin: nomes } }, update: { $set: { ativa: false } } } },
  ])
}

/** O gasto e os cliques de cada campanha, por dia. A Meta ainda acerta os números durante 28 dias, por isso repetem-se. */
export async function buscarGastosDaMeta(hoje: string): Promise<number> {
  const { META_TOKEN, META_CONTA_ANUNCIOS } = process.env
  if (!META_TOKEN || !META_CONTA_ANUNCIOS) return 0
  const linhas = await todas(`act_${META_CONTA_ANUNCIOS}/insights`, {
    level: 'campaign', time_increment: '1', limit: '500',
    fields: 'campaign_name,spend,impressions,clicks,actions',
    time_range: JSON.stringify({ since: somarDias(hoje, -29), until: hoje }),
  }, META_TOKEN)
  // Gostos, comentários e partilhas ("post" é o nome que a Meta dá às partilhas)
  const interacoes = (l: any) => (l.actions ?? []).filter((a: any) => ['post_reaction', 'comment', 'post'].includes(a.action_type)).reduce((n: number, a: any) => n + Number(a.value), 0)
  await gravarGastos(linhas.map(l => ({
    dia: l.date_start, canal: 'meta', campanha: String(l.campaign_name), gasto: Math.round(Number(l.spend ?? 0) * 100),
    impressoes: Number(l.impressions ?? 0), cliques: Number(l.clicks ?? 0), interacoes: interacoes(l),
  })))
  return linhas.length
}

// shortcut: conta pelo nome; uma campanha a que mudem o nome repete os últimos 30 dias com os dois nomes. Guardar o id da campanha se passarem a mudar nomes.
export async function gravarGastos(linhas: { dia: string; canal: string; campanha: string; gasto: number; impressoes: number; cliques: number; interacoes: number }[]) {
  if (!linhas.length) return
  await GastoAnuncio.bulkWrite(linhas.map(({ dia, canal, campanha, ...numeros }) => ({
    updateOne: { filter: { dia, canal, campanha }, update: { $set: numeros }, upsert: true },
  })))
}
