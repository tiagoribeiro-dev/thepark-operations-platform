import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import EmailMensagem from '@/models/crm/EmailMensagem'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { configEmail } from '@/lib/crm/email'
import { enviarEmailDaLead } from '@/lib/crm/emailLead'
import { sincronizarEmails } from '@/lib/crm/sincronizarEmails'
import { MAX_ANEXOS, MAX_HTML, paginaHtml } from '@/lib/crm/templates'
import { quem } from '@/lib/crm/historico'
import { leadsVisiveis, podeVerLead } from '@/lib/crm/acessoLeads'
import type { Session } from 'next-auth'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** "a@x.pt, b@y.pt" -> lista válida (no máximo 10), ou null se algum endereço for inválido */
function enderecos(v: unknown): string[] | null {
  const lista = txt(v, 1000).split(/[,;]/).map(s => s.trim()).filter(Boolean)
  return lista.length <= 10 && lista.every(e => EMAIL.test(e)) ? lista : null
}

/** Esta lead e as outras do mesmo cliente (as que a pessoa pode ver): a conversa é toda a mesma. */
async function leadsDoCliente(id: string, sessao: Session): Promise<string[]> {
  const lead: any = await Enquiry.findById(id).select('cliente').lean()
  return lead?.cliente ? (await Enquiry.find({ cliente: lead.cliente, ...(await leadsVisiveis(sessao)) }).select('_id').lean()).map((l: any) => String(l._id)) : [id]
}

// GET -> conversa de emails desta Enquiry (vai antes à caixa de correio buscar respostas novas)
export async function GET(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  const cfg = configEmail()
  let erroSincronizar = false
  try {
    await ligarBD()
    if (!(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    if (cfg) {
      const forcar = new URL(req.url).searchParams.get('atualizar') === '1'
      await sincronizarEmails(forcar).catch(e => {
        console.error('Erro ao sincronizar emails:', e?.message ?? e)
        erroSincronizar = true
      })
    }
    const emails = await EmailMensagem.find({ entidade: 'enquiry', entidadeId: { $in: await leadsDoCliente(params.id, sessao) } })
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

// POST (formulário) dados = JSON { para, cc, bcc, assunto, corpo, html, templateId, respondeA } (html só nos modelos com imagens), anexos = ficheiros -> envia o email e guarda-o na conversa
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
  const html = typeof b?.html === 'string' ? b.html : ''
  if (!para?.length || !cc || !bcc || !assunto || !corpo || html.length > MAX_HTML) return NextResponse.json({ error: 'email_invalido' }, { status: 400 })

  try {
    await ligarBD()
    const enquiry: any = await Enquiry.findById(params.id).select('numero').lean()
    if (!enquiry || !(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

    // A responder a um email da conversa: mantém a "thread" no email do cliente
    let inReplyTo = ''
    let references: string[] = []
    if (typeof b.respondeA === 'string' && mongoose.Types.ObjectId.isValid(b.respondeA)) {
      const original: any = await EmailMensagem.findOne({ _id: b.respondeA, entidadeId: { $in: await leadsDoCliente(params.id, sessao) } }).select('messageId').lean()
      if (original?.messageId) {
        inReplyTo = original.messageId
        references = [original.messageId]
      }
    }

    const anexos = await Promise.all(ficheiros.map(async f => ({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type || undefined })))
    await enviarEmailDaLead(enquiry, quem(sessao), { para: para.join(', '), cc: cc.join(', '), bcc: bcc.join(', '), assunto, texto: corpo, html: html ? paginaHtml(html) : undefined, inReplyTo, references, anexos, templateId: txt(b.templateId, 50) })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e: any) {
    console.error('Erro ao enviar email:', e?.message ?? e)
    return NextResponse.json({ error: 'falha_envio' }, { status: 502 })
  }
}
