import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import Enquiry from '@/models/crm/Enquiry'
import EmailMensagem from '@/models/crm/EmailMensagem'
import { ligarBD } from '@/lib/ligarBD'
import { exigirQuadrado } from '@/lib/permissoesServidor'
import { anexosDoOriginal, configEmail, enderecos } from '@/lib/crm/email'
import { enviarEmailDaLead } from '@/lib/crm/emailLead'
import { sincronizarEmails } from '@/lib/crm/sincronizarEmails'
import { MAX_ANEXOS, MAX_HTML, paginaHtml } from '@/lib/crm/templates'
import { quem } from '@/lib/crm/historico'
import { leadsVisiveis, podeMexerNaLead, podeVerLead } from '@/lib/crm/acessoLeads'
import type { Session } from 'next-auth'

export const dynamic = 'force-dynamic'

type Ctx = { params: { id: string } }
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const MAX_ORIGINAIS = 20 * 1024 * 1024 // anexos de um email reencaminhado (não passam pela Vercel: vêm da caixa)

/** Esta lead e as outras do mesmo cliente (as que a pessoa pode ver): a conversa é toda a mesma. */
async function leadsDoCliente(id: string, sessao: Session): Promise<string[]> {
  const lead: any = await Enquiry.findById(id).select('cliente').lean()
  return lead?.cliente ? (await Enquiry.find({ cliente: lead.cliente, ...(await leadsVisiveis(sessao)) }).select('_id').lean()).map((l: any) => String(l._id)) : [id]
}

/** Um email da conversa desta lead (ou de outra do mesmo cliente) e os anexos que ele tem na caixa de correio; null se já lá não estiver. */
async function anexosDe(emailId: unknown, id: string, sessao: Session) {
  if (typeof emailId !== 'string' || !mongoose.Types.ObjectId.isValid(emailId)) return null
  const original: any = await EmailMensagem.findOne({ _id: emailId, entidadeId: { $in: await leadsDoCliente(id, sessao) } }).select('messageId direcao').lean()
  return original?.messageId ? anexosDoOriginal(original.messageId, original.direcao) : null
}

// GET -> conversa de emails desta Enquiry (vai antes à caixa de correio buscar respostas novas)
// GET ?anexos=<email> -> [{ nome, tamanho }] os anexos desse email, para o reencaminhar
export async function GET(req: Request, { params }: Ctx) {
  const { sessao, erro } = await exigirQuadrado('crm')
  if (erro) return erro
  if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

  const cfg = configEmail()
  let erroSincronizar = false
  try {
    await ligarBD()
    if (!(await podeVerLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
    const deQual = new URL(req.url).searchParams.get('anexos')
    if (deQual) {
      if (!cfg) return NextResponse.json({ error: 'nao_configurado' }, { status: 503 })
      const anexos = await anexosDe(deQual, params.id, sessao)
      if (!anexos) return NextResponse.json({ error: 'original_nao_encontrado' }, { status: 404 })
      return NextResponse.json(anexos.map(a => ({ nome: a.filename, tamanho: a.content.length })))
    }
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

// POST (formulário) dados = JSON { para, cc, bcc, assunto, corpo, html, templateId, respondeA, reencaminha, manter } (html só nos modelos com imagens), anexos = ficheiros -> envia o email e guarda-o na conversa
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
    if (!enquiry || !(await podeMexerNaLead(sessao, params.id))) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })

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

    // A reencaminhar: os anexos do original que a pessoa deixou ficar vêm da caixa de correio
    const manter: string[] = Array.isArray(b.manter) ? b.manter.filter((n: unknown) => typeof n === 'string').slice(0, 30) : []
    const originais = manter.length ? ((await anexosDe(b.reencaminha, params.id, sessao)) ?? []).filter(a => manter.includes(a.filename)) : []
    if (originais.length < manter.length) return NextResponse.json({ error: 'anexos_original' }, { status: 502 })
    if (originais.reduce((t, a) => t + a.content.length, 0) > MAX_ORIGINAIS) return NextResponse.json({ error: 'anexos_grandes' }, { status: 413 })

    const anexos = [...originais, ...(await Promise.all(ficheiros.map(async f => ({ filename: f.name, content: Buffer.from(await f.arrayBuffer()), contentType: f.type || undefined }))))]
    await enviarEmailDaLead(enquiry, quem(sessao), { para: para.join(', '), cc: cc.join(', '), bcc: bcc.join(', '), assunto, texto: corpo, html: html ? paginaHtml(html) : undefined, inReplyTo, references, anexos, templateId: txt(b.templateId, 50) })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (e: any) {
    console.error('Erro ao enviar email:', e?.message ?? e)
    return NextResponse.json({ error: 'falha_envio' }, { status: 502 })
  }
}
