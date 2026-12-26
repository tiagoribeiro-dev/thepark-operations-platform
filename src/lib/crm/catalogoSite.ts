// O que se vende no site thepark.pt (WooCommerce + formulário de reserva do tema), visto a 03/12/2026.
// Serve para criar os Products de uma vez e para ligar as encomendas do site aos Products.
// Preços com IVA, em cêntimos. "codigo" = chave da oferta no site (tp_offer) ou do extra.

import { fimDeSemana } from './feriados'
import type { Escalao } from './precos'

export type ItemCatalogo = {
  codigo: string; nome: string; categoria: string; precoCentimos: number; taxaIva: number
  duracaoMinutos: number; porPessoa: boolean; escaloes?: Escalao[]
}

const EXPERIENCIAS: [string, string][] = [
  ['the-break-in', 'The Break-In'], ['mask-of-the-pharaoh', 'Mask of the Pharaoh'], ['dont-scream', 'Don’t Scream'],
  ['roboclash', 'Roboclash'], ['nanoclash-focus', 'NanoClash Focus'], ['mission-planet-x', 'Mission Planet X'],
  ['abyss-vault', 'Abyss Vault'],
]

const DESCONTO_DE = 19 // festas e team building: 10% a partir daqui, só na experiência (os menus não)

export const CATALOGO_SITE: ItemCatalogo[] = [
  ...EXPERIENCIAS.map(([codigo, nome]) => ({ codigo, nome, categoria: 'experience', precoCentimos: 2250, taxaIva: 23, duracaoMinutos: 60, porPessoa: true })),
  { codigo: 'carnival-showdown', nome: 'Carnival Showdown', categoria: 'experience', precoCentimos: 750, taxaIva: 23, duracaoMinutos: 15, porPessoa: true },
  { codigo: 'play-again', nome: 'Play Again', categoria: 'experience', precoCentimos: 1500, taxaIva: 23, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'aniversarios-semana', nome: 'Festa de Aniversário — semana', categoria: 'party', precoCentimos: 1600, taxaIva: 23, duracaoMinutos: 105, porPessoa: true, escaloes: [{ de: DESCONTO_DE, precoCentimos: 1440 }] },
  { codigo: 'aniversarios-fim-de-semana', nome: 'Festa de Aniversário — fim de semana e feriados', categoria: 'party', precoCentimos: 2000, taxaIva: 23, duracaoMinutos: 105, porPessoa: true, escaloes: [{ de: DESCONTO_DE, precoCentimos: 1800 }] },
  { codigo: 'menu-cake', nome: 'Menu de aniversário com bolo', categoria: 'food', precoCentimos: 650, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'menu-no-cake', nome: 'Menu de aniversário sem bolo', categoria: 'food', precoCentimos: 450, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'bebidas', nome: 'Pack de 2 bebidas', categoria: 'drinks', precoCentimos: 349, taxaIva: 23, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'bebidas-espumante', nome: 'Pack de 2 bebidas com espumante', categoria: 'drinks', precoCentimos: 499, taxaIva: 23, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'bar-aberto', nome: '1 hora de bar aberto', categoria: 'drinks', precoCentimos: 1230, taxaIva: 23, duracaoMinutos: 60, porPessoa: true },
  { codigo: 'bar-aberto-espumante', nome: '1 hora de bar aberto com espumante', categoria: 'drinks', precoCentimos: 1499, taxaIva: 23, duracaoMinutos: 60, porPessoa: true },
  // Só no Office, a pedido
  { codigo: 'bar-aberto-2h', nome: '2 horas de bar aberto', categoria: 'drinks', precoCentimos: 2460, taxaIva: 23, duracaoMinutos: 120, porPessoa: true },
  { codigo: 'bar-aberto-2h-espumante', nome: '2 horas de bar aberto com espumante', categoria: 'drinks', precoCentimos: 2998, taxaIva: 23, duracaoMinutos: 120, porPessoa: true },
  { codigo: 'coffee-break', nome: 'Coffee Break', categoria: 'food', precoCentimos: 1367, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'sandochas', nome: 'Almoço Sandochas', categoria: 'food', precoCentimos: 2271, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'sandochas-vegan', nome: 'Sandochas Vegan', categoria: 'food', precoCentimos: 2271, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'volante', nome: 'Almoço Volante', categoria: 'food', precoCentimos: 2763, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'volante-vegan', nome: 'Volante Vegan', categoria: 'food', precoCentimos: 2763, taxaIva: 13, duracaoMinutos: 0, porPessoa: true },
  { codigo: 'team-building', nome: 'Team Building', categoria: 'teambuilding', precoCentimos: 2250, taxaIva: 23, duracaoMinutos: 120, porPessoa: true, escaloes: [{ de: DESCONTO_DE, precoCentimos: 2025 }] },
  { codigo: 'visitas-estudo', nome: 'Visita de Estudo — escolas e ATL', categoria: 'school', precoCentimos: 1600, taxaIva: 23, duracaoMinutos: 90, porPessoa: true },
  { codigo: 'sala-reuniao', nome: 'Sala de Reunião — dia', categoria: 'room', precoCentimos: 6500, taxaIva: 23, duracaoMinutos: 600, porPessoa: false },
  { codigo: 'sala-formacao', nome: 'Sala de Formação — dia', categoria: 'room', precoCentimos: 15000, taxaIva: 23, duracaoMinutos: 600, porPessoa: false },
  { codigo: 'coworking', nome: 'Coworking — hora', categoria: 'room', precoCentimos: 2000, taxaIva: 23, duracaoMinutos: 60, porPessoa: false },
  // De 1 a 10 participantes, como no site. O de 1 fica com o código antigo: é a ele que as compras do site se ligam
  ...Array.from({ length: 10 }, (_, i) => ({ codigo: i ? `cartao-presente-${i + 1}` : 'cartao-presente', nome: `Cartão presente — ${i + 1} participante${i ? 's' : ''}`, categoria: 'gift_card', precoCentimos: 2250 * (i + 1), taxaIva: 23, duracaoMinutos: 0, porPessoa: false })),
  { codigo: 'free-try-out', nome: 'Free try-out', categoria: 'experience', precoCentimos: 0, taxaIva: 23, duracaoMinutos: 15, porPessoa: true },
]

/** Ofertas do formulário de reserva do site -> tipo de Booking e duração (horas) */
export function tipoDaOferta(oferta: string, pessoas: number): { tipo: string; horas: number } {
  if (oferta === 'aniversarios') return { tipo: 'kids_party', horas: pessoas > 18 ? 2 : 1.5 }
  if (oferta.startsWith('team-building') || oferta === 'eventos') return { tipo: 'teambuilding', horas: 2 }
  if (oferta === 'visitas-estudo') return { tipo: 'school', horas: 1.5 }
  if (oferta.startsWith('sala') || oferta === 'salas') return { tipo: 'room_rental', horas: 1 }
  if (oferta === 'carnival-showdown') return { tipo: 'experience', horas: 0.25 }
  return { tipo: 'experience', horas: 1 }
}

/** Oferta do site -> código do Product (as festas têm um para a semana e outro para o fim de semana; os packs de team building são o mesmo) */
export const produtoDaOferta = (oferta: string, data: string) => (oferta === 'aniversarios' ? `aniversarios-${fimDeSemana(data) ? 'fim-de-semana' : 'semana'}` : oferta.startsWith('team-building') ? 'team-building' : oferta)

/** Ofertas do formulário de reserva do site: nome que fica na encomenda ("Experiência / produto") -> chave */
export const OFERTAS_SITE: Record<string, string> = {
  'the-break-in': 'The Break-In', 'mask-of-the-pharaoh': 'Mask of the Pharaoh', 'dont-scream': 'Don’t Scream',
  roboclash: 'Roboclash', 'nanoclash-focus': 'NanoClash Focus', 'mission-planet-x': 'Mission Planet X',
  'abyss-vault': 'Abyss Vault', 'carnival-showdown': 'Carnival Showdown', aniversarios: 'Festa de Aniversário',
  'team-building': 'Team Building', 'team-building-12-29': 'Team Building — 12 a 29 participantes',
  // Os nomes de antes de 23/12/2026, para as reservas já feitas
  'team-building-ate-25': 'Team Building — 10 a 25 participantes', 'team-building-26-40': 'Team Building — 26 a 40 participantes', salas: 'Aluguer de Salas',
  'sala-formacao': 'Sala de Formação', 'sala-reuniao': 'Sala de Reunião',
}

const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** "Mission Planet X" -> "mission-planet-x" (ou '' se não for uma oferta conhecida) */
export function ofertaPeloNome(nome: string): string {
  const n = simples(nome)
  return Object.entries(OFERTAS_SITE).find(([, v]) => simples(v) === n)?.[0] ?? ''
}

export const CARTAO_PRESENTE_WOO = 1113 // não é reserva: fica como venda
/** Produtos do WooCommerce (ID) -> código do Product */
export const PRODUTOS_WOO: Record<number, string> = {
  1089: 'play-again', 1106: 'bebidas', 1107: 'bar-aberto', 1267: 'bebidas-espumante', 1268: 'bar-aberto-espumante', 1108: 'coffee-break',
  1109: 'sandochas', 1110: 'sandochas-vegan', 1111: 'volante', 1112: 'volante-vegan',
  1133: 'menu-cake', 1134: 'menu-no-cake', [CARTAO_PRESENTE_WOO]: 'cartao-presente',
}
