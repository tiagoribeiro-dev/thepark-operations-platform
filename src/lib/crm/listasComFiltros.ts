/** As listas que se lembram dos filtros de cada pessoa */
export const LISTAS = ['leads', 'contas', 'reservas', 'checkin', 'dashboards', 'dashboards_periodo', 'marketing', 'marketing_periodo', 'cartoes', 'vouchers', 'produtos', 'seguranca', 'financeira', 'financeira_periodo'] as const
export type Lista = (typeof LISTAS)[number]
