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

// O desenho de todos os emails, igual ao dos emails do site: logótipo, título grande, texto e os contactos ao centro em baixo.
// Os estilos vão em cada célula, porque o Outlook não os passa para as tabelas de dentro.
const LETRA = "font-family:'Helvetica Neue',Helvetica,Roboto,Arial,sans-serif"
const TEXTO = `${LETRA};font-size:16px;line-height:1.5;color:#4b4b4b`
const LINHA = '1px solid #d5d5d5'
export const ESTILO_TITULO = `margin:0;${LETRA};font-size:32px;font-weight:700;letter-spacing:-1px;line-height:1.2;color:#1e1e1e`

/** Botão de um email. Em tabela, porque o Outlook não mostra bem botões feitos de outra maneira. */
export const botaoEmail = (url: string, rotulo: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#1c7c7a" style="border-radius:8px;mso-padding-alt:14px 36px"><a href="${url}" style="display:inline-block;padding:14px 36px;color:#ffffff;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;text-decoration:none">${rotulo}</a></td></tr></table>`

const DADO = /^([^\s:][^:]{0,30}): +(\S.*)$/ // "Dia: 16/01/2027"
const ITEM = /^\s*[-•] +/

/** Texto simples -> HTML: parágrafos, listas ("- isto") e tabelas (duas ou mais linhas seguidas "Dia: 16/01/2027"). */
export function textoParaHtml(texto: string) {
  const comLinks = (s: string) => s.replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, u => `<a href="${u}" style="color:#1c7c7a">${u}</a>`)
  return escapar(texto).trim().split(/\r?\n\s*\n/).map(bloco => {
    const linhas = bloco.split(/\r?\n/)
    let html = ''
    for (let i = 0; i < linhas.length;) {
      const seguidas = (r: RegExp) => { const n = linhas.slice(i).findIndex(l => !r.test(l)); return n < 0 ? linhas.length - i : n }
      const dados = seguidas(DADO), itens = seguidas(ITEM)
      if (dados > 1) {
        const celula = `padding:10px 0;border-bottom:${LINHA};vertical-align:top;${TEXTO}`
        html += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-top:${LINHA}">${linhas.slice(i, i + dados).map(l => {
          const [, rotulo, valor] = DADO.exec(l)!
          return `<tr><td style="${celula};padding-right:16px">${rotulo}</td><td align="right" style="${celula};color:#1e1e1e;font-weight:bold">${comLinks(valor)}</td></tr>`
        }).join('')}</table>`
        i += dados
      } else if (itens) {
        html += `<ul style="margin:0 0 16px;padding-left:20px">${linhas.slice(i, i + itens).map(l => `<li>${comLinks(l.replace(ITEM, ''))}</li>`).join('')}</ul>`
        i += itens
      } else {
        const j = i
        do i++; while (i < linhas.length && seguidas(DADO) < 2 && !seguidas(ITEM))
        const t = comLinks(linhas.slice(j, i).join('<br>'))
        html += `<div style="margin:0 0 ${i < linhas.length ? 6 : 16}px">${i < linhas.length ? `<strong style="color:#1e1e1e">${t}</strong>` : t}</div>` // logo por cima de uma lista ou tabela é um título
      }
    }
    return html
  }).join('')
}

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

// Os modelos de email já trazem o logótipo, o título e os contactos (veem-se ao editar) e ficam iguais; aos outros emails juntam-se ao enviar.
export const LOGO_EMAIL = 'https://office.thepark.pt/email/logo-site.png'
const MORADA = /Rua D\. Jo(ã|&atilde;)o I/
const link = (url: string, nome: string) => `<a href="${url}" style="color:#787c82">${nome}</a>`
const RODAPE = `<tr><td align="center" style="padding:32px;border-top:${LINHA};${LETRA};font-size:12px;line-height:1.7;color:#787c82"><strong>The Park VR Porto</strong><br>Rua D. João I, 316 · 4450-162 Matosinhos<br>`
  + [link('https://maps.google.com/?q=The+Park+VR+Porto+Matosinhos', 'Google Maps'), link('tel:+351922219649', '+351 922 219 649'), link('mailto:porto@thepark.pt', 'porto@thepark.pt')].join(' · ') + '<br>'
  + [link('https://thepark.pt', 'thepark.pt'), link('https://www.instagram.com/theparkvr_porto', 'Instagram'), link('https://www.facebook.com/p/The-Park-VR-Porto-61559046865667/', 'Facebook'),
    link('https://www.youtube.com/watch?v=8d8D1HG4_q0', 'YouTube'), link('https://www.linkedin.com/company/the-park-vr-porto', 'LinkedIn')].join(' · ') + '</td></tr>'

/** O título grande do email, tirado do assunto (sem o nº da lead, a data e o nosso nome no fim). Uma resposta não leva título. */
export const tituloDoAssunto = (assunto: string) => (/^\s*(re|fwd?|enc|rv)\s*:/i.test(assunto) ? '' : assunto
  .replace(/\[[^\]]*\]/g, '').replace(/[:,]? \d{2}\/\d{2}\/\d{4}.*$/, '').trim().replace(/\s+[-–|]\s+The Park( VR)?( Porto)?$/i, ''))

/** O HTML do email com o logótipo e o título em cima e os contactos em baixo (só o que lhe faltar). */
export function comMarca(html: string, titulo = '') {
  const temLogo = /office\.thepark\.pt\/email\/logo-/.test(html)
  const temRodape = MORADA.test(html)
  if (temLogo && temRodape) return html
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff"><tr><td align="center">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%;max-width:600px;text-align:left">'
    + (temLogo ? '' : `<tr><td style="padding:32px 32px 0"><a href="https://thepark.pt"><img alt="The Park VR Porto" src="${LOGO_EMAIL}" width="120" height="120" style="display:block;border:0;width:120px;height:120px"></a></td></tr>`)
    + (temLogo || !titulo || /<h1\b/i.test(html) ? '' : `<tr><td style="padding:20px 32px 0"><h1 style="${ESTILO_TITULO}">${escapar(titulo)}</h1></td></tr>`)
    + `<tr><td style="padding:20px 32px 24px;${TEXTO}">${html}</td></tr>${temRodape ? '' : RODAPE}</table></td></tr></table>`
}

/** O texto simples do email (para quem não vê HTML) com o rodapé no fim. */
export const textoComMarca = (texto: string) => (MORADA.test(texto) ? texto
  : `${texto}\n\n--\nThe Park VR Porto\nRua D. João I, 316 · 4450-162 Matosinhos\nTel. +351 922 219 649 · porto@thepark.pt\nhttps://thepark.pt`)
