// Textos das Bookings e Products (nomes como no Salesforce/BookNow).
import { useLanguage } from '@/context/LanguageContext'

const pt = {
  // Hoje, venda ao balcão e nova reserva por passos
  h_titulo: 'Reservas de hoje', v_titulo: 'Venda', v_vendas: 'Vendas ao balcão', v_desc: 'Snacks, bebidas e comida. Sem reserva e sem dados do cliente.',
  v_pagamento: 'Pagamento', v_finalizar: 'Finalizar', v_a_finalizar: 'A finalizar...', v_feita: 'Venda registada', v_outra: 'Nova venda', v_ver: 'Ver venda',
  v_escolha: 'Escolha como pagou.', v_sem_fatura: 'Por agora a fatura e o stock fazem-se no Cloudware: aqui só fica o registo da venda.',
  v_fatura_ok: 'Fatura emitida.', v_fatura_falhou: 'A venda ficou registada, mas a fatura não saiu: {e}',
  n_passos: ['Atividade', 'Dia e hora', 'Cliente', 'Pagamento'], n_continuar: 'Continuar', n_voltar: 'Voltar', n_quando: 'Quando vêm?', n_amanha: 'Amanhã',
  n_cliente: 'Quem é o cliente?', n_pagamento: 'Já pagou?', n_extras: 'Juntar comida ou bebidas', n_escolha: 'Escolha pelo menos uma atividade.',
  n_quantas: 'Quantas pessoas?',
  w_desc: 'Escolha o que vão fazer, quantas pessoas são, o dia e a hora, e os dados do cliente.',
  w_o_que: 'O que vão fazer?', w_carrinho: 'Resumo', w_vazio: 'Toque nos produtos para os juntar.', w_quem: 'Cliente',
  w_nome_ph: 'Nome e apelido', w_pago: 'Já pagou?', w_ainda_nao: 'Ainda não', w_criar: 'Criar reserva', w_a_criar: 'A criar...',
  w_mensagem_ph: 'Mensagem importante (opcional): ex. nº da fatura, pedido especial...', w_sem_produtos: 'Ainda não há produtos.',
  w_quando: 'Quando', w_origem: 'Como reservou?', w_existe: 'Já é cliente:', w_falta_cliente: 'Preencha o nome, o email e o telemóvel do cliente.',
  w_email_mau: 'O email não parece válido.',
  w_procurar: 'Procurar produto (ex. mission, festa, menu, café...)', w_nada: 'Nenhum produto com "{q}".',
  w_por_pessoa: 'por pessoa', w_por_unidade: 'por unidade', w_a_combinar: 'Preço a combinar',
  c_ok: 'Há lugar: {p} jogam em {c} campo(s).', c_rondas: 'Só há {l} campo(s) livre(s): jogam em {r} rondas.',
  c_cheio: 'Os 3 campos estão ocupados às {h}.', c_sugestoes: 'Horas com lugar:', c_mesmo_assim: 'Pode criar na mesma.',
  msg_titulo: 'Mensagens', msg_nova: 'Nova mensagem', msg_ph: 'Escreva algo importante sobre esta reserva (pedido do cliente, nº da fatura, ...)',
  msg_importante: 'Importante', msg_enviar: 'Guardar mensagem', msg_vazio: 'Sem mensagens.', msg_cliente: 'Cliente (no site)', msg_sistema: 'Sistema',
  msg_apagar: 'Apagar esta mensagem?',
  sec_encomenda: 'Encomenda do site', enc_numero: 'Encomenda', enc_estado: 'Estado no site', enc_pagamento: 'Pagamento', enc_total: 'Total pago no site',
  enc_criada: 'Feita em', enc_paga: 'Paga em', enc_abrir: 'Abrir no WordPress', enc_oferta: 'Escolha no site',
  sec_checkins: 'Check-ins', sem_checkins: 'Ainda ninguém fez check-in.', sec_registo: 'Registo', criada_em: 'Criada em', alterada_em: 'Última alteração',
  criada_por: 'Criada por', feito_por: 'Feito por', recebido_por: 'Recebido por', faturado_por: 'Faturado por', cancelada_em: 'Cancelada em',
  enc_estados: { pending: 'Pagamento pendente', processing: 'Paga (a processar)', 'on-hold': 'Em espera', completed: 'Concluída', cancelled: 'Cancelada', refunded: 'Reembolsada', failed: 'Falhou' } as Record<string, string>,
  nav_diario: 'Calendário', nav_lista: 'Lista', hoje: 'Hoje', st_bookings: 'Reservas', st_pessoas: 'Pessoas', st_faturacao: 'Faturação',
  st_receber: 'Por receber', sem_dia: 'Sem reservas neste dia.', pago_tudo: 'Pago', falta: 'Falta {v}', agora: 'Agora',
  canceladas: 'Canceladas / No show', pessoas_n: '{n} pessoas', ate: 'até', semana: 'Semana', idade_anos: '{n} anos',
  titulo: 'Bookings', nova: 'Nova reserva', itens: '{n} items',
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
  w_faturar: 'Emitir fatura', w_criar_faturar: 'Criar e faturar',
  fat_falhou: 'A reserva ficou criada, mas a fatura não saiu: {e}',
  sec_fatura: 'Fatura', fat_botao: 'Faturar', fat_a_emitir: 'A emitir...', fat_nif: 'NIF (opcional)', fat_nome: 'Nome na fatura',
  fat_teste: 'Modo de teste: não conta para as Finanças.', fat_sem_caixa: 'Falta criar no Cloudware uma caixa do tipo API. Até lá não dá para emitir.',
  fat_ligar: 'Qual é este produto no Cloudware?', fat_escolher: 'Escolher...', fat_so_pago: 'Só dá para faturar quando a reserva estiver toda paga.',
  fat_confirmar: 'Emitir a fatura de {v}? Depois não se apaga. Confirme que ainda não foi faturada no balcão.', fat_pdf: 'Abrir PDF', fat_etiqueta: 'Teste',
  fat_diferente: 'Atenção: a fatura saiu com um total diferente do da reserva.', faturada: 'A reserva já tem fatura: isto já não se pode mudar aqui.', fatura: 'Fatura',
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
    teambuilding: 'Team Building', school: 'Escola / ATL', room_rental: 'Aluguer de sala', other: 'Outro', sale: 'Venda ao balcão',
  } as Record<string, string>,
  origens: { website: 'Website', phone: 'Telefone', email: 'Email', walk_in: 'Ao balcão', enquiry: 'Enquiry', other: 'Outro' } as Record<string, string>,
  metodos: { cash: 'Dinheiro', card: 'Cartão', mbway: 'MB WAY', transfer: 'Transferência', stripe: 'Online (Stripe)', voucher: 'Voucher / Gift card', other: 'Outro' } as Record<string, string>,
  // Products
  p_no_cloudware: 'Criar também no Cloudware', p_cat_cloudware: 'Categoria no Cloudware', p_tem_stock: 'Tem stock', p_stock_inicial: 'Stock inicial',
  p_criado: '"{n}" criado.', p_criado_pos: '"{n}" criado aqui e no Cloudware.', p_stock_falhou: 'Mas o stock não ficou gravado: ponha-o no Cloudware.',
  p_todas: 'Todas', p_stock: 'Stock', p_a_guardar: 'A guardar...', p_escolha_cat: 'Escolha a categoria do Cloudware.', p_ligado: 'Está no Cloudware. O nome, o preço e o stock de lá mudam-se lá.',
  p_importar_pos: 'Atualizar do Cloudware', p_importados_pos: '{n} produtos novos do Cloudware, {m} atualizados.',
  st_stock: 'Stock: {n}', st_sem_stock: 'Sem stock',
  p_importar_site: 'Importar do site', p_importados: '{n} produtos do site criados ({m} já existiam).',
  p_titulo: 'Products', p_novo: 'New Product', p_nome: 'Product Name', p_categoria: 'Categoria', p_preco: 'Preço com IVA (€)',
  p_taxa: 'Taxa de IVA', p_duracao: 'Duração (min)', p_porPessoa: 'Preço por pessoa', p_ativo: 'Ativo', p_codigo: 'Código',
  p_vazio: 'Ainda não há produtos. Crie os produtos que se vendem (experiências, festas, menus, bar...).', p_inativo: 'inativo',
  categorias: {
    experience: 'Experiência', party: 'Festas de Aniversário', teambuilding: 'Team Building', school: 'Escola', room: 'Sala',
    food: 'Comida', snacks: 'Snacks', ice_cream: 'Gelados', chocolates: 'Chocolates', drinks: 'Bebidas / Bar', gift_card: 'Cartão presente', other: 'Outro',
  } as Record<string, string>,
}

const en: typeof pt = {
  ...pt,
  h_titulo: "Today's bookings", v_titulo: 'Sale', v_vendas: 'Counter sales', v_desc: 'Snacks, drinks and food. No booking or customer details needed.',
  v_pagamento: 'Payment', v_finalizar: 'Finish', v_a_finalizar: 'Finishing...', v_feita: 'Sale recorded', v_outra: 'New sale', v_ver: 'View sale',
  v_escolha: 'Choose how they paid.', v_sem_fatura: 'For now invoices and stock are handled in Cloudware: only the sale is recorded here.',
  v_fatura_ok: 'Invoice issued.', v_fatura_falhou: 'The sale was recorded, but the invoice was not issued: {e}',
  n_passos: ['Activity', 'Day and time', 'Customer', 'Payment'], n_continuar: 'Continue', n_voltar: 'Back', n_quando: 'When are they coming?', n_amanha: 'Tomorrow',
  n_cliente: 'Who is the customer?', n_pagamento: 'Paid already?', n_extras: 'Add food or drinks', n_escolha: 'Choose at least one activity.',
  n_quantas: 'How many people?',
  nova: 'New Booking',
  w_desc: 'Pick what they will do, how many people, the day and time, and the customer details.',
  w_o_que: 'What will they do?', w_carrinho: 'Summary', w_vazio: 'Tap products to add them.', w_quem: 'Customer', w_nome_ph: 'First and last name',
  w_pago: 'Paid already?', w_ainda_nao: 'Not yet', w_criar: 'Create booking', w_a_criar: 'Creating...',
  w_mensagem_ph: 'Important message (optional): e.g. invoice number, special request...', w_sem_produtos: 'No products yet.', w_quando: 'When',
  w_origem: 'How did they book?', w_existe: 'Existing customer:', w_falta_cliente: 'Fill in the customer name, email and phone.',
  w_email_mau: 'That email does not look valid.',
  w_procurar: 'Search product (e.g. mission, party, menu, coffee...)', w_nada: 'No product matches "{q}".',
  w_por_pessoa: 'per person', w_por_unidade: 'each', w_a_combinar: 'Price to be agreed',
  c_ok: 'Room available: {p} play in {c} arena(s).', c_rondas: 'Only {l} free arena(s): they play in {r} rounds.',
  c_cheio: 'All 3 arenas are busy at {h}.', c_sugestoes: 'Times with room:', c_mesmo_assim: 'You can still create it.',
  msg_titulo: 'Messages', msg_nova: 'New message', msg_ph: 'Write something important about this booking (customer request, invoice number, ...)',
  msg_importante: 'Important', msg_enviar: 'Save message', msg_vazio: 'No messages.', msg_cliente: 'Customer (website)', msg_sistema: 'System',
  msg_apagar: 'Delete this message?',
  sec_encomenda: 'Website order', enc_numero: 'Order', enc_estado: 'Website status', enc_pagamento: 'Payment', enc_total: 'Paid on website',
  enc_criada: 'Placed on', enc_paga: 'Paid on', enc_abrir: 'Open in WordPress', enc_oferta: 'Chosen on website',
  sec_checkins: 'Check-ins', sem_checkins: 'Nobody has checked in yet.', sec_registo: 'Record', criada_em: 'Created on', alterada_em: 'Last changed',
  criada_por: 'Created by', feito_por: 'Done by', recebido_por: 'Payment taken by', faturado_por: 'Invoiced by', cancelada_em: 'Cancelled on',
  enc_estados: { pending: 'Pending payment', processing: 'Paid (processing)', 'on-hold': 'On hold', completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded', failed: 'Failed' } as Record<string, string>,
  nav_diario: 'Calendar', nav_lista: 'List', hoje: 'Today', st_bookings: 'Bookings', st_pessoas: 'People', st_faturacao: 'Revenue',
  st_receber: 'To collect', sem_dia: 'No bookings on this day.', pago_tudo: 'Paid', falta: '{v} due', agora: 'Now',
  canceladas: 'Cancelled / No show', pessoas_n: '{n} people', ate: 'until', semana: 'Week', idade_anos: '{n} years old',
  vista_hoje: 'Today', vista_proximas: 'Next 30 days', vista_passadas: 'Past', vista_todas: 'All',
  todos_estados: 'All statuses', pesquisar: 'Search bookings...', vazio: 'No bookings in this view.',
  nomeCliente: 'Customer Name', telefoneCliente: 'Phone', motivoCancelamento: 'Cancellation reason', checkins: 'Check-ins done',
  desconto: 'Discount', produto: 'Product', quantidade: 'Qty', preco: 'Price', taxa: 'VAT', juntar: 'Add', sem_produtos: 'No products yet.',
  escolher_produto: '— Choose product —', valor: 'Amount (€)', metodo: 'Method', nota: 'Note', registar: 'Record payment',
  w_faturar: 'Issue invoice', w_criar_faturar: 'Create and invoice',
  fat_falhou: 'The booking was created, but the invoice was not issued: {e}',
  sec_fatura: 'Invoice', fat_botao: 'Issue invoice', fat_a_emitir: 'Issuing...', fat_nif: 'Tax number (optional)', fat_nome: 'Name on invoice',
  fat_teste: 'Test mode: not reported to the tax office.', fat_sem_caixa: 'An API register must be created in Cloudware before invoices can be issued.',
  fat_ligar: 'Which Cloudware product is this?', fat_escolher: 'Choose...', fat_so_pago: 'The booking must be fully paid before it can be invoiced.',
  fat_confirmar: 'Issue the invoice for {v}? It cannot be deleted. Check that it was not already invoiced at the counter.', fat_pdf: 'Open PDF', fat_etiqueta: 'Test',
  fat_diferente: 'Warning: the invoice total differs from the booking total.', faturada: 'This booking is already invoiced and can no longer be changed here.', fatura: 'Invoice',
  reembolso: 'This is a refund', sem_pagamentos: 'No payments yet.', anular: 'Void', anular_confirmar: 'Void this payment?',
  apagar_confirmar: 'Delete this booking? Usually you should set the status to Cancelled.',
  a_carregar: 'Loading...', erro: 'Something went wrong. Please try again.', obrigatorio: 'Fill in the customer name.',
  data_hora: 'Fill in the date and time.', nao_encontrada: 'Booking not found.', anterior: 'Previous', seguinte: 'Next',
  pagina: 'Page {p} of {n}', tirar: 'Remove', hist_criou: '{u} created the booking', hist_alterou: '{u} changed',
  hist_apagou: '{u} deleted the booking', sem_historico: 'No changes.', sim: 'Yes', nao: 'No',
  tipos: { experience: 'Experience', kids_party: 'Kids party', adult_party: 'Adult party', teambuilding: 'Team Building', school: 'School', room_rental: 'Room rental', other: 'Other', sale: 'Counter sale' },
  origens: { website: 'Website', phone: 'Phone', email: 'Email', walk_in: 'Walk-in', enquiry: 'Enquiry', other: 'Other' },
  metodos: { cash: 'Cash', card: 'Card', mbway: 'MB WAY', transfer: 'Bank transfer', stripe: 'Online (Stripe)', voucher: 'Voucher / Gift card', other: 'Other' },
  p_no_cloudware: 'Also create in Cloudware', p_cat_cloudware: 'Cloudware category', p_tem_stock: 'Has stock', p_stock_inicial: 'Initial stock',
  p_criado: '"{n}" created.', p_criado_pos: '"{n}" created here and in Cloudware.', p_stock_falhou: 'But the stock was not saved: set it in Cloudware.',
  p_todas: 'All', p_stock: 'Stock', p_a_guardar: 'Saving...', p_escolha_cat: 'Choose the Cloudware category.', p_ligado: 'This is in Cloudware. Its name, price and stock there are changed there.',
  p_importar_pos: 'Update from Cloudware', p_importados_pos: '{n} new Cloudware products, {m} updated.',
  st_stock: 'Stock: {n}', st_sem_stock: 'Out of stock',
  p_importar_site: 'Import from website', p_importados: '{n} website products created ({m} already existed).',
  p_categoria: 'Category', p_preco: 'Price incl. VAT (€)', p_taxa: 'VAT rate', p_duracao: 'Duration (min)', p_porPessoa: 'Price per person',
  p_ativo: 'Active', p_codigo: 'Code', p_vazio: 'No products yet. Add what you sell (experiences, parties, menus, bar...).', p_inativo: 'inactive',
  categorias: { experience: 'Experience', party: 'Birthday Parties', teambuilding: 'Team Building', school: 'School', room: 'Room', food: 'Food', snacks: 'Snacks', ice_cream: 'Ice cream', chocolates: 'Chocolates', drinks: 'Drinks / Bar', gift_card: 'Gift card', other: 'Other' },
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

/** Fim da booking: hora + nº de horas */
export function horaFim(hora: string, horas?: number) {
  if (!/^\d{2}:\d{2}$/.test(hora)) return ''
  const [h, m] = hora.split(':').map(Number)
  const t = (h * 60 + m + Math.round((horas || 1) * 60)) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** Cor e fundo de cada tipo de booking (faixa lateral e ícone) */
export const COR_TIPO: Record<string, { faixa: string; fundo: string; texto: string }> = {
  experience: { faixa: 'bg-park-500', fundo: 'bg-park-50', texto: 'text-park-700' },
  kids_party: { faixa: 'bg-pink-400', fundo: 'bg-pink-50', texto: 'text-pink-700' },
  adult_party: { faixa: 'bg-fuchsia-500', fundo: 'bg-fuchsia-50', texto: 'text-fuchsia-700' },
  teambuilding: { faixa: 'bg-indigo-500', fundo: 'bg-indigo-50', texto: 'text-indigo-700' },
  school: { faixa: 'bg-amber-400', fundo: 'bg-amber-50', texto: 'text-amber-700' },
  room_rental: { faixa: 'bg-sky-500', fundo: 'bg-sky-50', texto: 'text-sky-700' },
  other: { faixa: 'bg-gray-400', fundo: 'bg-gray-50', texto: 'text-gray-700' },
}

/** Quem criou, recebeu o dinheiro e faturou (numa linha). */
export type Autores = { criou?: string; recebeu?: string[]; faturou?: string }
export const linhaAutores = (t: TextosBooking, a: Autores = {}) =>
  [a.criou && `${t.feito_por} ${a.criou}`, a.recebeu?.length && `${t.recebido_por} ${a.recebeu.join(', ')}`, a.faturou && `${t.faturado_por} ${a.faturou}`]
    .filter(Boolean).join(' · ')
