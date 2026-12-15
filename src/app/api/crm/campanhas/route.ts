import { NextResponse } from 'next/server'
import Campanha from '@/models/crm/Campanha'
import { TIPOS_BOOKING } from '@/models/crm/Booking'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { clientesDoGrupo, contas, emailDaCampanha, type Grupo } from '@/lib/crm/campanhas'
import { enviarEmail } from '@/lib/crm/email'
import { origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'

const DIA = /^\d{4}-\d{2}-\d{2}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function lerGrupo(g: any): Grupo | null {
  const grupo = { tipoReserva: txt(g?.tipoReserva, 20), de: txt(g?.de, 10), ate: txt(g?.ate, 10), idioma: txt(g?.idioma, 2) }
  if (grupo.tipoReserva && !(TIPOS_BOOKING as readonly string[]).includes(grupo.tipoReserva)) return null
  if ((grupo.de && !DIA.test(grupo.de)) || (grupo.ate && !DIA.test(grupo.ate))) return null
  if (grupo.idioma && !['pt', 'en', 'es', 'fr', 'nl'].includes(grupo.idioma)) return null
  return grupo
}

// GET -> as últimas campanhas, com quantos já receberam
export async function GET() {
  const { erro } = await exigirQuadrado('marketing')
  if (erro) return erro
  await ligarBD()
  const l: any[] = await Campanha.find().sort({ createdAt: -1 }).limit(50).select('nome assunto grupo criadoPor createdAt destinatarios.enviadoEm destinatarios.erro').lean()
  return NextResponse.json(l.map(({ destinatarios, ...c }) => ({ ...c, ...contas(destinatarios) })))
}

// POST { acao: 'ver', grupo } -> quantos e alguns nomes
//      { acao: 'teste', para, assunto, texto, grupo } -> um email só para esse endereço
//      { acao: 'criar', nome, assunto, texto, grupo } -> cria a campanha (o envio é em /[id]/enviar)
export async function POST(req: Request) {
  const { sessao, erro } = await exigirQuadrado('marketing')
  if (erro) return erro
  const b = await req.json().catch(() => ({}))
  const grupo = lerGrupo(b.grupo)
  if (!grupo) return NextResponse.json({ error: 'grupo' }, { status: 400 })
  await ligarBD()
  if (b.acao === 'ver') {
    const l = await clientesDoGrupo(grupo)
    return NextResponse.json({ total: l.length, nomes: l.slice(0, 8).map(d => `${d.nome} ${d.apelido ?? ''}`.trim()) })
  }
  const assunto = txt(b.assunto, 300)
  const texto = txt(b.texto, 20000)
  if (!assunto || !texto) return NextResponse.json({ error: 'texto' }, { status: 400 })
  if (b.acao === 'teste') {
    const para = txt(b.para, 200).toLowerCase()
    if (!EMAIL.test(para)) return NextResponse.json({ error: 'email' }, { status: 400 })
    const nome = String(sessao.user.name ?? '').split(/\s+/)[0] || 'Teste'
    // O link «deixar de receber» do teste não é de nenhum cliente
    const m = emailDaCampanha({ assunto, texto, grupo }, { cliente: '0'.repeat(24), email: para, nome }, origemDoSite(req))
    try {
      await enviarEmail({ para, ...m, assunto: `[Teste] ${m.assunto}`, semCopia: true })
    } catch (e: any) {
      console.error('Erro no teste da campanha:', e)
      return NextResponse.json({ error: 'envio' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  }
  if (b.acao !== 'criar') return NextResponse.json({ error: 'acao' }, { status: 400 })
  const nome = txt(b.nome, 120)
  if (!nome) return NextResponse.json({ error: 'nome' }, { status: 400 })
  const destinatarios = await clientesDoGrupo(grupo)
  if (!destinatarios.length) return NextResponse.json({ error: 'ninguem' }, { status: 400 })
  const c = await Campanha.create({ nome, assunto, texto, grupo, destinatarios, criadoPor: { id: sessao.user.id, nome: sessao.user.name } })
  return NextResponse.json({ id: String(c._id), total: destinatarios.length })
}
