// Resumo da manhã: o email das 9h para os chefes, com os grupos de hoje, o que se faturou ontem e os pedidos à espera.
// Só sai se houver RESUMO_EMAILS na Vercel (os emails de quem o recebe, separados por vírgulas). Ver api/integracoes/resumo.
import Booking from '@/models/crm/Booking'
import Contador from '@/models/crm/Contador'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Enquiry from '@/models/crm/Enquiry'
import { inicio } from './alterarReserva'
import { enderecos, enviarEmail } from './email'
import { diaLisboa, diasEntre, somarDias } from './estatisticas'
import { documentosEntre, somarFaturado } from './faturacao'
import { pagamentosEmAtraso } from './lembretes'
import { totais } from './precos'
import { botaoEmail, escapar, ESTILO_TITULO } from './templates'
import { SEM_TESTES } from './testes'

const TIPOS: Record<string, string> = {
  experience: 'Experiência', kids_party: 'Festa de aniversário', teambuilding: 'Team building', school: 'Escola / ATL', room_rental: 'Aluguer de sala', gift_card: 'Cartão presente', other: 'Outro',
}
const MAX_PEDIDOS = 6

type Grupo = { hora: string; nome: string; tipo: string; pessoas: number; emFalta: number; provisoria: boolean }
export type Resumo = {
  hoje: string; grupos: Grupo[]; amanha: { grupos: number; pessoas: number }
  faturado: { ontem: { n: number; centimos: number }; mes: number } | null // null = o Cloudware não respondeu
  novos: { pedidos: number; reservas: number; centimos: number }
  pedidos: { nome: string; tipo: string; dias: number }[]; porLer: number
  atrasos: { nome: string; numero: string; data: string; falta: number }[]
}

export async function dadosResumo(hoje = diaLisboa(new Date())): Promise<Resumo> {
  const ontem = somarDias(hoje, -1), amanha = somarDias(hoje, 1)
  const deOntem = { createdAt: { $gte: inicio(ontem, '00:00'), $lt: inicio(hoje, '00:00') } }
  const reais = { ...SEM_TESTES, tipo: { $ne: 'sale' }, estado: { $nin: ['cancelled', 'no_show'] } }
  const [reservas, feitas, pedidosOntem, novas, emails, docs, atrasos] = await Promise.all([
    Booking.find({ ...reais, data: { $in: [hoje, amanha] } }).sort({ hora: 1 }).select('data hora nomeCliente tipo estado pessoas linhas descontoCentimos pagamentos').lean<any[]>(),
    Booking.find({ ...reais, ...deOntem }).select('linhas descontoCentimos').lean<any[]>(),
    Enquiry.countDocuments(deOntem),
    Enquiry.find({ fase: 'new' }).sort({ createdAt: 1 }).select('nome apelido tipoEvento createdAt').lean<any[]>(),
    EmailMensagem.find({ direcao: 'recebido', lido: false }).select('entidade entidadeId').lean<any[]>(),
    documentosEntre(`${ontem.slice(0, 7)}-01`, ontem).catch(e => { console.error('Resumo da manhã sem o Cloudware:', e?.message ?? e); return null }),
    pagamentosEmAtraso(),
  ])
  const existem = new Set((await Enquiry.distinct('_id', { _id: { $in: emails.filter(e => e.entidade === 'enquiry').map(e => e.entidadeId) } })).map(String))
  const doDia = (d: string) => reservas.filter(b => b.data === d)
  return {
    hoje,
    grupos: doDia(hoje).map(b => ({ hora: b.hora, nome: b.nomeCliente, tipo: b.tipo, pessoas: b.pessoas, emFalta: Math.max(0, totais(b).emFalta), provisoria: b.estado === 'provisional' })),
    amanha: { grupos: doDia(amanha).length, pessoas: doDia(amanha).reduce((s, b) => s + b.pessoas, 0) },
    faturado: docs && { ontem: somarFaturado(docs.filter(d => d.date === ontem)), mes: somarFaturado(docs).centimos },
    novos: { pedidos: pedidosOntem, reservas: feitas.length, centimos: feitas.reduce((s, b) => s + totais(b).bruto, 0) },
    pedidos: novas.map(l => ({ nome: [l.nome, l.apelido].filter(Boolean).join(' '), tipo: l.tipoEvento, dias: diasEntre(diaLisboa(l.createdAt), hoje) - 1 })),
    porLer: emails.filter(e => e.entidade !== 'enquiry' || existem.has(e.entidadeId)).length, // as das leads apagadas não contam
    atrasos,
  }
}

// Espaços que não partem a linha, para o € não ficar sozinho no telemóvel
const euros = (c: number) => `${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?=,))/g, '\u00a0')}\u00a0€`
const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const data = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-PT', { timeZone: 'UTC', ...o })

/** O email. origem = endereço do Office, para o botão. */
export function emailResumo(r: Resumo, origem: string) {
  const pessoas = r.grupos.reduce((s, g) => s + g.pessoas, 0)
  const hojeTxt = r.grupos.length ? `${quantos(r.grupos.length, 'grupo', 'grupos')}, ${quantos(pessoas, 'pessoa', 'pessoas')}` : 'sem grupos marcados'
  const dia = data(r.hoje, { weekday: 'long', day: 'numeric', month: 'long' })
  const mes = data(somarDias(r.hoje, -1), { month: 'long' })
  const amanha = r.amanha.grupos ? `Amanhã: ${quantos(r.amanha.grupos, 'grupo', 'grupos')}, ${quantos(r.amanha.pessoas, 'pessoa', 'pessoas')}.` : 'Amanhã ainda não há grupos marcados.'
  const entraram = `Entraram ${quantos(r.novos.pedidos, 'pedido', 'pedidos')} e ${quantos(r.novos.reservas, 'reserva', 'reservas')}${r.novos.centimos ? ` (${euros(r.novos.centimos)})` : ''}.`
  const semCloudware = 'Não foi possível ler as faturas do Cloudware.'
  const porLer = r.porLer ? `${quantos(r.porLer, 'resposta de cliente', 'respostas de clientes')} por ler.` : ''
  const mais = r.pedidos.length - MAX_PEDIDOS
  const maisTxt = mais > 0 ? `E mais ${mais}.` : ''
  const lista = r.pedidos.slice(0, MAX_PEDIDOS)
  const maisAtrasos = r.atrasos.length > MAX_PEDIDOS ? `E mais ${r.atrasos.length - MAX_PEDIDOS}.` : ''
  const ha = (n: number) => (n < 1 ? 'hoje' : `há ${quantos(n, 'dia', 'dias')}`)
  const notas = (g: Grupo) => [g.provisoria ? 'por confirmar' : '', g.emFalta ? `falta pagar ${euros(g.emFalta)}` : ''].filter(Boolean).join(' · ')

  const titulo = (t: string) => `<h2 style="margin:28px 0 8px;font-size:20px;line-height:1.3;color:#1e1e1e">${t}</h2>`
  const nota = (t: string) => (t ? `<p style="margin:8px 0 0;font-size:14px;color:#4b5563">${t}</p>` : '')
  const tabela = (linhas: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse">${linhas}</table>`
  const celula = 'padding:9px 0;border-bottom:1px solid #e5e7eb;vertical-align:top;font-size:15px'
  const numero = (rotulo: string, valor: string, extra: string) => `<td width="50%" style="padding:14px 16px;background:#f0fdfa;border:4px solid #ffffff;vertical-align:top"><span style="font-size:13px;color:#4b5563">${rotulo}</span><br><b style="font-size:22px;color:#134e4a">${valor}</b><br><span style="font-size:13px;color:#4b5563">${extra}</span></td>`

  const html = [
    `<h1 style="${ESTILO_TITULO}">Bom dia!</h1><p style="margin:8px 0 0">Resumo de ${dia}</p>`,
    titulo(`Hoje: ${hojeTxt}`),
    r.grupos.length ? tabela(r.grupos.map(g => `<tr><td width="56" style="${celula}"><b>${g.hora}</b></td><td style="${celula}">${escapar(g.nome)}<br><span style="font-size:13px;color:#4b5563">${TIPOS[g.tipo] ?? ''}</span></td>`
      + `<td align="right" style="${celula}">${quantos(g.pessoas, 'pessoa', 'pessoas')}${notas(g) ? `<br><span style="font-size:13px;color:#b45309">${notas(g)}</span>` : ''}</td></tr>`).join('')) : '',
    nota(amanha),
    titulo('Ontem'),
    r.faturado ? tabela(`<tr>${numero('Faturado ontem', euros(r.faturado.ontem.centimos), quantos(r.faturado.ontem.n, 'fatura', 'faturas'))}${numero(`Faturado em ${mes}`, euros(r.faturado.mes), 'até ontem, com IVA')}</tr>`) : nota(semCloudware),
    nota(entraram),
    titulo(r.pedidos.length ? `Pedidos à espera de resposta: ${r.pedidos.length}` : 'Não há pedidos à espera de resposta'),
    lista.length ? tabela(lista.map(p => `<tr><td style="${celula}">${escapar(p.nome)}<br><span style="font-size:13px;color:#4b5563">${TIPOS[p.tipo] ?? ''}</span></td><td align="right" style="${celula};color:${p.dias >= 3 ? '#b91c1c;font-weight:bold' : '#4b5563'}">${ha(p.dias)}</td></tr>`).join('')) : '',
    nota([maisTxt, porLer].filter(Boolean).join(' ')),
    r.atrasos.length ? titulo(`Pagamentos em atraso: ${r.atrasos.length}`) + tabela(r.atrasos.slice(0, MAX_PEDIDOS).map(a => `<tr><td style="${celula}">${escapar(a.nome)}<br><span style="font-size:13px;color:#4b5563">${a.numero} · ${a.data.split('-').reverse().join('/')}</span></td><td align="right" style="${celula};color:#b91c1c;font-weight:bold">${euros(a.falta)}</td></tr>`).join('')) + nota(maisAtrasos) : '',
    `<div style="margin-top:28px">${botaoEmail(`${origem}/crm`, 'Abrir o Office')}</div>`,
  ].join('')
  const texto = [
    `Bom dia! Resumo de ${dia}`,
    [`HOJE: ${hojeTxt}`, ...r.grupos.map(g => [g.hora, g.nome, TIPOS[g.tipo], quantos(g.pessoas, 'pessoa', 'pessoas'), notas(g)].filter(Boolean).join(' · ')), amanha].join('\n'),
    ['ONTEM', r.faturado ? `Faturado: ${euros(r.faturado.ontem.centimos)} (${quantos(r.faturado.ontem.n, 'fatura', 'faturas')}). Em ${mes}, até ontem: ${euros(r.faturado.mes)}, com IVA.` : semCloudware, entraram].join('\n'),
    [`PEDIDOS À ESPERA DE RESPOSTA: ${r.pedidos.length}`, ...lista.map(p => [p.nome, TIPOS[p.tipo], ha(p.dias)].filter(Boolean).join(' · ')), maisTxt, porLer].filter(Boolean).join('\n'),
    r.atrasos.length ? [`PAGAMENTOS EM ATRASO: ${r.atrasos.length}`, ...r.atrasos.slice(0, MAX_PEDIDOS).map(a => `${a.nome} · ${a.numero} · ${euros(a.falta)}`), maisAtrasos].filter(Boolean).join('\n') : '',
    `Abrir o Office: ${origem}/crm`,
  ].filter(Boolean).join('\n\n')
  return { assunto: `Hoje no The Park: ${hojeTxt}`, texto, html }
}

/** Manda o resumo de hoje, uma vez por dia e nunca antes das 9h (a Vercel pode chamar duas vezes, e a rota é pública). Devolve quantas pessoas o recebem. */
export async function enviarResumo(origem: string, agora = new Date()) {
  const para = enderecos(process.env.RESUMO_EMAILS)
  if (!para?.length) return 0
  if (Number(agora.toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hour12: false })) < 9) return 0
  const hoje = diaLisboa(agora)
  const n = Number(hoje.replace(/-/g, ''))
  try {
    // "RESUMO" guarda o dia do último que saiu; se já for o de hoje, o upsert tenta criar outro igual e dá 11000
    await Contador.updateOne({ _id: 'RESUMO', seq: { $lt: n } }, { $set: { seq: n } }, { upsert: true })
  } catch (e: any) {
    if (e?.code === 11000) return 0
    throw e
  }
  try {
    // Sem cópia nos Enviados: a equipa vê essa caixa e o resumo leva o faturado
    await enviarEmail({ para: para.join(', '), ...emailResumo(await dadosResumo(hoje), origem), semCopia: true })
  } catch (e) {
    await Contador.updateOne({ _id: 'RESUMO', seq: n }, { $set: { seq: n - 1 } }) // não saiu: pode tentar-se outra vez
    throw e
  }
  return para.length
}
