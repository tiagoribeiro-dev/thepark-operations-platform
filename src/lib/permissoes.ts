// Roles e "quadrados" (botões do portal) que cada pessoa pode ver e usar.
// Partilhado entre o browser, as APIs e o middleware: não importar aqui nada só de servidor.

export type Role = 'admin' | 'manager' | 'marketing' | 'host'
export const ROLES: Role[] = ['host', 'marketing', 'manager', 'admin']

/** Converte a role guardada na base de dados. 'employee' (o nome antigo) passa a 'host'. */
export function normalizarRole(role: unknown): Role {
  if (ROLES.includes(role as Role)) return role as Role
  return 'host' // 'employee' antigo ou sem role
}

/** Admins, managers e marketing não fazem turnos: não aparecem no horário, nas trocas nem nas horas. */
export function foraDoHorario(role: unknown) {
  return normalizarRole(role) !== 'host'
}

/** Admins e managers veem e distribuem todas as leads; os outros (Host, Marketing) só veem as suas. */
export const eGestor = (role: unknown) => ['admin', 'manager'].includes(normalizarRole(role))

/** No CRM os funcionários só têm o Início e as Leads: as outras páginas são para admins e managers. */
export const crmSoGestores = (pathname: string) => /^\/crm\/(?!leads(\/|$))/.test(pathname)

/** Nas Bookings, os Produtos (preços, stock, categorias) também são só para admins e managers. */
export const bookingsSoGestores = (pathname: string) => /^\/bookings\/(products|slots)(\/|$)/.test(pathname)

// Todos os quadrados do portal
export type Quadrado =
  | 'reservas'
  | 'checkin'
  | 'funcionarios'
  | 'adminpanel'
  | 'disponibilidade'
  | 'horario'
  | 'clientes'
  | 'horas'
  | 'criarHorarios'
  | 'crm'
  | 'bookings'
  | 'marketing'
  | 'minhasHoras'

export const HREF: Record<Quadrado, string> = {
  reservas: '/gestao-reserva',
  checkin: '/portal/checkin',
  funcionarios: '/funcionarios',
  adminpanel: '/adminpanel',
  disponibilidade: '/disponibilidade',
  horario: '/horario',
  clientes: '/portal/clientes',
  horas: '/gestao-horas',
  criarHorarios: '/criar-horarios',
  crm: '/crm',
  bookings: '/bookings',
  marketing: '/marketing',
  minhasHoras: '/minhas-horas',
}

// Os de sempre: Hosts e Managers veem-nos, não se podem tirar
export const QUADRADOS_BASE: Quadrado[] = ['reservas', 'checkin', 'disponibilidade', 'horario', 'minhasHoras']

/** Os quadrados que vêm com a role e não se tiram. Marketing só tem o CRM e o Marketing; o resto o admin dá-lhe se quiser. */
export const quadradosDaRole = (role: unknown): Quadrado[] => (normalizarRole(role) === 'marketing' ? ['crm', 'marketing'] : QUADRADOS_BASE)

// Ordem em que aparecem no portal "simples" (Host/Manager)
export const ORDEM_QUADRADOS: Quadrado[] = [
  'reservas', 'checkin', 'funcionarios', 'adminpanel',
  'disponibilidade', 'horario', 'minhasHoras', 'clientes', 'horas', 'criarHorarios', 'crm', 'bookings', 'marketing',
]

// Grupos (as secções grandes do portal dos admins e do menu de permissões)
export type Grupo = 'rh' | 'administracao' | 'comercial' | 'marketing'
export const GRUPOS: Record<Grupo, Quadrado[]> = {
  rh: ['reservas', 'disponibilidade', 'horario', 'minhasHoras', 'horas', 'criarHorarios'],
  administracao: ['checkin', 'funcionarios', 'clientes', 'adminpanel'],
  comercial: ['crm', 'bookings'],
  marketing: ['marketing'],
}

/** Limpa a lista vinda do browser/base de dados: só quadrados válidos, sem repetidos (os de base também, para a role Marketing). */
export function normalizarPermissoes(lista: unknown): Quadrado[] {
  if (!Array.isArray(lista)) return []
  return ORDEM_QUADRADOS.filter(q => lista.includes(q))
}

/** Pode esta pessoa ver/usar este quadrado? */
export function podeVer(role: unknown, permissoes: unknown, quadrado: Quadrado): boolean {
  if (normalizarRole(role) === 'admin') return true
  if (quadradosDaRole(role).includes(quadrado)) return true
  return normalizarPermissoes(permissoes).includes(quadrado)
}

/** Quadrados que a pessoa vê, pela ordem do portal. */
export function quadradosVisiveis(role: unknown, permissoes: unknown): Quadrado[] {
  return ORDEM_QUADRADOS.filter(q => podeVer(role, permissoes, q))
}

/** Que quadrado protege esta página? (para o middleware) */
export function quadradoDaPagina(pathname: string): Quadrado | null {
  for (const q of ORDEM_QUADRADOS) {
    const href = HREF[q]
    if (pathname === href || pathname.startsWith(href + '/')) return q
  }
  return null
}
