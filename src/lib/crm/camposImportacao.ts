// Campos que se podem importar de um Excel/CSV (exportado do Salesforce/BookNow) e os nomes de coluna
// que reconhecemos automaticamente. Usado pela página Data Import (browser) e pela API.

export type TipoImportacao = 'accounts' | 'enquiries' | 'bookings'
export type FormatoCampo = 'texto' | 'data' | 'hora' | 'numero' | 'dinheiro' | 'sim_nao'
export type CampoImportacao = { chave: string; rotulo: string; formato: FormatoCampo; nomes: string[] }

const c = (chave: string, rotulo: string, formato: FormatoCampo, nomes: string[]): CampoImportacao => ({ chave, rotulo, formato, nomes })

const NOME = [
  c('nomeCompleto', 'Full Name', 'texto', ['full name', 'name', 'nome', 'nome completo', 'contact name', 'customer name', 'customer: account name', 'account name', 'nome do cliente']),
  c('nome', 'First Name', 'texto', ['first name', 'primeiro nome', 'nome proprio']),
  c('apelido', 'Last Name', 'texto', ['last name', 'apelido', 'surname', 'sobrenome']),
]

export const CAMPOS_IMPORTACAO: Record<TipoImportacao, CampoImportacao[]> = {
  accounts: [
    ...NOME,
    c('email', 'Email', 'texto', ['email', 'e-mail', 'personal email', 'customer email']),
    c('telefone', 'Phone', 'texto', ['phone', 'mobile', 'mobile phone', 'telefone', 'telemovel', 'contacto', 'customer phone']),
    c('dataNascimento', 'Birthdate', 'data', ['birthdate', 'date of birth', 'data de nascimento', 'dob']),
    c('cidade', 'City', 'texto', ['city', 'cidade', 'mailing city', 'billing city', 'localidade']),
    c('idioma', 'Language', 'texto', ['language', 'idioma', 'preferred language']),
    c('aceitaMarketing', 'Marketing Opt In', 'sim_nao', ['marketing opt in', 'accepts marketing', 'aceita marketing', 'email opt in', 'marketing']),
    c('tipo', 'Customer Type', 'texto', ['customer type', 'tipo de cliente', 'tipo']),
    c('empresa', 'Company', 'texto', ['company', 'empresa', 'company name', 'organisation', 'organization']),
    c('nif', 'Tax Reference (NIF)', 'texto', ['nif', 'tax reference', 'vat number', 'contribuinte']),
    c('notas', 'Notes', 'texto', ['notes', 'notas', 'description', 'descricao']),
  ],
  enquiries: [
    c('numero', 'Enquiry Name', 'texto', ['enquiry name', 'enquiry number', 'enquiry', 'numero']),
    c('fase', 'Stage', 'texto', ['stage', 'enquiry stage', 'status', 'fase']),
    ...NOME,
    c('email', 'Email', 'texto', ['email', 'e-mail', 'contact email']),
    c('telefone', 'Phone', 'texto', ['phone', 'mobile', 'telefone', 'telemovel', 'contact phone']),
    c('idioma', 'Language', 'texto', ['language', 'idioma']),
    c('tipoCliente', 'Customer Type', 'texto', ['customer type', 'tipo de cliente']),
    c('empresa', 'Company', 'texto', ['company', 'empresa', 'organisation', 'organization', 'company/organisation name']),
    c('origem', 'Source', 'texto', ['source', 'enquiry source', 'lead source', 'origem']),
    c('tipoEvento', 'Enquiry Type', 'texto', ['enquiry type', 'type', 'event type', 'tipo', 'tipo de evento', 'category', 'enquiry title', 'title']),
    c('dataPretendida', 'Play Date', 'data', ['play date', 'preferred date', 'event date', 'data pretendida', 'date']),
    c('horaPretendida', 'Preferred Experience Time', 'hora', ['preferred experience time', 'preferred time', 'hora pretendida', 'time']),
    c('pessoas', 'Number of People', 'numero', ['number of people', 'no. of people', 'people', 'participants', 'guests', 'pax', 'pessoas', 'participantes']),
    c('pacote', 'Package', 'texto', ['package', 'pacote']),
    c('comentario', 'Comment', 'texto', ['comment', 'comments', 'message', 'mensagem', 'comentario']),
    c('notas', 'Notes', 'texto', ['notes', 'notas', 'description']),
    c('dataPrimeiroContacto', 'Created Date', 'data', ['created date', 'date of first contact', 'first contact date', 'data do 1 contacto', 'data de criacao']),
    c('dataLimite', 'Due Date', 'data', ['due date', 'overdue date', 'data limite']),
    c('motivoPerda', 'Lost Reason', 'texto', ['lost reason', 'motivo de perda', 'motivo']),
    c('motivoPerdaTexto', 'Lost Reason Details', 'texto', ['lost reason details', 'lost reason detail', 'lost details']),
  ],
  bookings: [
    c('numero', 'Booking Number', 'texto', ['booking number', 'booking name', 'booking reference', 'booking', 'numero']),
    c('estado', 'Status', 'texto', ['status', 'booking status', 'estado']),
    c('tipo', 'Type', 'texto', ['type', 'booking type', 'tipo']),
    c('origem', 'Booking Source', 'texto', ['booking source', 'source', 'origem']),
    c('data', 'Date', 'data', ['date', 'booking date', 'data', 'play date']),
    c('hora', 'Booking Time', 'hora', ['booking time', 'time', 'start time', 'hora']),
    c('horas', 'Number of Hours', 'numero', ['number of hours', 'hours', 'duration', 'horas']),
    c('pessoas', 'Number of People', 'numero', ['number of people', 'people', 'pax', 'guests', 'pessoas']),
    c('descricao', 'Booking Description', 'texto', ['booking description', 'description', 'descricao']),
    ...NOME,
    c('emailCliente', 'Customer Email', 'texto', ['customer email', 'email', 'e-mail']),
    c('telefoneCliente', 'Customer Phone', 'texto', ['customer phone', 'phone', 'mobile', 'telefone']),
    c('tipoCliente', 'Customer Type', 'texto', ['customer type', 'tipo de cliente']),
    c('codigoPromocional', 'Promotional Code', 'texto', ['promotional code', 'promo code', 'discount code', 'codigo promocional']),
    c('total', 'Total (Gross Amount)', 'dinheiro', ['total (gross amount)', 'gross amount', 'total amount', 'total', 'amount']),
    c('liquido', 'Net Amount', 'dinheiro', ['net amount', 'valor liquido']),
    c('pago', 'Balance Paid', 'dinheiro', ['balance paid', 'amount paid', 'paid', 'pago']),
    c('notas', 'Booking Notes', 'texto', ['booking notes', 'notes', 'notas']),
    c('aniversariante', 'Birthday Person Name', 'texto', ['birthday person name', 'aniversariante']),
    c('idade', 'Birthday Person Age', 'numero', ['birthday person age', 'idade']),
    c('horaChegada', 'Party Arrival Time', 'hora', ['party arrival time', 'arrival time', 'hora de chegada']),
    c('empresa', 'Company/Organisation Name', 'texto', ['company/organisation name', 'company name', 'organisation name', 'company', 'empresa']),
    c('nif', 'Tax Reference (NIF)', 'texto', ['tax reference', 'nif', 'vat number']),
    c('criadoEm', 'Created Date', 'data', ['created date', 'booking created date', 'data de criacao']),
  ],
}

/** "Número de Pessoas" -> "numero de pessoas" (sem acentos, minúsculas, espaços simples) */
export const normalizarCabecalho = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[º°ª]/g, '').replace(/\s+/g, ' ').trim()

/** Liga cada campo a uma coluna do ficheiro (pelo nome). Cada coluna só é usada uma vez. */
export function mapearColunas(tipo: TipoImportacao, cabecalho: string[]): Record<string, number> {
  const norm = cabecalho.map(normalizarCabecalho)
  const usadas = new Set<number>()
  const mapa: Record<string, number> = {}
  // Primeiro os nomes mais específicos (mais compridos) para "Customer Email" ganhar a "Email"
  const pares = CAMPOS_IMPORTACAO[tipo].flatMap(campo => campo.nomes.map(n => ({ campo: campo.chave, n })))
  pares.sort((a, b) => b.n.length - a.n.length)
  for (const { campo, n } of pares) {
    if (mapa[campo] !== undefined) continue
    const i = norm.findIndex((h, j) => h === n && !usadas.has(j))
    if (i >= 0) {
      mapa[campo] = i
      usadas.add(i)
    }
  }
  return mapa
}
