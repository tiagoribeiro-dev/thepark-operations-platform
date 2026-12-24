// Leads por ligar: perdidas cuja data ainda está por vir. É para telefonar, nunca para emails em massa (não aceitaram novidades).

/** Só se volta a ligar a quem não disse que não: sem motivo escrito, ou sem resposta aos emails */
export const MOTIVOS_A_LIGAR = ['', 'no_response', null]

const pessoa = (l: { email?: string; telefone?: string }) => l.email || (l.telefone ?? '').replace(/\D/g, '').slice(-9)

/** Cada pessoa aparece uma vez, na data mais próxima, e só se não estiver em "fora" (emails de quem já marcou, está a ser tratado, disse que não ou foi removido) */
export function umaPorPessoa<T extends { email?: string; telefone?: string; dataPretendida: string }>(leads: T[], fora: string[]) {
  const vistas = new Set(fora)
  return [...leads].sort((a, b) => a.dataPretendida.localeCompare(b.dataPretendida)).filter(l => {
    if (vistas.has(pessoa(l))) return false
    vistas.add(pessoa(l))
    return true
  })
}

/** Quem tem outro dia marcado para ligar vai para o fim da lista, até esse dia chegar */
export function adiadasNoFim<T extends { dataLimite?: string }>(leads: T[], hoje: string) {
  const espera = (l: T) => (l.dataLimite ?? '') > hoje
  return [...leads.filter(l => !espera(l)), ...leads.filter(espera).sort((a, b) => a.dataLimite!.localeCompare(b.dataLimite!))]
}
