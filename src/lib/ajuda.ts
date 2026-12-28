// Que parte do Manual explica cada página (o botão "Ajuda" das Reservas e do CRM). Do mais específico para o mais geral.
const PARTES: [string, string][] = [
  ['/bookings/new', 'reserva-nova'],
  ['/bookings/sell', 'vender-venda'],
  ['/bookings/calendar', 'dia-calendario'],
  ['/bookings/list', 'dia-lista'],
  ['/bookings/codes', 'vender-codigos'],
  ['/bookings/gift-cards', 'vender-cartao-usar'],
  ['/bookings/commissions', 'comissoes'],
  ['/bookings/products', 'vender'],
  ['/bookings/slots', 'reserva-hora'],
  ['/bookings/caixa', 'vender-caixa'],
  ['/bookings/', 'reserva-pagina'],
  ['/bookings', 'dia'],
  ['/crm/leads/new', 'leads-nova'],
  ['/crm/leads/', 'leads-pagina'],
  ['/crm/leads', 'leads-lista'],
]
export const ajudaDaPagina = (pathname: string) => PARTES.find(([p]) => pathname.startsWith(p))?.[1] ?? 'leads'
