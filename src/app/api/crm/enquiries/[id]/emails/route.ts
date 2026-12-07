import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import EmailMensagem from '@/models/crm/EmailMensagem'
import Atividade from '@/models/crm/Atividade'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { configEmail, enviarEmail } from '@/lib/crm/email'
import { sincronizarEmails } from '@/lib/crm/sincronizarEmails'
import { assuntoComNumero, MAX_ANEXOS } from '@/lib/crm/templates'
import { quem } from '@/lib/crm/historico'
import { marcarMovimento } from '@/lib/crm/enquiries'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** "a@x.pt, b@y.pt" -> lista válida (no máximo 10), ou null se algum endereço for inválido */
function enderecos(v: unknown): string[] | null {
  const lista = txt(v, 1000).split(/[,;]/).map(s => s.trim()).filter(Boolean)
  return lista.length <= 10 && lista.every(e => EMAIL.test(e)) ? lista : null
}

/** Esta lead e as outras do mesmo cliente: a conversa é toda a mesma. */
async function leadsDoCliente(id: string): Promise<string[]> {
  const lead: any = await Enquiry.findById(id).select('cliente').lean()
  return lead?.cliente ? (await Enquiry.find({ cliente: lead.cliente }).select('_id').lean()).map((l: any) => String(l._id)) : [id]
}

// GET -> conversa de emails desta Enquiry (vai antes à caixa de correio buscar respostas novas)
export async function GET(req: Request, { params }: Ctx) {
  const { erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  const cfg = configEmail()
  let erroSincronizar = false
  try {
    await ligarBD()
    if (cfg) {
      const forcar = new URL(req.url).searchParams.get('atualizar') === '1'
      await sincronizarEmails(forcar).catch(e => {
        console.error('Erro ao sincronizar emails:', e?.message ?? e)
        erroSincronizar = true
      })
    }
    const emails = await EmailMensagem.find({ entidade: 'enquiry', entidadeId: { $in: await leadsDoCliente(params.id) } })
      .sort({ data: 1 })
      .select('-html')
      .lean()
    await EmailMensagem.updateMany({ entidade: 'enquiry', entidadeId: params.id, direcao: 'recebido', lido: false }, { $set: { lido: true } })
    return NextResponse.json({ configurado: !!cfg, de: cfg ? `${cfg.nome} <${cfg.utilizador}>` : '', emails, erroSincronizar })
  } catch (e) {
    console.error('Erro ao ler emails:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}

// POST (formulário) dados = JSON { para, cc, bcc, assunto, corpo, templateId, respondeA }, anexos = ficheiros -> envia o email e guarda-o na conversa
export async function POST(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  if (!configEmail()) return NextResponse.json({ error: 'nao_configurado' }, { status: 503 })

  const form = await req.formData().catch(() => null)
  let b: any = null
  try { b = JSON.parse(String(form?.get('dados'))) } catch {}
  const ficheiros = (form?.getAll('anexos') ?? []).filter((f): f is File => typeof f !== 'string')
  if (ficheiros.reduce((s, f) => s + f.size, 0) > MAX_ANEXOS) return NextResponse.json({ error: 'anexos_grandes' }, { status: 413 })
  const para = enderecos(b?.para)
  const cc = b?.cc ? enderecos(b.cc) : []
  const bcc = b?.bcc ? enderecos(b.bcc) : []
  const assunto = txt(b?.assunto, 300)
  const corpo = txt(b?.corpo, 50000)
  if (!para?.length || !cc || !bcc || !assunto || !corpo) return NextResponse.json({ error: 'email_invalido' }, { status: 400 })

  try {
    await ligarBD()
    const enquiry: any = await Enquiry.findById(params.id).select('numero').lean()
    if (!enquiry) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    // A responder a um email da conversa: mantém a "thread" no email do cliente
    let inReplyTo = ''
    let references: string[] = []
    if (typeof b.respondeA === 'string' && mongoose.Types.ObjectId.isValid(b.respondeA)) {
      const original: any = await EmailMensagem.findOne({ _id: b.respondeA, entidadeId: { $in: await leadsDoCliente(params.id) } }).select('messageId').lean()
      if (original?.messageId) {
        inReplyTo = original.messageId
        references = [original.messageId]
      }
    }

    const assuntoFinal = assuntoComNumero(assunto, enquiry.numero)
    const anexos = await Promise.all(ficheiros.map(async f => ({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type || undefined })))
    const enviado = await enviarEmail({ para: para.join(', '), cc: cc.join(', '), bcc: bcc.join(', '), assunto: assuntoFinal, texto: corpo, inReplyTo, references, anexos })
    const autor = quem(sessao)

    await EmailMensagem.create({
      entidade: 'enquiry',
      entidadeId: params.id,
      direcao: 'enviado',
      de: enviado.de,
      para: para.join(', '),
      cc: cc.join(', '),
      bcc: bcc.join(', '),
      assunto: assuntoFinal,
      texto: corpo,
      html: enviado.html,
      anexos: ficheiros.map(f => ({ nome: f.name.slice(0, 200), tamanho: f.size })),
      messageId: enviado.messageId,
      inReplyTo,
      data: new Date(),
      lido: true,
      utilizador: autor,
      templateId: txt(b.templateId, 50),
    })
    await Atividade.create({ entidade: 'enquiry', entidadeId: params.id, tipo: 'email', assunto: assuntoFinal, concluida: true, utilizador: autor })
    await marcarMovimento(params.id, true)
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e: any) {
    console.error('Erro ao enviar email:', e?.message ?? e)
    return NextResponse.json({ error: 'falha_envio' }, { status: 502 })
  }
}
