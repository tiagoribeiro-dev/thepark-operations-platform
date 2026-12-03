import { NextResponse } from 'next/server'
import Booking from '@/models/crm/Booking'
import Produto from '@/models/crm/Produto'
import { ligarBD } from '@/lib/ligarBD'
import { sincronizarReserva } from '@/lib/crm/bookings'
import { ligarCliente } from '@/lib/crm/enquiries'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico } from '@/lib/crm/historico'
import { chaveCerta } from '@/lib/crm/segredo'
import { tipoDaOferta, ofertaPeloNome, PRODUTOS_WOO, CARTAO_PRESENTE_WOO } from '@/lib/crm/catalogoSite'

export const dynamic = 'force-dynamic'

// POST /api/integracoes/wordpress/encomenda
// Recebe as encomendas do WooCommerce (plugin "The Park CRM") e cria/atualiza as Bookings.
// Uma encomenda pode ter várias reservas (datas/horas diferentes): cria uma Booking por cada data+hora.
// Sem sessão: só aceita pedidos com o cabeçalho X-ThePark-Secret igual a WORDPRESS_WEBHOOK_SECRET.

const SITE = { id: '', nome: 'Website' }
const PAGAS = ['processing', 'completed']
const ANULADAS = ['cancelled', 'refunded', 'failed']

type LinhaWoo = { produto_id?: number; nome?: string; quantidade?: number; total?: string | number; iva?: string | number; meta?: Record<string, string> }

const txt = (v: unknown, max = 500) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')
const centimos = (v: unknown) => Math.round(Number(v) * 100) || 0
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
  type Grupo = { data: string; hora: string; oferta: string; nomeOferta: string; pessoas: number; linhas: LinhaWoo[] }
  const grupos: Grupo[] = []
  for (const l of (e.linhas as LinhaWoo[]).slice(0, 100)) {
    if (Number(l.produto_id) === CARTAO_PRESENTE_WOO) continue
    const m = l.meta ?? {}
    const data = dataValida(m['Data pretendida'])
    const hora = horaValida(m['Hora pretendida'])
    if (data && hora) {
      let g = grupos.find(x => x.data === data && x.hora === hora)
      const nomeOferta = txt(m['Experiência / produto'], 150)
      if (!g) {
        g = { data, hora, oferta: ofertaPeloNome(nomeOferta), nomeOferta, pessoas: 0, linhas: [] }
        grupos.push(g)
      }
      g.pessoas = Math.max(g.pessoas, Math.min(10000, Math.max(1, Number(l.quantidade) || 1)))
      g.linhas.push(l)
    } else if (grupos.length) {
      grupos[grupos.length - 1].linhas.push(l)
    }
  }
  if (!grupos.length) return NextResponse.json({ ok: true, ignorada: 'sem reservas' })

  try {
    await ligarBD()
    const c = e.cliente ?? {}
    const nome = txt(c.nome, 80)
    const apelido = txt(c.apelido, 80)
    const email = txt(c.email, 200).toLowerCase()
    const empresa = txt(c.empresa, 200)
    const cliente = await ligarCliente(
      { nome, apelido, email, telefone: txt(c.telefone, 30), idioma: 'pt', tipoCliente: empresa ? 'B2B' : 'B2C', empresa },
      'website',
      SITE,
    )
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
    const codigos = new Set<string>()
    for (const g of grupos) for (const l of g.linhas) {
      const cod = g.linhas[0] === l && g.oferta ? g.oferta : PRODUTOS_WOO[Number(l.produto_id)]
      if (cod) codigos.add(cod)
    }
    const produtos = new Map((await Produto.find({ codigo: { $in: Array.from(codigos) } }).select('codigo').lean()).map((p: any) => [p.codigo, p._id]))

    const resultado: { numero: string; novo: boolean }[] = []
    for (let i = 0; i < grupos.length; i++) {
      const g = grupos[i]
      const ref = `woo-${id}-${i + 1}`
      const linhas = g.linhas.map((l, j) => {
        const total = centimos(l.total)
        const qtd = Math.min(10000, Math.max(1, Number(l.quantidade) || 1))
        const cod = j === 0 && g.oferta ? g.oferta : PRODUTOS_WOO[Number(l.produto_id)]
        const extra = l.meta?.['Extra da reserva']
        return {
          produto: cod ? produtos.get(cod) : undefined,
          nome: txt(j === 0 ? g.nomeOferta || l.nome : extra || l.nome, 150) || 'Produto do site',
          quantidade: qtd,
          precoCentimos: Math.max(0, Math.round(total / qtd)),
          taxaIva: taxa(total, centimos(l.iva)),
          hora: j === 0 ? g.hora : '',
        }
      })
      const totalGrupo = linhas.reduce((s, l) => s + l.precoCentimos * l.quantidade, 0)
      const { tipo, horas } = tipoDaOferta(g.oferta, g.pessoas)
      const menus = linhas.filter((_, j) => /^menu-/.test(PRODUTOS_WOO[Number(g.linhas[j].produto_id)] ?? '')).map(l => `${l.quantidade}x ${l.nome}`)

      const antes: any = await Booking.findOne({ referenciaExterna: ref }).lean()
      if (!antes) {
        if (anulada) continue // encomenda que nunca chegou a ser reserva
        const b = await Booking.create({
          numero: await proximoNumero('BKN', 10),
          estado: paga ? 'booked' : 'provisional',
          tipo, origem: 'website', data: g.data, hora: g.hora, horas, pessoas: g.pessoas,
          descricao: `${g.pessoas}x ${g.nomeOferta || linhas[0].nome}`.slice(0, 500),
          cliente, nomeCliente: [nome, apelido].filter(Boolean).join(' ').slice(0, 160),
          emailCliente: email, telefoneCliente: txt(c.telefone, 30), tipoCliente: empresa ? 'B2B' : 'B2C',
          empresa: empresa ? { nome: empresa, nif: txt(c.nif, 30) } : undefined,
          festa: tipo === 'kids_party' && menus.length ? { comida: menus.join(', ') } : undefined,
          linhas,
          pagamentos: paga && totalGrupo > 0
            ? [{ valorCentimos: totalGrupo, metodo: metodo(txt(e.metodo_pagamento_id, 60)), data: encomenda.pagaEm ?? new Date(), nota: `Site #${encomenda.numero}`, utilizador: SITE }]
            : [],
          mensagens: i === 0 && encomenda.notaCliente
            ? [{ texto: encomenda.notaCliente, tipo: 'cliente', importante: true, data: encomenda.criadaEm ?? new Date(), utilizador: SITE }]
            : [],
          encomenda: { ...encomenda, oferta: g.oferta },
          referenciaExterna: ref,
          criadoPor: SITE,
        })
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
      const jaPago = (antes.pagamentos ?? []).some((p: any) => p.nota === `Site #${encomenda.numero}` && p.valorCentimos > 0)
      if (anulada && antes.estado !== 'cancelled') {
        set.estado = 'cancelled'
        set.dataCancelamento = new Date()
        set.motivoCancelamento = estadoWoo === 'refunded' ? 'Encomenda reembolsada no site' : 'Encomenda cancelada no site'
        alteracoes.push({ campo: 'estado', de: antes.estado, para: 'cancelled' })
        if (estadoWoo === 'refunded' && jaPago) {
          push.pagamentos = { valorCentimos: -totalGrupo, metodo: metodo(txt(e.metodo_pagamento_id, 60)), data: new Date(), nota: `Reembolso site #${encomenda.numero}`, utilizador: SITE }
        }
      } else if (paga && !jaPago) {
        if (antes.estado === 'provisional') {
          set.estado = 'booked'
          alteracoes.push({ campo: 'estado', de: 'provisional', para: 'booked' })
        }
        if (totalGrupo > 0) {
          push.pagamentos = { valorCentimos: totalGrupo, metodo: metodo(txt(e.metodo_pagamento_id, 60)), data: encomenda.pagaEm ?? new Date(), nota: `Site #${encomenda.numero}`, utilizador: SITE }
          alteracoes.push({ campo: 'pagamento', de: null, para: `${(totalGrupo / 100).toFixed(2)} € (site)` })
        }
      }
      await Booking.updateOne({ _id: antes._id }, { $set: set, ...(Object.keys(push).length ? { $push: push } : {}) })
      if (set.estado) {
        const depois: any = await Booking.findById(antes._id).lean()
        const reserva = await sincronizarReserva(depois)
        await Booking.updateOne({ _id: antes._id }, reserva ? { $set: { reservaOperacional: reserva } } : { $unset: { reservaOperacional: 1 } })
      }
      if (alteracoes.length) await registarHistorico('booking', String(antes._id), 'alterado', SITE, alteracoes)
      resultado.push({ numero: antes.numero, novo: false })
    }
    return NextResponse.json({ ok: true, bookings: resultado })
  } catch (err) {
    console.error('Erro ao receber encomenda do site:', err)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
