import { NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'
import Enquiry, { TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import { ligarBD } from '@/lib/ligarBD'
import { validarEnquiry, tituloEnquiry, ligarCliente, origemDoEndereco } from '@/lib/crm/enquiries'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico } from '@/lib/crm/historico'
import { chaveCerta } from '@/lib/crm/segredo'
import { enviarEmailDaLead } from '@/lib/crm/emailLead'

export const dynamic = 'force-dynamic'

// POST /api/integracoes/wordpress/formulario
// Recebe os formulários do Fluent Forms (plugin "The Park CRM" no WordPress) e cria uma Enquiry.
// Sem sessão: só aceita pedidos com o cabeçalho X-ThePark-Secret igual a WORDPRESS_WEBHOOK_SECRET.

const SITE = { id: '', nome: 'Website' }

// Formulários do site que geram Enquiries, e o nome (em português) de cada campo para o comentário
const FORMULARIOS: Record<number, { nome: string; rotulos: Record<string, string> }> = {
  3: {
    nome: 'Contactos do website',
    rotulos: { nome: 'Nome', apelido: 'Apelido', email: 'Email', telefone: 'Telefone', assunto: 'Assunto', message: 'Mensagem' },
  },
  4: {
    nome: 'Empresas, eventos e escolas',
    rotulos: {
      nome: 'Nome', apelido: 'Apelido', email: 'Email', telefone: 'Telefone', organizacao: 'Empresa ou instituição', categoria: 'Tipo de evento',
      data_pretendida: 'Data pretendida', participantes: 'Nº Participantes', message: 'Mensagem',
    },
  },
}

// Assunto / tipo de evento escrito no site -> tipo de evento do CRM
function tipoEvento(texto: string): string {
  const t = texto.toLowerCase()
  if (t.includes('anivers')) return 'kids_party'
  if (t.includes('team')) return 'teambuilding'
  if (t.includes('escola') || t.includes('colégio') || t.includes('atl') || t.includes('visita')) return 'school'
  if (t.includes('sala')) return 'room_rental'
  if (t.includes('presente') || t.includes('gift')) return 'gift_card'
  if (t.includes('experi')) return 'experience'
  return texto ? 'other' : ''
}

// "22/12/2026", "22-12-2026" ou "2026-12-22" -> "2026-12-22"
function data(texto: string): string {
  const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const pt = texto.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
  return pt ? `${pt[3]}-${pt[2].padStart(2, '0')}-${pt[1].padStart(2, '0')}` : ''
}

// Resposta automática a quem preencheu (o site trata o visitante por "tu")
const recebemos = (nome: string) => `Olá ${nome},

Obrigado pelo teu contacto. Recebemos o teu pedido e a nossa equipa já está a tratar dele. Respondemos-te o mais depressa possível.

Se quiseres acrescentar alguma coisa, basta responder a este email.

Este email não confirma nenhuma reserva.

Até breve,
Equipa The Park VR Porto`

const txt = (v: unknown, max = 2000) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')

export async function POST(req: Request) {
  if (!process.env.WORDPRESS_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Integração não configurada' }, { status: 503 })
  }
  if (!chaveCerta(req.headers.get('x-thepark-secret'), process.env.WORDPRESS_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const b = await req.json().catch(() => null)
  const formId = Number(b?.form_id)
  const entryId = Number(b?.entry_id)
  const config = FORMULARIOS[formId]
  if (!config || !b?.campos || typeof b.campos !== 'object') {
    return NextResponse.json({ error: 'Formulário desconhecido' }, { status: 400 })
  }

  // O Fluent Forms guarda o nome como names[first_name] e names[last_name].
  // Sem apelido (formulário antigo, com "Nome completo"): a primeira palavra é o nome e o resto o apelido.
  const c = b.campos
  const escrito = txt(c.names?.first_name ?? c.names ?? c.nome, 160)
  const apelido = txt(c.names?.last_name, 160)
  const [primeira, ...resto] = escrito.split(/\s+/)
  const campos: Record<string, string> = {
    nome: apelido ? escrito : primeira,
    apelido: apelido || resto.join(' '),
    email: txt(c.email, 200),
    telefone: txt(c.telefone, 30),
    assunto: txt(c.assunto, 200),
    organizacao: txt(c.organizacao, 200),
    categoria: txt(c.categoria, 200),
    data_pretendida: txt(c.data_pretendida, 50),
    participantes: txt(c.participantes, 20),
    message: txt(c.message, 5000),
  }
  // Team building com mais de 40 pessoas: vem dos Contactos, com o nº de pessoas, a empresa e a data escritos na mensagem
  for (const [campo, rotulo] of [['participantes', 'Número de pessoas'], ['organizacao', 'Empresa'], ['data_pretendida', 'Data pretendida']]) {
    campos[campo] ||= campos.message.match(new RegExp(`^${rotulo}:[ \\t]*(.+)$`, 'm'))?.[1].trim().slice(0, 200) ?? ''
  }

  // Comentário como no Salesforce: "Rótulo: valor" por linha
  const comentario = [
    `Formulário: ${config.nome}`,
    ...Object.entries(config.rotulos).filter(([k]) => campos[k]).map(([k, r]) => `${r}: ${campos[k]}`),
  ].join('\n')

  // Endereço da página onde preencheu (com utm_source, fbclid, gclid...): diz de que anúncio veio
  const pagina = txt(b.pagina, 1000)
  const { origem, campanha } = origemDoEndereco(pagina)

  const v = validarEnquiry({
    nome: campos.nome || '?',
    apelido: campos.apelido,
    email: campos.email,
    telefone: campos.telefone,
    tipoCliente: campos.organizacao ? 'B2B' : 'B2C',
    empresa: campos.organizacao,
    origem,
    comentario,
    tipoEvento: tipoEvento(campos.categoria || campos.assunto),
    dataPretendida: data(campos.data_pretendida),
    pessoas: parseInt(campos.participantes) || 0,
    fase: 'new',
  })
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  const d = v.dados

  try {
    await ligarBD()
    const referenciaExterna = Number.isFinite(entryId) && entryId > 0 ? `fluentform-${formId}-${entryId}` : undefined
    if (referenciaExterna && (await Enquiry.exists({ referenciaExterna, ...TAMBEM_APAGADAS }))) {
      return NextResponse.json({ ok: true, duplicado: true })
    }
    const enquiry = await Enquiry.create({
      ...d,
      numero: await proximoNumero('ENQ', 6),
      titulo: tituloEnquiry(d),
      cliente: await ligarCliente(d, 'website', SITE),
      dataPrimeiroContacto: new Date().toISOString().slice(0, 10),
      responsavel: SITE,
      criadoPor: SITE,
      proveniencia: { formulario: config.nome, pagina: pagina.split('?')[0].slice(0, 300), campanha },
      referenciaExterna,
    })
    await registarHistorico('enquiry', String(enquiry._id), 'criado', SITE)
    // Depois de responder ao site: o email fica na conversa da lead e a resposta do cliente também lá chega (vai com o nº ENQ)
    if (d.email) {
      waitUntil(enviarEmailDaLead(enquiry, SITE, { para: d.email, assunto: 'Recebemos o teu pedido - The Park VR Porto', texto: recebemos(d.nome) }, { contacto: false })
        .catch(e => console.error('Lead criada, mas o email ao cliente falhou:', e?.message ?? e)))
    }
    return NextResponse.json({ ok: true, numero: enquiry.numero }, { status: 201 })
  } catch (e: any) {
    if (e?.code === 11000) return NextResponse.json({ ok: true, duplicado: true })
    console.error('Erro ao receber formulário do WordPress:', e)
    return NextResponse.json({ error: 'Erro ao guardar' }, { status: 500 })
  }
}
