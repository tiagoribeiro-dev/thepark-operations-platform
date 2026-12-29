import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Booking from '@/models/crm/Booking'
import CaixaDia from '@/models/crm/CaixaDia'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { eGestor } from '@/lib/permissoes'
import { diferencas, quem, registarHistorico } from '@/lib/crm/historico'
import { contasDaCaixa, pontoDeCaixa, type PagamentoCaixa } from '@/lib/crm/caixa'
import { documentosEntre, eVoucher, faturas, porFaturar, temChave } from '@/lib/crm/faturacao'
import { eFatura, semEspacos } from '@/lib/crm/documentos'
import { eEmissao } from '@/lib/crm/regras'
import { diaLisboa } from '@/lib/crm/estatisticas'
import { imprimirTexto } from '@/lib/crm/impressao'

export const dynamic = 'force-dynamic'

const falha = (error: string, status: number, mais = {}) => NextResponse.json({ error, ...mais }, { status })
const MAX = 10_000_000
/** Um valor em cêntimos vindo do browser: inteiro e entre os limites; senão null. */
const lerCentimos = (v: unknown, min = 0) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= MAX ? v : null)
const lerTexto = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 300) : '')

const reservasPagas = (desde: Date) => Booking.find({ 'pagamentos.data': { $gte: desde } }).lean<any[]>()
const pagamentosDesde = async (desde: Date): Promise<PagamentoCaixa[]> =>
  (await reservasPagas(desde)).flatMap(b => b.pagamentos).filter(p => +p.data >= +desde && !eEmissao(p)).map(p => ({ metodo: p.metodo, valorCentimos: p.valorCentimos, data: p.data }))

/** Meia-noite de hoje em Lisboa (para a primeira caixa de todas, que não tem uma anterior). */
const inicioDeHoje = () => {
  const agora = new Date(), [h, m, s] = agora.toLocaleTimeString('en-GB', { timeZone: 'Europe/Lisbon' }).split(':').map(Number)
  return new Date(Math.floor(+agora / 1000) * 1000 - (h * 3600 + m * 60 + s) * 1000)
}
const ultimaFechada = () => CaixaDia.findOne({ fechadaEm: { $exists: true } }).sort({ fechadaEm: -1 }).lean<any>()

// GET -> { atual (a que está aberta), pagamentos, desde, fechos (os gestores veem todos; os outros só o último) }
// GET ?avisos=1 -> o que pode fazer com que não bata certo: { diretas: { n, centimos }, semFatura: [{ _id, numero }] }
export async function GET(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  try {
    await ligarBD()
    const [atual, ultima] = await Promise.all([CaixaDia.findOne({ aberta: true }).lean<any>(), ultimaFechada()])
    const desde: Date = atual?.desde ?? ultima?.fechadaEm ?? inicioDeHoje()
    if (new URL(req.url).searchParams.has('avisos')) {
      const [bs, docs] = await Promise.all([
        Booking.find({ $or: [{ 'pagamentos.data': { $gte: desde } }, { updatedAt: { $gte: desde } }] }).lean<any[]>(),
        temChave() ? documentosEntre(diaLisboa(desde), diaLisboa(new Date())).catch(e => { console.error('Caixa sem o Cloudware:', e?.message ?? e); return [] }) : [],
      ])
      const daReserva = (b: any): string[] => [...faturas(b).map(f => f.numero), ...(b.documentos ?? []), ...b.pagamentos.map((p: any) => p.fatura)].filter(Boolean).map(semEspacos)
      const doOffice = new Set(bs.flatMap(daReserva))
      const inicio = new Date(desde).toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' })
      const diretas = docs.filter(d => d.status !== 'A' && eFatura(d.number) && d.local_time >= inicio && !doOffice.has(semEspacos(d.number)))
      return NextResponse.json({
        diretas: { n: diretas.length, centimos: diretas.reduce((s, d) => s + Math.round(Number(d.amount_gross) * 100), 0) },
        semFatura: bs
          .filter(b => !daReserva(b).some(eFatura) && porFaturar(b).pagamentos.some(p => +p.data >= +desde && p.valorCentimos > 0 && !eVoucher(p)))
          .map(b => ({ _id: String(b._id), numero: b.numero })),
      })
    }
    const [pagamentos, fechos] = await Promise.all([
      pagamentosDesde(desde),
      eGestor(sessao.user.role) ? CaixaDia.find({ fechadaEm: { $exists: true } }).sort({ fechadaEm: -1 }).limit(62).lean() : ultima ? [ultima] : [],
    ])
    return NextResponse.json({ atual, pagamentos, desde, fechos })
  } catch (e) {
    console.error('Erro ao ler a caixa:', e)
    return falha('Erro', 500)
  }
}

// POST { acao: 'abrir', trocoCentimos }
//      { acao: 'mexer', centimos, motivo }                       dinheiro que saiu (negativo) ou entrou, sem ser de vendas
//      { acao: 'fechar', esperadoCentimos, contadoCentimos, ficaCentimos, terminalCentimos?, motivo }
//      { acao: 'corrigir', id, trocoCentimos, contadoCentimos, ficaCentimos, terminalCentimos?, motivo }   só gestores
//      { acao: 'imprimir', id, impressora }                       ponto de caixa -> { impressora: se está ligada }
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('bookings')
  if (erro) return erro
  const b = await req.json().catch(() => null)
  const eu = quem(sessao)
  const terminal = b?.terminalCentimos === undefined || b?.terminalCentimos === null ? undefined : lerCentimos(b.terminalCentimos)
  const motivo = lerTexto(b?.motivo)
  try {
    await ligarBD()
    if (b?.acao === 'abrir') {
      const trocoCentimos = lerCentimos(b.trocoCentimos)
      if (trocoCentimos === null) return falha('invalido', 400)
      await CaixaDia.init() // o índice que não deixa abrir duas tem de existir antes da primeira
      const c = await CaixaDia.create({ aberta: true, abertaEm: new Date(), abertaPor: eu, desde: (await ultimaFechada())?.fechadaEm ?? inicioDeHoje(), trocoCentimos })
      await registarHistorico('caixa', String(c._id), 'criado', eu)
      return NextResponse.json({ ok: true }, { status: 201 })
    }

    if (b?.acao === 'mexer') {
      const centimos = lerCentimos(b.centimos, -MAX)
      if (!centimos || !motivo) return falha('invalido', 400)
      const r = await CaixaDia.updateOne({ aberta: true }, { $push: { movimentos: { centimos, motivo, data: new Date(), utilizador: eu } } })
      return r.matchedCount ? NextResponse.json({ ok: true }) : falha('fechada', 409)
    }

    if (b?.acao === 'fechar' || b?.acao === 'corrigir') {
      const corrigir = b.acao === 'corrigir'
      if (corrigir && !eGestor(sessao.user.role)) return falha('gestor', 403)
      const contado = lerCentimos(b.contadoCentimos), fica = lerCentimos(b.ficaCentimos), troco = corrigir ? lerCentimos(b.trocoCentimos) : 0
      if (contado === null || fica === null || troco === null || terminal === null || fica > contado || (corrigir && !mongoose.isValidObjectId(b.id))) return falha('invalido', 400)
      const c = await CaixaDia.findOne(corrigir ? { _id: b.id, fechadaEm: { $exists: true } } : { aberta: true }).lean<any>()
      if (!c) return falha('fechada', 409)
      const fechadaEm = c.fechadaEm ?? new Date()
      const pagamentos: PagamentoCaixa[] = corrigir ? c.pagamentos ?? [] : (await pagamentosDesde(c.desde)).filter(p => +new Date(p.data) <= +fechadaEm)
      const trocoCentimos = corrigir ? troco : c.trocoCentimos
      const { esperado } = contasDaCaixa({ ...c, fechadaEm, trocoCentimos }, pagamentos)
      // Entrou um pagamento enquanto se contava: a pessoa tem de ver a conta nova antes de fechar
      if (!corrigir && b.esperadoCentimos !== esperado) return falha('mudou', 409)
      if (contado !== esperado && !motivo) return falha('motivo', 400)
      const novo = { trocoCentimos, contadoCentimos: contado, ficaCentimos: fica, motivo, ...(terminal === undefined ? {} : { terminalCentimos: terminal }) }
      const r = await CaixaDia.updateOne(
        { _id: c._id, updatedAt: c.updatedAt },
        {
          $set: { ...novo, ...(corrigir ? { corrigida: { por: eu, em: new Date() } } : { fechadaEm, fechadaPor: eu, pagamentos }) },
          $unset: { ...(corrigir ? {} : { aberta: 1 }), ...(terminal === undefined ? { terminalCentimos: 1 } : {}) },
        },
      )
      if (!r.matchedCount) return falha('mudou', 409)
      const antes = Object.fromEntries(['trocoCentimos', 'contadoCentimos', 'ficaCentimos', 'terminalCentimos', 'motivo'].map(k => [k, c[k]]))
      await registarHistorico('caixa', String(c._id), 'alterado', eu, diferencas(antes, novo))
      return NextResponse.json({ ok: true, id: String(c._id) })
    }

    if (b?.acao === 'imprimir') {
      const c = mongoose.isValidObjectId(b.id) ? await CaixaDia.findById(b.id).lean<any>() : null
      if (!c) return falha('nao_encontrado', 404)
      return NextResponse.json({ impressora: await imprimirTexto('PONTO DE CAIXA', pontoDeCaixa(c, c.pagamentos ?? (await pagamentosDesde(c.desde))), b.impressora) })
    }
    return falha('invalido', 400)
  } catch (e: any) {
    if (e?.code === 11000) return falha('ja_aberta', 409)
    console.error('Erro na caixa:', e)
    return falha('Erro', 500)
  }
}
