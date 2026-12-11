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
]

type DadosEnquiry = {
  nome?: string; apelido?: string; numero?: string; dataPretendida?: string; horaPretendida?: string
  pessoas?: number; empresa?: string; pacote?: string; responsavel?: { nome?: string }; email?: string; telefone?: string
  dataNascimento?: string; voucher?: string; giftcard?: string; idioma?: string
  bloqueio?: { ate?: string | Date; dias?: number; hora?: string; minutos?: number }
}

/** Troca {{campo}} pelos dados da Enquiry. Campos desconhecidos ficam como estão. */
export function preencherTemplate(texto: string, e: DadosEnquiry): string {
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
    responsavel: e.responsavel?.nome ?? '',
    email: e.email ?? '',
    telefone: e.telefone ?? '',
    aniversario: e.dataNascimento ? e.dataNascimento.split('-').slice(1).reverse().join('/') : '',
    codigo: e.voucher ?? '',
    giftcard: e.giftcard ?? '',
    horario: hora && dura ? `${hora}–${hhmm(minutos(hora) + dura)}` : hora,
    dias: dias ? `${dias} ${dias === 1 ? dia : plural}` : '',
    prazo: ate ? new Date(ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }) : '',
  }
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (todo, campo) => (campo in valores ? valores[campo] : todo))
}

/** Garante que o assunto leva o nº da Enquiry, ex. "Orçamento [ENQ-000001]". As respostas do cliente
 *  mantêm o assunto, e é assim que as encontramos na caixa de correio. */
export function assuntoComNumero(assunto: string, numero: string): string {
  return assunto.includes(numero) ? assunto : `${assunto.trim()} [${numero}]`
}

/** Tamanho de todos os anexos de um email. A Vercel não aceita pedidos com mais de 4,5 MB. */
export const MAX_ANEXOS = 4 * 1024 * 1024
