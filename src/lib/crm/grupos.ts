// Regras das festas de aniversário e dos team buildings (23/12/2026), partilhadas entre a nova reserva e a pré-reserva.
export const MIN_GRUPO = 12
export const DESCONTO_GRUPO = 19 // a partir daqui a experiência tem 10% (nos escalões dos Products) e não se junta a códigos
export const TB_SOB_CONSULTA = 30 // team building a partir daqui: preço sob consulta
export const MENUS_FESTA = ['menu-cake', 'menu-no-cake']
// Packs de bebidas (Products), com e sem espumante: "bar-aberto…" conta o tempo, "bebidas…" conta 2 bebidas por pessoa
// As 2 horas não estão no site: combinam-se com o Zé e escolhem-se ao fazer a reserva
export const PRODUTOS_PACK = ['bebidas', 'bebidas-espumante', 'bar-aberto', 'bar-aberto-espumante', 'bar-aberto-2h', 'bar-aberto-2h-espumante']
/** O copo de espumante: não se vende à parte, só se regista a quem tem um pack com espumante */
export const ESPUMANTE = 'espumante'
/** O que não se pode registar como bebida servida num pack */
export const naoServe = (comEspumante: boolean) => (comEspumante ? PRODUTOS_PACK : [...PRODUTOS_PACK, ESPUMANTE])

type Item = { produto: { categoria: string; codigo?: string }; quantidade: number }
export const eGrupo = (itens: Item[]) => itens.some(x => ['party', 'teambuilding'].includes(x.produto.categoria))

/** O que falta para ser festa ou team building ('' = nada). Com menos pessoas marca-se uma experiência normal. */
export function faltaAoGrupo(itens: Item[], pessoas: number): '' | 'pessoas' | 'menus' {
  if (!eGrupo(itens)) return ''
  if (pessoas < MIN_GRUPO) return 'pessoas'
  // Um menu por pessoa (com ou sem bolo, podem misturar-se)
  const menus = itens.filter(x => MENUS_FESTA.includes(x.produto.codigo ?? '')).reduce((s, x) => s + x.quantidade, 0)
  return itens.some(x => x.produto.categoria === 'party') && menus < pessoas ? 'menus' : ''
}
