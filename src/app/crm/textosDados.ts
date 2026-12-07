// Textos das páginas Check-in e Dashboards.
import { useLanguage } from '@/context/LanguageContext'

const pt = {
  a_carregar: 'A carregar...', erro: 'Não foi possível carregar. Tente outra vez.', sem_dados: 'Sem dados neste período.',
  vs_antes: 'vs. período anterior', ver_numeros: 'Ver números', ver_grafico: 'Ver gráfico',
  dias: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], total: 'Total', todos: 'Todos', sem_nome: '(por preencher)',
  // Filtros
  periodo: 'Período', de: 'De', ate: 'Até',
  periodos: { mes: 'Este mês', passado: 'Mês passado', d30: 'Últimos 30 dias', d90: 'Últimos 90 dias', ano: 'Este ano', anoPassado: 'Ano passado', outro: 'Outras datas' } as Record<string, string>,
  f_cliente: 'Tipo de cliente', f_origem: 'Origem', f_responsavel: 'Responsável', f_tipo: 'Atividade',
  // Leads
  d_titulo: 'Dashboards', tab_leads: 'Gestão de leads', tab_reservas: 'Reservas',
  l_recebidas: 'Leads recebidas', l_contacto: 'Tempo médio até ao 1.º contacto', l_24h: 'Contactadas em 24 horas', l_conversao: 'Taxa de conversão',
  l_conversao_nota: '{v} das que já fecharam', l_ganhar: 'Tempo médio até ganhar', l_ganhas: 'Ganhas', l_perdidas: 'Perdidas', l_abertas: 'Em aberto agora', l_paradas7: 'Paradas há mais de 7 dias',
  l_funil: 'Funil', l_funil_nota: 'Quantas leads chegaram a cada fase (% de todas · % da fase anterior)',
  l_meses: 'Leads por mês', l_fases: 'Onde estão agora as leads do período', l_tempos: 'Dias que ficam em cada fase', l_tempos_nota: 'Média, pelas mudanças de fase registadas',
  l_paradas: 'Leads em aberto sem ninguém mexer', l_dias_mais: '{n} dias ou mais', l_dias_entre: '{a} a {b} dias', l_dias_um: '{n} dias', l_dias_zero: 'Hoje ou ontem',
  l_lista_paradas: 'As mais paradas', l_data_passada: 'Em aberto, mas a data do jogo já passou', l_nenhuma: 'Nenhuma.',
  l_motivos: 'Porque se perderam', l_perdas_fase: 'Em que fase se perderam', l_origem: 'De onde vêm', l_evento: 'Tipo de evento', l_cliente: 'Empresas e particulares',
  l_responsavel: 'Por responsável', l_campanha: 'Campanhas', l_formulario: 'Formulários do site', l_semana: 'Dia da semana em que chegam', l_horas: 'Hora a que chegam',
  l_trabalho: 'O que cada pessoa fez', l_trabalho_nota: 'Chamadas, emails e tarefas no período',
  c_nome: 'Nome', c_lead: 'Lead', c_fase: 'Fase', c_dias: 'Dias', c_data: 'Data', c_recebidas: 'Recebidas', c_ganhas: 'Ganhas', c_perdidas: 'Perdidas', c_abertas: 'Abertas', c_conversao: 'Conversão', c_contacto: '1.º contacto',
  c_chamadas: 'Chamadas', c_atendidas: 'Atendidas', c_emails: 'Emails', c_notas: 'Notas', c_tarefas: 'Tarefas', c_feitas: 'Feitas', c_atrasadas: 'Atrasadas',
  un_horas: '{n} h', un_dias: '{n} dias', un_min: '{n} min',
  // Reservas
  r_n: 'Reservas', r_pessoas: 'Participantes', r_valor: 'Valor das reservas', r_sem_iva: '{v} sem IVA', r_pago: 'Já pago', r_receber: 'Por receber', r_ticket: 'Ticket médio por reserva', r_por_pessoa: 'Valor por participante',
  r_media: 'Participantes por reserva', r_vendas: 'Vendas ao balcão', r_vendas_n: '{n} vendas', r_cancel: 'Canceladas ou não vieram', r_cancel_nota: '{a} canceladas, {b} não vieram', r_ocupacao: 'Ocupação dos campos', r_ocupacao_nota: 'Contando 10 horas por dia',
  r_antecedencia: 'Marcam com antecedência de', r_desconto: 'Descontos dados', r_novos: 'Clientes novos', r_voltaram: '{n} já tinham vindo',
  r_antigas: '{n} reservas deste período vieram do BookNow: contam nas reservas e participantes, mas não têm valores.',
  r_meses_n: 'Reservas por mês', r_meses_valor: 'Valor por mês', r_meses_pessoas: 'Participantes por mês',
  r_atividades: 'Por atividade', r_peso: 'Peso', r_c_valor: 'Valor', r_c_media: 'Média pessoas', r_c_ticket: 'Ticket médio', r_c_pp: 'Por pessoa', r_atividade: 'Atividade',
  r_festas: 'Aniversários', r_festas_nota: 'Quantidade e valor vendidos', r_uteis: 'Dias úteis', r_fds: 'Fim de semana e feriados', r_festas_n: 'Festas',
  r_partes: { experiencia: 'Experiência', comBolo: 'Menu com bolo', semBolo: 'Menu sem bolo', proprio: 'Lanche próprio', outros: 'Outros' } as Record<string, string>,
  r_mapa: 'A que horas vêm', r_mapa_nota: 'Participantes por dia da semana e hora de início',
  r_produtos: 'O que mais se vende', r_produtos_nota: 'Reservas e balcão, por valor', r_produto: 'Produto', r_qtd: 'Qtd.', r_categorias: 'Por categoria', r_metodos: 'Como pagam', r_metodos_nota: 'Pagamentos recebidos no período',
  r_iva: 'IVA', r_iva_taxa: 'Taxa', r_iva_base: 'Sem IVA', r_iva_valor: 'IVA', r_origem: 'Por onde marcam', r_cliente: 'Empresas e particulares', r_equipa: 'Quem marcou ou vendeu', r_site: 'Website',
  r_codigos: 'Códigos promocionais', r_codigo: 'Código', r_c_desconto: 'Desconto', r_auto: 'Autoconsumo da equipa', r_auto_nota: 'Valor a preço de venda',
  // Check-in
  ci_titulo: 'Check-in', ci_desc: 'Todas as pessoas que fizeram check-in, sem repetidos.', ci_pessoas: 'Pessoas', ci_checkins: 'Check-ins', ci_novas: 'Vieram pela 1.ª vez', ci_voltaram: 'Já voltaram', ci_por_reserva: 'Check-ins por reserva',
  ci_periodos: { '0': 'Sempre', '7': 'Últimos 7 dias', '30': 'Últimos 30 dias', '90': 'Últimos 3 meses', '365': 'Último ano' } as Record<string, string>,
  ci_procurar: 'Procurar por nome, email ou telefone', ci_ultima: 'Última visita', ci_visitas: 'Visitas', ci_contacto: 'Contacto', ci_nascimento: 'Nascimento', ci_cidade: 'Cidade', ci_recentes: 'Mais recentes', ci_mais_visitas: 'Mais visitas',
  ci_meses: 'Check-ins por mês', ci_cidades: 'De onde são', ci_fontes: 'Como nos conheceram', ci_idades: 'Idades', ci_trouxe: 'Quem trouxe mais pessoas', ci_vazio: 'Ninguém encontrado.', ci_anterior: 'Anterior', ci_seguinte: 'Seguinte',
  ci_tipos: { birthday: 'Aniversário', teambuilding: 'Team building', experiencia: 'Experiência' } as Record<string, string>,
}

const en: typeof pt = {
  a_carregar: 'Loading...', erro: 'Could not load. Please try again.', sem_dados: 'No data in this period.',
  vs_antes: 'vs. previous period', ver_numeros: 'Show numbers', ver_grafico: 'Show chart',
  dias: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], total: 'Total', todos: 'All', sem_nome: '(not filled in)',
  periodo: 'Period', de: 'From', ate: 'To',
  periodos: { mes: 'This month', passado: 'Last month', d30: 'Last 30 days', d90: 'Last 90 days', ano: 'This year', anoPassado: 'Last year', outro: 'Other dates' },
  f_cliente: 'Customer type', f_origem: 'Source', f_responsavel: 'Owner', f_tipo: 'Activity',
  d_titulo: 'Dashboards', tab_leads: 'Lead management', tab_reservas: 'Bookings',
  l_recebidas: 'Leads received', l_contacto: 'Average time to 1st contact', l_24h: 'Contacted within 24 hours', l_conversao: 'Conversion rate',
  l_conversao_nota: '{v} of the closed ones', l_ganhar: 'Average time to win', l_ganhas: 'Won', l_perdidas: 'Lost', l_abertas: 'Open now', l_paradas7: 'Stalled for over 7 days',
  l_funil: 'Funnel', l_funil_nota: 'How many leads reached each stage (% of all · % of previous stage)',
  l_meses: 'Leads per month', l_fases: 'Where this period\'s leads are now', l_tempos: 'Days spent in each stage', l_tempos_nota: 'Average, from recorded stage changes',
  l_paradas: 'Open leads nobody has touched', l_dias_mais: '{n} days or more', l_dias_entre: '{a} to {b} days', l_dias_um: '{n} days', l_dias_zero: 'Today or yesterday',
  l_lista_paradas: 'Most stalled', l_data_passada: 'Open, but the play date has passed', l_nenhuma: 'None.',
  l_motivos: 'Why they were lost', l_perdas_fase: 'Stage where they were lost', l_origem: 'Where they come from', l_evento: 'Event type', l_cliente: 'Companies and individuals',
  l_responsavel: 'By owner', l_campanha: 'Campaigns', l_formulario: 'Website forms', l_semana: 'Weekday they arrive', l_horas: 'Time they arrive',
  l_trabalho: 'What each person did', l_trabalho_nota: 'Calls, emails and tasks in the period',
  c_nome: 'Name', c_lead: 'Lead', c_fase: 'Stage', c_dias: 'Days', c_data: 'Date', c_recebidas: 'Received', c_ganhas: 'Won', c_perdidas: 'Lost', c_abertas: 'Open', c_conversao: 'Conversion', c_contacto: '1st contact',
  c_chamadas: 'Calls', c_atendidas: 'Answered', c_emails: 'Emails', c_notas: 'Notes', c_tarefas: 'Tasks', c_feitas: 'Done', c_atrasadas: 'Overdue',
  un_horas: '{n} h', un_dias: '{n} days', un_min: '{n} min',
  r_n: 'Bookings', r_pessoas: 'Participants', r_valor: 'Bookings value', r_sem_iva: '{v} excl. VAT', r_pago: 'Already paid', r_receber: 'To collect', r_ticket: 'Average ticket per booking', r_por_pessoa: 'Value per participant',
  r_media: 'Participants per booking', r_vendas: 'Counter sales', r_vendas_n: '{n} sales', r_cancel: 'Cancelled or no-show', r_cancel_nota: '{a} cancelled, {b} no-show', r_ocupacao: 'Arena occupancy', r_ocupacao_nota: 'Counting 10 hours a day',
  r_antecedencia: 'Booked in advance by', r_desconto: 'Discounts given', r_novos: 'New customers', r_voltaram: '{n} had come before',
  r_antigas: '{n} bookings in this period came from BookNow: they count as bookings and participants, but have no values.',
  r_meses_n: 'Bookings per month', r_meses_valor: 'Value per month', r_meses_pessoas: 'Participants per month',
  r_atividades: 'By activity', r_peso: 'Share', r_c_valor: 'Value', r_c_media: 'Avg. people', r_c_ticket: 'Avg. ticket', r_c_pp: 'Per person', r_atividade: 'Activity',
  r_festas: 'Birthday parties', r_festas_nota: 'Quantity and value sold', r_uteis: 'Weekdays', r_fds: 'Weekends and holidays', r_festas_n: 'Parties',
  r_partes: { experiencia: 'Experience', comBolo: 'Menu with cake', semBolo: 'Menu without cake', proprio: 'Own food', outros: 'Other' },
  r_mapa: 'When they come', r_mapa_nota: 'Participants by weekday and start time',
  r_produtos: 'Best sellers', r_produtos_nota: 'Bookings and counter, by value', r_produto: 'Product', r_qtd: 'Qty', r_categorias: 'By category', r_metodos: 'How they pay', r_metodos_nota: 'Payments received in the period',
  r_iva: 'VAT', r_iva_taxa: 'Rate', r_iva_base: 'Excl. VAT', r_iva_valor: 'VAT', r_origem: 'How they book', r_cliente: 'Companies and individuals', r_equipa: 'Who booked or sold', r_site: 'Website',
  r_codigos: 'Promo codes', r_codigo: 'Code', r_c_desconto: 'Discount', r_auto: 'Staff consumption', r_auto_nota: 'Value at selling price',
  ci_titulo: 'Check-in', ci_desc: 'Everyone who checked in, with no duplicates.', ci_pessoas: 'People', ci_checkins: 'Check-ins', ci_novas: 'First-time visitors', ci_voltaram: 'Came back', ci_por_reserva: 'Check-ins per booking',
  ci_periodos: { '0': 'All time', '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 3 months', '365': 'Last year' },
  ci_procurar: 'Search by name, email or phone', ci_ultima: 'Last visit', ci_visitas: 'Visits', ci_contacto: 'Contact', ci_nascimento: 'Date of birth', ci_cidade: 'City', ci_recentes: 'Most recent', ci_mais_visitas: 'Most visits',
  ci_meses: 'Check-ins per month', ci_cidades: 'Where they are from', ci_fontes: 'How they found us', ci_idades: 'Ages', ci_trouxe: 'Who brought the most people', ci_vazio: 'Nobody found.', ci_anterior: 'Previous', ci_seguinte: 'Next',
  ci_tipos: { birthday: 'Birthday', teambuilding: 'Team building', experiencia: 'Experience' },
}

export type TextosDados = typeof pt
export function useTextosDados(): TextosDados {
  return useLanguage().language === 'en' ? en : pt
}
