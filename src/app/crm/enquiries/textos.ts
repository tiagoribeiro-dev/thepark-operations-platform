// Textos das Enquiries. Fases e secções com os nomes do Salesforce (a equipa já os conhece);
// em EN os campos também ficam iguais ao Salesforce.
import { useLanguage } from '@/context/LanguageContext'

const pt = {
  titulo: 'Enquiries',
  nova: 'New Enquiry',
  vista_abertas: 'Abertas',
  vista_minhas: 'As minhas',
  vista_atrasadas: 'Overdue',
  vista_todas: 'Todas',
  todas_fases: 'Todas as fases',
  itens: '{n} items',
  vazio: 'Não há enquiries nesta vista.',
  col_numero: 'Enquiry Name',
  col_titulo: 'Enquiry Title',
  col_fase: 'Stage',
  col_data: 'Play Date',
  col_pessoas: 'People',
  col_owner: 'Owner',
  col_criado: 'Criado em',
  sec_cliente: 'Customer details',
  sec_pacote: 'Package Information',
  sec_faturacao: 'Invoicing',
  sec_atividade: 'Activity',
  sec_historico: 'Enquiry History',
  nome: 'Nome',
  apelido: 'Apelido',
  email: 'Email',
  telefone: 'Telefone',
  idioma: 'Idioma',
  tipoCliente: 'Customer Type',
  empresa: 'Empresa',
  origem: 'Source',
  comentario: 'Comentário (formulário)',
  notas: 'Enquiry Notes',
  dataPrimeiroContacto: 'Data do 1º contacto',
  dataLimite: 'Overdue Date',
  responsavel: 'Owner',
  cliente: 'Account',
  tipoEvento: 'Tipo de evento',
  dataPretendida: 'Play Date',
  horaPretendida: 'Preferred Experience Time',
  pessoas: 'People',
  pacote: 'Package',
  formulaBar: 'Bar Formula',
  catering: 'Catering',
  formulaCatering: 'Catering Formula',
  nachos: 'Include Nachos',
  boloProprio: 'BYO Cake',
  salaReunioes: 'Meeting Room',
  duracaoSala: 'Meeting Room Duration',
  montagemSala: 'Meeting Room Set-Up',
  giftcard: 'Giftcard',
  voucher: 'Voucher Code',
  motivoPerda: 'Lost reason',
  motivoPerdaTexto: 'Lost reason text',
  fase: 'Stage',
  marcar_fase: 'Mark as Current Stage',
  fase_atual: 'Fase atual',
  escolher_motivo: 'Porque se perdeu esta enquiry?',
  overdue: 'Overdue',
  nova_tarefa: 'New Task',
  registar_chamada: 'Log a Call',
  nova_nota: 'Nota',
  assunto: 'Assunto',
  descricao: 'Descrição',
  data_tarefa: 'Data limite',
  adicionar: 'Adicionar',
  sem_atividade: 'Ainda não há atividade.',
  tarefa: 'Tarefa',
  chamada: 'Chamada',
  nota: 'Nota',
  sem_historico: 'Sem alterações.',
  sim: 'Sim',
  nao: 'Não',
  guardar: 'Save',
  cancelar: 'Cancel',
  editar: 'Edit',
  make_booking: 'Make Booking', ver_booking: 'Booking', make_booking_confirmar: 'Criar uma Booking com os dados desta Enquiry? A Enquiry passa a Booked.',
  make_booking_falta: 'Para criar a Booking a Enquiry precisa de Data e Hora pretendidas. Edite a Enquiry primeiro.',
  apagar: 'Delete',
  apagar_confirmar: 'Apagar esta enquiry? Não dá para desfazer.',
  a_carregar: 'A carregar...',
  erro: 'Ocorreu um erro. Tente novamente.',
  obrigatorio: 'Preencha o nome e o email ou o telefone.',
  nao_encontrada: 'Enquiry não encontrada.',
  anterior: 'Anterior',
  seguinte: 'Seguinte',
  pagina: 'Página {p} de {n}',
  pesquisar: 'Pesquisar enquiries...',
  hist_criou: '{u} criou a enquiry',
  hist_alterou: '{u} alterou',
  hist_apagou: '{u} apagou a enquiry',
  fases: {
    new: 'New', contacted: 'Contacted', offer_sent: 'Offer Sent', slots_blocked: 'Slots Blocked', follow_up: 'Follow up',
    venue_visit: 'Venue Visit', offer_accepted: 'Offer Accepted', booked: 'Booked', invoiced: 'Invoiced',
    aftersales: 'Aftersales (done)', lost: 'Lost',
  } as Record<string, string>,
  tiposEvento: {
    kids_party: 'Festa de aniversário (criança)', adult_party: 'Festa de aniversário (adulto)', teambuilding: 'Team Building',
    school: 'Escola / ATL', experience: 'Experiência', room_rental: 'Aluguer de sala', gift_card: 'Cartão presente', other: 'Outro',
  } as Record<string, string>,
  origens: {
    website: 'Website', phone: 'Telefone', email: 'Email', walk_in: 'Ao balcão', social: 'Redes sociais', other: 'Outro',
  } as Record<string, string>,
  motivos: {
    price: 'Preço', date_unavailable: 'Data indisponível', no_response: 'Sem resposta', competitor: 'Escolheu outro sítio',
    event_cancelled: 'Evento cancelado', other: 'Outro',
  } as Record<string, string>,
}

const en: typeof pt = {
  ...pt,
  make_booking_confirmar: 'Create a Booking from this Enquiry? The Enquiry will move to Booked.',
  make_booking_falta: 'The Enquiry needs a Preferred Date and Time to create a Booking. Edit the Enquiry first.',
  vista_abertas: 'Open',
  vista_minhas: 'My Enquiries',
  vista_todas: 'All',
  todas_fases: 'All stages',
  vazio: 'No enquiries in this view.',
  col_criado: 'Created Date',
  nome: 'First Name',
  apelido: 'Last Name',
  telefone: 'Phone Number',
  idioma: 'Language',
  empresa: 'Company',
  comentario: 'Comment',
  dataPrimeiroContacto: 'First Contact Date',
  tipoEvento: 'Event Type',
  fase_atual: 'Current stage',
  escolher_motivo: 'Why was this enquiry lost?',
  nova_nota: 'Note',
  assunto: 'Subject',
  descricao: 'Description',
  data_tarefa: 'Due Date',
  adicionar: 'Add',
  sem_atividade: 'No activity yet.',
  tarefa: 'Task',
  chamada: 'Call',
  nota: 'Note',
  sem_historico: 'No changes.',
  sim: 'Yes',
  nao: 'No',
  apagar_confirmar: 'Delete this enquiry? This cannot be undone.',
  a_carregar: 'Loading...',
  erro: 'Something went wrong. Please try again.',
  obrigatorio: 'Fill in the name and the email or phone.',
  nao_encontrada: 'Enquiry not found.',
  anterior: 'Previous',
  seguinte: 'Next',
  pagina: 'Page {p} of {n}',
  pesquisar: 'Search enquiries...',
  hist_criou: '{u} created the enquiry',
  hist_alterou: '{u} changed',
  hist_apagou: '{u} deleted the enquiry',
  tiposEvento: {
    kids_party: 'Kids party', adult_party: 'Adult party', teambuilding: 'Team Building', school: 'School',
    experience: 'Experience', room_rental: 'Room rental', gift_card: 'Gift card', other: 'Other',
  },
  origens: { website: 'Website', phone: 'Phone', email: 'Email', walk_in: 'Walk-in', social: 'Social media', other: 'Other' },
  motivos: {
    price: 'Price', date_unavailable: 'Date unavailable', no_response: 'No response', competitor: 'Competitor',
    event_cancelled: 'Event cancelled', other: 'Other',
  },
}

export type TextosEnquiry = typeof pt
export function useTextosEnquiry(): TextosEnquiry {
  const { language } = useLanguage()
  return language === 'en' ? en : pt
}

export const ORDEM_FASES = [
  'new', 'contacted', 'offer_sent', 'slots_blocked', 'follow_up', 'venue_visit',
  'offer_accepted', 'booked', 'invoiced', 'aftersales', 'lost',
]
export const FASES_FECHADAS = ['booked', 'invoiced', 'aftersales', 'lost']

/** Cor da etiqueta de cada fase */
export function corFase(fase: string) {
  if (fase === 'lost') return 'bg-red-100 text-red-800'
  if (['booked', 'invoiced', 'aftersales'].includes(fase)) return 'bg-green-100 text-green-800'
  if (fase === 'new') return 'bg-blue-100 text-blue-800'
  return 'bg-amber-100 text-amber-800'
}

export const hoje = () => new Date().toISOString().slice(0, 10)
export const estaAtrasada = (e: { fase: string; dataLimite?: string }) =>
  !!e.dataLimite && e.dataLimite < hoje() && !FASES_FECHADAS.includes(e.fase)

/** "2026-12-22" -> "22/12/2026" */
export const dataPT = (d?: string) => (d ? d.split('-').reverse().join('/') : '')
