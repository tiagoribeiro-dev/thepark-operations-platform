// Textos das Bookings e Products (nomes como no Salesforce/BookNow).
import { useLanguage } from '@/context/LanguageContext'

const pt = {
  titulo: 'Bookings', nova: 'New Booking', itens: '{n} items',
  vista_hoje: 'Hoje', vista_proximas: 'Próximos 30 dias', vista_passadas: 'Passadas', vista_todas: 'Todas',
  todos_estados: 'Todos os estados', pesquisar: 'Pesquisar bookings...', vazio: 'Não há bookings nesta vista.',
  col_numero: 'Booking Number', col_cliente: 'Customer', col_data: 'Date', col_hora: 'Time', col_tipo: 'Type',
  col_pessoas: 'People', col_total: 'Total Amount', col_falta: 'Balance Remaining', col_estado: 'Status',
  sec_detalhes: 'Booking Details', sec_produtos: 'Booking Products', sec_financeiro: 'Financials', sec_pagamentos: 'Booking Payments',
  sec_festa: 'Birthday Party', sec_empresa: 'Organisation Booking', sec_historico: 'Booking History',
  estado: 'Status', tipo: 'Type', origem: 'Booking Source', data: 'Date', hora: 'Time', horas: 'Number of Hours',
  pessoas: 'Number of People', descricao: 'Booking Description', nomeCliente: 'Nome do cliente', emailCliente: 'Customer Email',
  telefoneCliente: 'Telefone', tipoCliente: 'Customer Type', codigoPromocional: 'Promotional Code', notas: 'Booking Notes',
  motivoCancelamento: 'Motivo do cancelamento', cliente: 'Customer (Account)', enquiry: 'Enquiry', responsavel: 'Owner',
  checkins: 'Check-ins feitos',
  aniversariante: 'Birthday Person Name', idade: 'Birthday Person Age', horaChegada: 'Party Arrival Time',
  comida: 'Food Order', dietas: 'Dietary Requirements', extras: 'Additional Items',
  empresaNome: 'Company/Organisation Name', empresaEmail: 'Company/Organisation Email', empresaMorada: 'Company Address',
  empresaCidade: 'Company City', empresaCP: 'Company Postcode', empresaNif: 'Tax Reference (NIF)', empresaPo: 'PO Number',
  subtotal: 'Subtotal', desconto: 'Desconto', bruto: 'Total (Gross Amount)', liquido: 'Net Amount', iva: 'Total VAT',
  pago: 'Balance Paid', emFalta: 'Balance Remaining',
  produto: 'Produto', quantidade: 'Qtd.', preco: 'Preço', taxa: 'IVA', juntar: 'Adicionar', sem_produtos: 'Ainda sem produtos.',
  escolher_produto: '— Escolher produto —',
  valor: 'Valor (€)', metodo: 'Método', nota: 'Nota', registar: 'Registar pagamento', reembolso: 'É um reembolso',
  sem_pagamentos: 'Ainda sem pagamentos.', anular: 'Anular', anular_confirmar: 'Anular este pagamento?',
  guardar: 'Save', cancelar: 'Cancel', editar: 'Edit', apagar: 'Delete', apagar_confirmar: 'Apagar esta booking? O normal é mudar o estado para Cancelled.',
  a_carregar: 'A carregar...', erro: 'Ocorreu um erro. Tente novamente.', obrigatorio: 'Preencha o nome do cliente.',
  data_hora: 'Preencha a data e a hora.', nao_encontrada: 'Booking não encontrada.',
  anterior: 'Anterior', seguinte: 'Seguinte', pagina: 'Página {p} de {n}', tirar: 'Tirar',
  hist_criou: '{u} criou a booking', hist_alterou: '{u} alterou', hist_apagou: '{u} apagou a booking', sem_historico: 'Sem alterações.',
  sim: 'Sim', nao: 'Não',
  estados: { provisional: 'Provisional', booked: 'Booked', completed: 'Completed', no_show: 'No Show', cancelled: 'Cancelled' } as Record<string, string>,
  tipos: {
    experience: 'Experiência', kids_party: 'Festa de aniversário (criança)', adult_party: 'Festa de aniversário (adulto)',
    teambuilding: 'Team Building', school: 'Escola / ATL', room_rental: 'Aluguer de sala', other: 'Outro',
  } as Record<string, string>,
  origens: { website: 'Website', phone: 'Telefone', email: 'Email', walk_in: 'Ao balcão', enquiry: 'Enquiry', other: 'Outro' } as Record<string, string>,
  metodos: { cash: 'Dinheiro', card: 'Cartão', mbway: 'MB WAY', transfer: 'Transferência', stripe: 'Online (Stripe)', voucher: 'Voucher / Gift card', other: 'Outro' } as Record<string, string>,
  // Products
  p_titulo: 'Products', p_novo: 'New Product', p_nome: 'Product Name', p_categoria: 'Categoria', p_preco: 'Preço com IVA (€)',
  p_taxa: 'Taxa de IVA', p_duracao: 'Duração (min)', p_porPessoa: 'Preço por pessoa', p_ativo: 'Ativo', p_codigo: 'Código',
  p_vazio: 'Ainda não há produtos. Crie os produtos que se vendem (experiências, festas, menus, bar...).', p_inativo: 'inativo',
  categorias: {
    experience: 'Experiência', party: 'Festa', teambuilding: 'Team Building', school: 'Escola', room: 'Sala',
    food: 'Comida', drinks: 'Bebidas / Bar', gift_card: 'Cartão presente', other: 'Outro',
  } as Record<string, string>,
}

const en: typeof pt = {
  ...pt,
  vista_hoje: 'Today', vista_proximas: 'Next 30 days', vista_passadas: 'Past', vista_todas: 'All',
  todos_estados: 'All statuses', pesquisar: 'Search bookings...', vazio: 'No bookings in this view.',
  nomeCliente: 'Customer Name', telefoneCliente: 'Phone', motivoCancelamento: 'Cancellation reason', checkins: 'Check-ins done',
  desconto: 'Discount', produto: 'Product', quantidade: 'Qty', preco: 'Price', taxa: 'VAT', juntar: 'Add', sem_produtos: 'No products yet.',
  escolher_produto: '— Choose product —', valor: 'Amount (€)', metodo: 'Method', nota: 'Note', registar: 'Record payment',
  reembolso: 'This is a refund', sem_pagamentos: 'No payments yet.', anular: 'Void', anular_confirmar: 'Void this payment?',
  apagar_confirmar: 'Delete this booking? Usually you should set the status to Cancelled.',
  a_carregar: 'Loading...', erro: 'Something went wrong. Please try again.', obrigatorio: 'Fill in the customer name.',
  data_hora: 'Fill in the date and time.', nao_encontrada: 'Booking not found.', anterior: 'Previous', seguinte: 'Next',
  pagina: 'Page {p} of {n}', tirar: 'Remove', hist_criou: '{u} created the booking', hist_alterou: '{u} changed',
  hist_apagou: '{u} deleted the booking', sem_historico: 'No changes.', sim: 'Yes', nao: 'No',
  tipos: { experience: 'Experience', kids_party: 'Kids party', adult_party: 'Adult party', teambuilding: 'Team Building', school: 'School', room_rental: 'Room rental', other: 'Other' },
  origens: { website: 'Website', phone: 'Phone', email: 'Email', walk_in: 'Walk-in', enquiry: 'Enquiry', other: 'Other' },
  metodos: { cash: 'Cash', card: 'Card', mbway: 'MB WAY', transfer: 'Bank transfer', stripe: 'Online (Stripe)', voucher: 'Voucher / Gift card', other: 'Other' },
  p_categoria: 'Category', p_preco: 'Price incl. VAT (€)', p_taxa: 'VAT rate', p_duracao: 'Duration (min)', p_porPessoa: 'Price per person',
  p_ativo: 'Active', p_codigo: 'Code', p_vazio: 'No products yet. Add what you sell (experiences, parties, menus, bar...).', p_inativo: 'inactive',
  categorias: { experience: 'Experience', party: 'Party', teambuilding: 'Team Building', school: 'School', room: 'Room', food: 'Food', drinks: 'Drinks / Bar', gift_card: 'Gift card', other: 'Other' },
}

export type TextosBooking = typeof pt
export function useTextosBooking(): TextosBooking {
  const { language } = useLanguage()
  return language === 'en' ? en : pt
}

export const euros = (c: number | undefined) =>
  ((c ?? 0) / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })

/** "12,30" ou "12.30" -> 1230 cêntimos (NaN se inválido) */
export const paraCentimos = (texto: string) => Math.round(parseFloat(texto.replace(',', '.')) * 100)

export function corEstado(estado: string) {
  if (estado === 'cancelled' || estado === 'no_show') return 'bg-red-100 text-red-800'
  if (estado === 'completed') return 'bg-gray-200 text-gray-700'
  if (estado === 'provisional') return 'bg-amber-100 text-amber-800'
  return 'bg-green-100 text-green-800'
}

export const dataPT = (d?: string) => (d ? d.split('-').reverse().join('/') : '')
export const hojeISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
