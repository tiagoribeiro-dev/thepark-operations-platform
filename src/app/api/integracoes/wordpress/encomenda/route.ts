import { NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import Cliente from '@/models/crm/Cliente'
import { ligarBD } from '@/lib/ligarBD'
import { sincronizarReserva } from '@/lib/crm/bookings'
import { ligarCliente, origemDoEndereco } from '@/lib/crm/enquiries'
import { mudancasConsentimento } from '@/lib/crm/clientes'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico } from '@/lib/crm/historico'
import { chaveCerta } from '@/lib/crm/segredo'
import { temChave, faturas } from '@/lib/crm/faturacao'
import { faturarReserva } from '@/lib/crm/emitirFatura'
import { precoDaLinha } from '@/lib/crm/precos'
import { tipoDaOferta, ofertaPeloNome, produtoDaOferta, PRODUTOS_WOO, CARTAO_PRESENTE_WOO } from '@/lib/crm/catalogoSite'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// POST /api/integracoes/wordpress/encomenda
// Recebe as encomendas do WooCommerce (plugin "The Park CRM") e cria/atualiza as Bookings.
// Quando chega paga, a fatura sai sozinha no Cloudware.
// Uma encomenda pode ter várias reservas (datas/horas diferentes): cria uma Booking por cada data+hora.
// Os cartões presente comprados ficam numa venda (Booking do tipo "sale").
// Sem sessão: só aceita pedidos com o cabeçalho X-ThePark-Secret igual a WORDPRESS_WEBHOOK_SECRET.

const SITE = { id: '', nome: 'Website' }
const PAGAS = ['processing', 'completed']
const ANULADAS = ['cancelled', 'refunded', 'failed']

type LinhaWoo = { produto_id?: number; nome?: string; quantidade?: number; total?: string | number; subtotal?: string | number; iva?: string | number; meta?: Record<string, string> }

const txt = (v: unknown, max = 500) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')
const centimos = (v: unknown) => Math.round(Number(v) * 100) || 0
const quantidade = (l: LinhaWoo) => Math.min(10000, Math.max(1, Number(l.quantidade) || 1))
/** Preço unitário inicial e desconto do código (as versões antigas do plugin não mandam o subtotal) */
const preco = (l: LinhaWoo) => precoDaLinha(quantidade(l), centimos(l.total), centimos(l.subtotal))
const pago = (l: { quantidade: number; precoCentimos: number; descontoCentimos: number }) => l.precoCentimos * l.quantidade - l.descontoCentimos
const dataValida = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')
const horaValida = (v: unknown) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : '')
const quando = (v: unknown) => {
  const d = typeof v === 'string' && v ? new Date(v) : null
  return d && !isNaN(+d) ? d : undefined
}
/** IVA mais próximo das taxas portuguesas, a partir do total e do imposto da linha */
function taxa(total: number, iva: number) {
  const liquido = total - iva
  if (liquido <= 0 || iva <= 0) return iva > 0 ? 23 : 0
  const pct = (iva / liquido) * 100
  return [23, 13, 6, 0].reduce((m, x) => (Math.abs(x - pct) < Math.abs(m - pct) ? x : m), 23)
}
function metodo(id: string): string {
  if (id.startsWith('stripe') || id.includes('card')) return 'stripe'
  if (id === 'bacs') return 'transfer'
  if (id.includes('mbway')) return 'mbway'
  return 'other'
}

/** Emite a fatura de uma reserva acabada de pagar. Se não sair, fica o aviso na reserva para alguém a fazer. */
async function faturar(id: unknown, b: any, bateCerto: boolean) {
  const r = bateCerto
    ? await faturarReserva(String(id), { nif: b.empresa?.nif ?? '', nome: b.empresa?.nome || b.nomeCliente, utilizador: SITE })
    : { erro: 'O valor pago no site não é igual ao dos produtos.' }
  if ('erro' in r) await Booking.updateOne({ _id: id }, { $push: { mensagens: { texto: `A fatura do site não saiu sozinha, é preciso fazê-la à mão: ${r.erro}`, tipo: 'sistema', importante: true, utilizador: SITE } } })
}

export async function POST(req: Request) {
  if (!process.env.WORDPRESS_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Integração não configurada' }, { status: 503 })
  }
  if (!chaveCerta(req.headers.get('x-thepark-secret'), process.env.WORDPRESS_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const e = await req.json().catch(() => null)
  const id = Number(e?.id)
  if (!Number.isInteger(id) || id <= 0 || !Array.isArray(e?.linhas)) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }
  const estadoWoo = txt(e.estado, 30)
  const paga = PAGAS.includes(estadoWoo) && !!e.paga_em
  const anulada = ANULADAS.includes(estadoWoo)

  // 1) Juntar as linhas por reserva (data + hora). Extras e menus sem data vão para a reserva anterior.
  type Grupo = { data: string; hora: string; oferta: string; nomeOferta: string; pack?: string; pessoas: number; linhas: LinhaWoo[]; presente?: boolean }
  const grupos: Grupo[] = []
  const presentes: LinhaWoo[] = []
  for (const l of (e.linhas as LinhaWoo[]).slice(0, 100)) {
    if (Number(l.produto_id) === CARTAO_PRESENTE_WOO) {
      presentes.push(l)
      continue
    }
    const m = l.meta ?? {}
    const data = dataValida(m['Data pretendida'])
    const hora = horaValida(m['Hora pretendida'])
    if (data && hora) {
      let g = grupos.find(x => x.data === data && x.hora === hora)
      const nomeOferta = txt(m['Experiência / produto'], 150)
      if (!g) {
        g = { data, hora, oferta: ofertaPeloNome(nomeOferta), nomeOferta, pack: txt(m['Pack'], 60), pessoas: 0, linhas: [] }
        grupos.push(g)
      }
      // O Pack Família é 1 linha para 4 pessoas: vem em "Participantes"
      g.pessoas = Math.max(g.pessoas, Math.min(1000, Math.floor(Number(m['Participantes'])) || quantidade(l)))
      g.linhas.push(l)
    } else if (grupos.length) {
      grupos[grupos.length - 1].linhas.push(l)
    }
  }
  if (presentes.length) {
    const dia = (quando(e.paga_em) ?? new Date()).toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' })
    grupos.push({ data: dia.slice(0, 10), hora: dia.slice(11, 16), oferta: '', nomeOferta: '', pessoas: 0, linhas: presentes, presente: true })
  }
  if (!grupos.length) return NextResponse.json({ ok: true, ignorada: 'sem reservas' })

  try {
    await ligarBD()
    const c = e.cliente ?? {}
    const nome = txt(c.nome, 80)
    const apelido = txt(c.apelido, 80)
    const email = txt(c.email, 200).toLowerCase()
    const empresa = txt(c.empresa, 200)
    const f = c.fatura // só vem se pediu fatura com NIF
    const dadosFatura = f || empresa
      ? { nome: txt(f?.nome, 200) || empresa, nif: txt(f?.nif, 30).replace(/^PT/, ''), pais: txt(f?.pais, 2) || 'PT', morada: txt(f?.morada, 300), codigoPostal: txt(f?.codigo_postal, 20), cidade: txt(f?.cidade, 80) }
      : undefined
    const cliente = await ligarCliente(
      { nome, apelido, email, telefone: txt(c.telefone, 30), idioma: 'pt', tipoCliente: empresa ? 'B2B' : 'B2C', empresa },
      'website',
      SITE,
    )
    // A caixa "receber novidades e promoções" do checkout (vem desmarcada): só quem a marca passa a aceitar.
    // Não a marcar não tira um "sim" dado antes; para deixar de receber há o link em cada email.
    // Marcar é sempre uma prova nova (com o texto que a pessoa viu), mesmo que já aceitasse; e anula um "não contactar" antigo
    if (cliente && String(c.novidades ?? '') === '1') {
      const antes: any = await Cliente.findById(cliente).select('naoContactar').lean()
      const depois = { aceitaMarketing: true, naoContactar: false }
      const provas = mudancasConsentimento({ naoContactar: antes?.naoContactar }, depois, 'site', SITE, txt(c.novidades_texto, 1000))
      await Cliente.updateOne({ _id: cliente }, { $set: depois, $push: { consentimentos: { $each: provas } } })
    }
    const encomenda = {
      id,
      numero: txt(e.numero, 30) || String(id),
      estado: estadoWoo,
      metodoPagamento: txt(e.metodo_pagamento, 100),
      totalCentimos: centimos(e.total),
      notaCliente: txt(e.nota_cliente, 2000),
      criadaEm: quando(e.criada_em),
      pagaEm: quando(e.paga_em),
    }
    // Entrou no site por um anúncio ou pelo ChatGPT (o plugin guarda o endereço de entrada na encomenda)
    const pagina = txt(e.pagina, 1000)
    const { origem: canal, campanha } = origemDoEndereco(pagina)
    const proveniencia = canal === 'website' ? undefined : { canal, campanha, pagina: pagina.split('?')[0].slice(0, 300) }
    const codigo = (g: Grupo, l: LinhaWoo) => (g.linhas[0] === l && g.oferta ? produtoDaOferta(g.oferta, g.data) : PRODUTOS_WOO[Number(l.produto_id)])
    const codigos = grupos.flatMap(g => g.linhas.map(l => codigo(g, l))).filter(Boolean)
    const produtos = new Map((await Produto.find({ codigo: { $in: codigos } }).select('codigo').lean()).map((p: any) => [p.codigo, p._id]))

    // Cartões presente usados para pagar esta encomenda: abatem primeiro na primeira reserva
    let emCartao = (Array.isArray(e.cartoes) ? e.cartoes : []).reduce((s: number, x: any) => s + Math.max(0, centimos(x?.valor)), 0)
    // O que se cobrou tem de ser igual ao que vai na fatura (um desconto pode estragar a conta)
    const bateCerto = grupos.flatMap(g => g.linhas).reduce((s, l) => s + pago({ quantidade: quantidade(l), ...preco(l) }), 0) === encomenda.totalCentimos + emCartao
    const faturarDepois = (idBooking: unknown, b: any) => {
      if (temChave()) waitUntil(faturar(idBooking, b, bateCerto).catch(err => console.error('Erro na fatura do site:', err)))
    }

    const resultado: { numero: string; novo: boolean }[] = []
    for (let i = 0; i < grupos.length; i++) {
      const g = grupos[i]
      const ref = g.presente ? `woo-${id}-presente` : `woo-${id}-${i + 1}`
      const linhas = g.linhas.map((l, j) => {
        const cod = codigo(g, l)
        return {
          produto: cod ? produtos.get(cod) : undefined,
          nome: txt((j === 0 && g.nomeOferta && (g.pack ? `${g.pack} — ${g.nomeOferta}` : g.nomeOferta)) || l.nome, 150) || 'Produto do site',
          quantidade: quantidade(l),
          ...preco(l),
          taxaIva: g.presente ? 23 : taxa(centimos(l.total), centimos(l.iva)), // o site vende o cartão sem IVA à parte; no Cloudware é a 23%
          hora: j === 0 && !g.presente ? g.hora : '',
        }
      })
      const totalGrupo = linhas.reduce((s, l) => s + pago(l), 0)
      const doCartao = Math.min(emCartao, totalGrupo)
      emCartao -= doCartao
      const noSite = totalGrupo - doCartao
      const pagamentos = (sinal: 1 | -1, data: Date, nota: string) => [
        { valorCentimos: sinal * doCartao, metodo: 'voucher', data, nota: `${nota} (cartão presente)`, utilizador: SITE },
        { valorCentimos: sinal * noSite, metodo: metodo(txt(e.metodo_pagamento_id, 60)), data, nota, utilizador: SITE },
      ].filter(p => p.valorCentimos !== 0)
      const notaSite = `Site #${encomenda.numero}`
      const { tipo, horas } = tipoDaOferta(g.oferta, g.pessoas)
      const menus = linhas.filter((_, j) => /^menu-/.test(PRODUTOS_WOO[Number(g.linhas[j].produto_id)] ?? '')).map(l => `${l.quantidade}x ${l.nome}`)

      const antes: any = await Booking.findOne({ referenciaExterna: ref }).lean()
      if (!antes) {
        if (anulada || (g.presente && !paga)) continue // encomenda que nunca chegou a ser reserva (ou venda)
        const b = await Booking.create({
          numero: g.presente ? await proximoNumero('VND', 6) : await proximoNumero('BKN', 10),
          estado: g.presente ? 'completed' : paga ? 'booked' : 'provisional',
          tipo: g.presente ? 'sale' : tipo, origem: 'website', data: g.data, hora: g.hora, horas, pessoas: g.pessoas,
          descricao: (g.presente ? linhas.map(l => `${l.quantidade}x ${l.nome}`).join(', ') : `${g.pessoas}x ${g.nomeOferta || linhas[0].nome}${g.pack ? ` (${g.pack})` : ''}`).slice(0, 500),
          cliente, nomeCliente: [nome, apelido].filter(Boolean).join(' ').slice(0, 160),
          emailCliente: email, telefoneCliente: txt(c.telefone, 30), tipoCliente: empresa ? 'B2B' : 'B2C',
          empresa: dadosFatura,
          // Código de desconto usado no site (os do Office contam assim os usos)
          codigoPromocional: txt(Array.isArray(e.cupoes) ? e.cupoes[0] : '', 50).toUpperCase(),
          festa: tipo === 'kids_party' && menus.length ? { comida: menus.join(', ') } : undefined,
          linhas,
          pagamentos: paga ? pagamentos(1, encomenda.pagaEm ?? new Date(), notaSite) : [],
          mensagens: i === 0 && encomenda.notaCliente
            ? [{ texto: encomenda.notaCliente, tipo: 'cliente', importante: true, data: encomenda.criadaEm ?? new Date(), utilizador: SITE }]
            : [],
          encomenda: { ...encomenda, oferta: g.oferta },
          referenciaExterna: ref,
          proveniencia,
          criadoPor: SITE,
        })
        if (paga && noSite > 0) faturarDepois(b._id, b)
        const reserva = await sincronizarReserva(b.toObject())
        if (reserva) await Booking.updateOne({ _id: b._id }, { $set: { reservaOperacional: reserva } })
        await registarHistorico('booking', String(b._id), 'criado', SITE, [{ campo: 'encomenda', de: null, para: `#${encomenda.numero}` }])
        resultado.push({ numero: b.numero, novo: true })
        continue
      }

      // Já existia: atualiza o estado da encomenda (as linhas podem ter sido mexidas pela equipa, não se tocam)
      const set: Record<string, unknown> = { encomenda: { ...encomenda, oferta: g.oferta } }
      const push: Record<string, unknown> = {}
      const alteracoes: { campo: string; de: unknown; para: unknown }[] = []
      const jaPago = (antes.pagamentos ?? []).some((p: any) => p.nota?.startsWith(notaSite) && p.valorCentimos > 0)
      if (anulada && antes.estado !== 'cancelled') {
        set.estado = 'cancelled'
        set.dataCancelamento = new Date()
        set.motivoCancelamento = estadoWoo === 'refunded' ? 'Reserva reembolsada no site' : 'Reserva cancelada no site'
        alteracoes.push({ campo: 'estado', de: antes.estado, para: 'cancelled' })
        if (estadoWoo === 'refunded' && jaPago) {
          push.pagamentos = { $each: pagamentos(-1, new Date(), `Reembolso site #${encomenda.numero}`) }
        }
        const emitidas = faturas(antes, 'normal').map(x => x.numero).join(', ')
        if (emitidas) push.mensagens = { texto: `${set.motivoCancelamento}. Já tinha fatura (${emitidas}): falta a nota de crédito no Cloudware.`, tipo: 'sistema', importante: true, utilizador: SITE }
      } else if (paga && !jaPago) {
        if (antes.estado === 'provisional') {
          set.estado = 'booked'
          alteracoes.push({ campo: 'estado', de: 'provisional', para: 'booked' })
        }
        if (totalGrupo > 0) {
          push.pagamentos = { $each: pagamentos(1, encomenda.pagaEm ?? new Date(), notaSite) }
          alteracoes.push({ campo: 'pagamento', de: null, para: `${(totalGrupo / 100).toFixed(2)} € (site)` })
        }
      }
      await Booking.updateOne({ _id: antes._id }, { $set: set, ...(Object.keys(push).length ? { $push: push } : {}) })
      if (set.estado) {
        const depois: any = await Booking.findById(antes._id).lean()
        const reserva = await sincronizarReserva(depois)
        await Booking.updateOne({ _id: antes._id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
      }
      if (paga && push.pagamentos && noSite > 0) faturarDepois(antes._id, antes)
      if (alteracoes.length) await registarHistorico('booking', String(antes._id), 'alterado', SITE, alteracoes)
      resultado.push({ numero: antes.numero, novo: false })
    }
    return NextResponse.json({ ok: true, bookings: resultado })
  } catch (err) {
    console.error('Erro ao receber encomenda do site:', err)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
