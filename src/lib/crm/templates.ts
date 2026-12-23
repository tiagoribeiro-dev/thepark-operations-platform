// Campos que se podem usar nos templates de email (partilhado entre o browser e o servidor).
import { hhmm, minutos } from './campos'

export const CAMPOS_TEMPLATE: { campo: string; descricao: string }[] = [
  { campo: 'nome', descricao: 'Primeiro nome / First name' },
  { campo: 'apelido', descricao: 'Último nome / Last name' },
  { campo: 'email', descricao: 'Email' },
  { campo: 'telefone', descricao: 'Telefone / Phone' },
  { campo: 'empresa', descricao: 'Empresa / Company' },
  { campo: 'aniversario', descricao: 'Data de aniversário / Birthday (dd/mm)' },
  { campo: 'numero', descricao: 'Nº da lead / Lead number (ENQ-…)' },
  { campo: 'data', descricao: 'Data da experiência / Play date (dd/mm/aaaa)' },
  { campo: 'hora', descricao: 'Hora da experiência / Play time' },
  { campo: 'pessoas', descricao: 'Nº de pessoas / People' },
  { campo: 'pacote', descricao: 'Pacote / Package' },
  { campo: 'codigo', descricao: 'Código de desconto / Discount code' },
  { campo: 'giftcard', descricao: 'Cartão presente / Gift card' },
  { campo: 'horario', descricao: 'Horas bloqueadas, ex. 15:00–17:00 / Held time' },
  { campo: 'dias', descricao: 'Quantos dias as horas ficam bloqueadas / How long the hold lasts' },
  { campo: 'prazo', descricao: 'Até quando as horas estão bloqueadas / Hold ends (dd/mm hh:mm)' },
  { campo: 'responsavel', descricao: 'Quem trata da lead / Owner' },
  { campo: 'remetente', descricao: 'Assinatura: Equipa The Park e o nome de quem envia / Sign-off with the sender’s name' },
]

type DadosEnquiry = {
  nome?: string; apelido?: string; numero?: string; dataPretendida?: string; horaPretendida?: string
  pessoas?: number; empresa?: string; pacote?: string; responsavel?: { nome?: string }; email?: string; telefone?: string
  dataNascimento?: string; voucher?: string; giftcard?: string; idioma?: string
  bloqueio?: { ate?: string | Date; dias?: number; hora?: string; minutos?: number }
  remetente?: string // nome da conta que envia
}

export const escapar = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Texto simples -> HTML (mantém parágrafos e quebras de linha). */
export const textoParaHtml = (texto: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${escapar(texto).replace(/\r?\n/g, '<br>')}</div>`

// As contas têm nomes sem acentos ("Ines") e as estatísticas juntam as pessoas por esse nome: não se muda a conta, corrige-se só o que vai no email.
// shortcut: só os nomes desta lista; se faltar algum, acrescenta-se aqui
const COM_ACENTO = new Map(('Inês José Luís João André António Sérgio Mário Márcio Márcia Mónica Ângela Bárbara Fábio Flávio Flávia Gonçalo Cátia Cláudia Cláudio Débora Hélio Júlio Júlia Lídia Lúcia Natália Patrícia '
  + 'Rogério Sónia Tânia Tomás Vânia Verónica Vitória César Letícia Cecília Simão Sebastião Estêvão Inácio Guimarães Osório Magalhães Simões Araújo Conceição Gonçalves Galvão Brandão Falcão Lourenço Mendonça Nóbrega Sá')
  .split(' ').map(n => [n.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), n]))
export const comAcentos = (nome: string) => nome.split(' ').map(p => COM_ACENTO.get(p) ?? p).join(' ')

/** O fim dos emails: a equipa e, por baixo, quem o envia (os que saem sozinhos não levam nome). */
export const assinatura = (nome?: string, idioma = 'pt') => [idioma === 'pt' ? 'Equipa The Park' : 'The Park Team', comAcentos(nome ?? '')].filter(Boolean).join('\n')

/** Troca {{campo}} pelos dados da Enquiry. Campos desconhecidos ficam como estão. html = o texto é HTML (o que o cliente escreveu não pode virar código). */
export function preencherTemplate(texto: string, e: DadosEnquiry, html = false): string {
  const { hora = e.horaPretendida ?? '', minutos: dura, dias, ate } = e.bloqueio ?? {}
  const [dia, plural] = e.idioma && e.idioma !== 'pt' ? ['day', 'days'] : ['dia', 'dias']
  const valores: Record<string, string> = {
    nome: e.nome ?? '',
    apelido: e.apelido ?? '',
    numero: e.numero ?? '',
    data: e.dataPretendida ? e.dataPretendida.split('-').reverse().join('/') : '',
    hora: e.horaPretendida ?? '',
    pessoas: e.pessoas ? String(e.pessoas) : '',
    empresa: e.empresa ?? '',
    pacote: e.pacote ?? '',
    responsavel: comAcentos(e.responsavel?.nome ?? ''),
    remetente: assinatura(e.remetente, e.idioma || 'pt'),
    email: e.email ?? '',
    telefone: e.telefone ?? '',
    aniversario: e.dataNascimento ? e.dataNascimento.split('-').slice(1).reverse().join('/') : '',
    codigo: e.voucher ?? '',
    giftcard: e.giftcard ?? '',
    horario: hora && dura ? `${hora}–${hhmm(minutos(hora) + dura)}` : hora,
    dias: dias ? `${dias} ${dias === 1 ? dia : plural}` : '',
    prazo: ate ? new Date(ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }) : '',
  }
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (todo, campo) => (campo in valores ? (html ? escapar(valores[campo]).replace(/\n/g, '<br>') : valores[campo]) : todo))
}

/** Onde estão as imagens dos emails: só as deste endereço vão dentro do email (ver imagensDentro) */
export const IMAGENS_EMAIL = 'https://office.thepark.pt/email/'
export const MAX_IMAGEM = 1024 * 1024

/** O tipo pelos primeiros bytes, porque o nome do ficheiro pode enganar. null = não serve para emails */
export const tipoDaImagem = (b: Uint8Array) =>
  b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'png'
    : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
      : b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 ? 'gif' : null

/** Tamanho máximo do HTML de um email */
export const MAX_HTML = 100_000

/** A página completa de um email com imagens. Os estilos vão para a cabeça, porque o Gmail só os lê aí. */
export function paginaHtml(html: string): string {
  const estilos = /<style[\s\S]*?<\/style>/gi
  return `<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${(html.match(estilos) ?? []).join('')}</head><body style="margin:0">${html.replace(estilos, '')}</body></html>`
}

/** Garante que o assunto leva o nº da Enquiry, ex. "Orçamento [ENQ-000001]". As respostas do cliente
 *  mantêm o assunto, e é assim que as encontramos na caixa de correio. */
export function assuntoComNumero(assunto: string, numero: string): string {
  return assunto.includes(numero) ? assunto : `${assunto.trim()} [${numero}]`
}

/** Tamanho de todos os anexos de um email. A Vercel não aceita pedidos com mais de 4,5 MB. */
export const MAX_ANEXOS = 4 * 1024 * 1024

// Logótipo e rodapé de todos os emails do Office, copiados dos modelos de email (o logótipo redondo, o mais recente, e o
// rodapé com a morada, o mapa, o telefone, o site e as redes). Os modelos que já os trazem ficam iguais.
export const LOGO_EMAIL = 'https://office.thepark.pt/email/logo-redondo.png'
const MORADA = /Rua D\. Jo(ã|&atilde;)o I/
const RODAPE = '<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:13px;line-height:1.6;color:#555">'
  + '<p style="margin:0 0 6px"><strong>The Park VR Porto</strong><br>Rua D. João I, 316<br>4450-162 Matosinhos</p>'
  + '<p style="margin:0 0 6px"><a href="https://maps.google.com/?q=The+Park+VR+Porto+Matosinhos" style="color:#0f766e">Google Maps</a></p>'
  + '<p style="margin:0 0 6px">Tel. +351 922 219 649<br><a href="https://thepark.pt" style="color:#0f766e">https://thepark.pt</a></p>'
  + '<p style="margin:0"><a href="https://www.instagram.com/theparkvr_porto" style="color:#0f766e">Instagram</a>&nbsp; &nbsp;'
  + '<a href="https://www.facebook.com/p/The-Park-VR-Porto-61559046865667/" style="color:#0f766e">Facebook</a>&nbsp; &nbsp;'
  + '<a href="https://www.youtube.com/watch?v=8d8D1HG4_q0" style="color:#0f766e">Youtube</a>&nbsp; &nbsp;'
  + '<a href="mailto:porto@thepark.pt" style="color:#0f766e">Email</a>&nbsp; &nbsp;'
  + '<a href="https://www.linkedin.com/company/the-park-vr-porto" style="color:#0f766e">Linkedin</a></p></div>'

/** O HTML do email com o logótipo em cima e o rodapé em baixo (só o que lhe faltar). */
export function comMarca(html: string) {
  const temLogo = /office\.thepark\.pt\/email\/logo-/.test(html)
  const temRodape = MORADA.test(html)
  if (temLogo && temRodape) return html
  const logo = temLogo ? '' : `<img alt="The Park VR Porto" src="${LOGO_EMAIL}" width="82" height="82" style="display:block;border:0;margin:0 0 20px">`
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#253337;max-width:600px">${logo}${html}${temRodape ? '' : RODAPE}</div>`
}

/** O texto simples do email (para quem não vê HTML) com o rodapé no fim. */
export const textoComMarca = (texto: string) => (MORADA.test(texto) ? texto
  : `${texto}\n\n--\nThe Park VR Porto\nRua D. João I, 316 · 4450-162 Matosinhos\nTel. +351 922 219 649 · porto@thepark.pt\nhttps://thepark.pt`)
