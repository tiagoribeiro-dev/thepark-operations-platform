import { NextResponse } from 'next/server'
import EmailTemplate from '@/models/crm/EmailTemplate'
import Enquiry, { TAMBEM_APAGADAS } from '@/models/crm/Enquiry'
import Cliente from '@/models/crm/Cliente'
import CodigoPromo from '@/models/crm/CodigoPromo'
import { opcoesCodigos, aoCalhas, comDesconto } from '@/lib/crm/codigos'
import { DESCONTO_GRUPO } from '@/lib/crm/grupos'
import { ligarBD } from '@/lib/ligarBD'
import { validarEnquiry, tituloEnquiry, ligarCliente } from '@/lib/crm/enquiries'
import { proximoNumero } from '@/lib/crm/numeracao'
import { registarHistorico } from '@/lib/crm/historico'
import { chaveCerta } from '@/lib/crm/segredo'
import { configEmail } from '@/lib/crm/email'
import { enviarEmailDaLead } from '@/lib/crm/emailLead'
import { montarPreReserva } from '@/lib/crm/preReserva'
import { ofertaPeloNome, tipoDaOferta, CARTAO_PRESENTE_WOO } from '@/lib/crm/catalogoSite'

export const dynamic = 'force-dynamic'

// POST /api/integracoes/wordpress/carrinho
// Reserva por concluir: alguém escreveu o email no checkout do site e não pagou. O plugin "The Park CRM" manda-a 1 hora depois.
// Cria uma lead para a equipa e manda ao cliente um email de lembrete (modelo "carrinho", que se muda em Modelos de email).
// Se o desconto do lembrete estiver ligado (página Códigos) e a pessoa aceitou novidades, o email leva um código só dela.
// Sem sessão: só aceita pedidos com o cabeçalho X-ThePark-Secret igual a WORDPRESS_WEBHOOK_SECRET.

const SITE = { id: '', nome: 'Website' }
// Com o carrinho ainda aberto, vai direto ao pagamento; vazio (outro telemóvel ou computador), mostra "Escolher experiência"
const CHECKOUT = 'https://thepark.pt/index.php/finalizar-compra/'
const BOTAO = 'Concluir a reserva'

const MODELO = {
  nome: 'Reserva por concluir (enviado sozinho pelo site)',
  assunto: 'A sua reserva no The Park ficou a meio',
  corpo: `Olá {{nome}},

Começou uma reserva no nosso site, mas o pagamento não chegou a ser feito:

{{reserva}}

Os lugares só ficam garantidos depois de pagar. Se ainda quiser vir, carregue no botão para concluir:

{{botao}}

Se abrir este email noutro telemóvel ou computador, terá de escolher a experiência outra vez.

Se teve algum problema no pagamento ou tem dúvidas, responda a este email ou ligue-nos. Ajudamos com todo o gosto.

Se mudou de ideias, não precisa de fazer nada: não voltamos a enviar este email.

Até breve,
{{remetente}}`,
}

const ESTADOS: Record<string, string> = {
  'checkout-draft': 'não chegou a pagar',
  pending: 'o pagamento ficou por fazer',
  failed: 'o pagamento falhou',
}

type Linha = { produto_id?: number; nome?: string; quantidade?: number; meta?: Record<string, string> }

const txt = (v: unknown, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '')
const qtd = (l: Linha) => Math.min(10000, Math.max(1, Number(l.meta?.['Participantes']) || Number(l.quantidade) || 1)) // Pack Família: 1 linha, 4 pessoas
const dataDe = (l: Linha) => (/^\d{4}-\d{2}-\d{2}$/.test(l.meta?.['Data pretendida'] ?? '') ? l.meta!['Data pretendida'] : '')
const horaDe = (l: Linha) => (/^\d{2}:\d{2}$/.test(l.meta?.['Hora pretendida'] ?? '') ? l.meta!['Hora pretendida'] : '')

/** "- The Break-In, 20/12/2026 às 15:00, 4 pessoas" por cada reserva; extras e cartões como "- 2x Coffee break" */
function resumo(linhas: Linha[], total: number) {
  const r = linhas.map(l => {
    const data = dataDe(l)
    if (!data) return `- ${qtd(l)}x ${txt(l.nome)}`
    const hora = horaDe(l)
    return `- ${txt(l.meta?.['Experiência / produto']) || txt(l.nome)}, ${data.split('-').reverse().join('/')}${hora ? ` às ${hora}` : ''}, ${qtd(l)} ${qtd(l) === 1 ? 'pessoa' : 'pessoas'}`
  })
  if (total > 0) r.push(`Total: ${total.toFixed(2).replace('.', ',')} €`)
  return r.join('\n')
}

/** O parágrafo do desconto para o lembrete, ou '' (interruptor desligado ou a pessoa não aceitou novidades). Cria um código só dela, de uso único, só no site. */
async function descontoDoLembrete(email: string, aceitouAgora: boolean, lead: string) {
  const op = await opcoesCodigos()
  if (!op?.lembrete) return ''
  // Publicidade por email só a quem aceitou: agora no checkout ou antes (e não pediu para não ser contactado, visto antes)
  if (!aceitouAgora && !(await Cliente.exists({ email, aceitaMarketing: true }))) return ''
  const ate = new Date(Date.now() + op.lembreteDias * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' })
  for (let i = 0; i < 3; i++) {
    const codigo = `VOLTA-${aoCalhas(6)}`
    try {
      await CodigoPromo.create({ codigo, emPercentagem: true, valor: op.lembretePercentagem, ate, limite: 1, onde: 'site', lote: 'VOLTA', nota: `Reserva por concluir ${lead}`, criadoPor: SITE })
      return `Para ajudar a decidir, oferecemos-lhe ${op.lembretePercentagem}% de desconto: use o código ${codigo} ao finalizar a compra, até ${ate.split('-').reverse().join('/')}. Só pode ser usado uma vez e não vale para cartões presente.`
    } catch (err: any) {
      if (err?.code !== 11000) throw err // 11000 = já havia um código igual: tenta outro
    }
  }
  return ''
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
  if (!Number.isInteger(id) || id <= 0 || !Array.isArray(e?.linhas) || !e.linhas.length) {
    return NextResponse.json({ error: 'invalido' }, { status: 400 })
  }

  const linhas = (e.linhas as Linha[]).slice(0, 50)
  const total = Math.max(0, Number(e.total) || 0)
  const lista = resumo(linhas, total)
  const primeira = linhas.find(dataDe)
  const pessoas = primeira ? qtd(primeira) : 0
  const tipoEvento = primeira
    ? tipoDaOferta(ofertaPeloNome(txt(primeira.meta?.['Experiência / produto'])), pessoas).tipo
    : linhas.some(l => Number(l.produto_id) === CARTAO_PRESENTE_WOO) ? 'gift_card' : 'other'
  const c = e.cliente ?? {}
  const empresa = txt(c.empresa)

  const v = validarEnquiry({
    nome: txt(c.nome, 80),
    apelido: txt(c.apelido, 80),
    email: txt(c.email),
    telefone: txt(c.telefone, 30),
    tipoCliente: empresa ? 'B2B' : 'B2C',
    empresa,
    origem: 'website',
    comentario: `Reserva por concluir no site (reserva #${txt(e.numero, 30) || id}): ${ESTADOS[txt(e.estado, 30)] ?? 'não chegou a pagar'}.\n${lista}`,
    tipoEvento,
    dataPretendida: primeira ? dataDe(primeira) : '',
    horaPretendida: primeira ? horaDe(primeira) : '',
    pessoas,
    fase: 'new',
  })
  if (!v.dados) return NextResponse.json({ error: v.erro }, { status: 400 })
  const d = v.dados

  try {
    await ligarBD()
    const referenciaExterna = `woo-carrinho-${id}`
    if (await Enquiry.exists({ referenciaExterna, ...TAMBEM_APAGADAS })) return NextResponse.json({ ok: true, duplicado: true })
    const lead = await Enquiry.create({
      ...d,
      numero: await proximoNumero('ENQ', 6),
      titulo: tituloEnquiry(d),
      cliente: await ligarCliente(d, 'website', SITE),
      dataPrimeiroContacto: new Date().toISOString().slice(0, 10),
      responsavel: SITE,
      criadoPor: SITE,
      proveniencia: { formulario: 'Reserva por concluir', pagina: '/index.php/finalizar-compra/' },
      referenciaExterna,
    })
    await registarHistorico('enquiry', String(lead._id), 'criado', SITE)

    // O lembrete ao cliente: se não sair, a lead fica na mesma e diz porquê
    let email = false
    // Quem pediu para não receber marketing não recebe o lembrete
    if (d.email && configEmail() && !(await Cliente.exists({ email: d.email, naoContactar: true }))) {
      try {
        const modelo = await EmailTemplate.findOneAndUpdate(
          { uso: 'carrinho', idioma: 'pt' },
          { $setOnInsert: MODELO },
          { upsert: true, new: true, setDefaultsOnInsert: true },
        ).lean<any>()
        // Um grupo que já tem os 10% e o Pack Família não recebem código: os descontos não se acumulam e o site recusava-o
        const jaTem = !!primeira?.meta?.['Pack'] || (['kids_party', 'teambuilding'].includes(tipoEvento) && pessoas >= DESCONTO_GRUPO)
        const desconto = jaTem ? '' : await descontoDoLembrete(d.email, txt(e.novidades, 5) === '1', lead.numero)
        const corpo = comDesconto(modelo.corpo, desconto).replace(/\{\{\s*reserva\s*\}\}/g, lista)
        const m = montarPreReserva({ ...modelo, corpo }, lead.toObject(), CHECKOUT, BOTAO)
        await enviarEmailDaLead(lead, SITE, { ...m, para: d.email, templateId: String(modelo._id) })
        email = true
      } catch (err: any) {
        console.error('Lembrete da reserva por concluir não saiu:', err)
        await Enquiry.updateOne({ _id: lead._id }, { $set: { notas: `O email de lembrete não saiu: ${String(err?.message ?? err).slice(0, 300)}` } })
      }
    }
    return NextResponse.json({ ok: true, numero: lead.numero, email }, { status: 201 })
  } catch (err: any) {
    if (err?.code === 11000) return NextResponse.json({ ok: true, duplicado: true })
    console.error('Erro ao receber reserva por concluir:', err)
    return NextResponse.json({ error: 'Erro ao guardar' }, { status: 500 })
  }
}
