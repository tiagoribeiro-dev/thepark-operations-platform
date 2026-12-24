// Lista para ligar: leads perdidas cuja data ainda está por vir. É para telefonar, nunca para emails em massa (não aceitaram novidades).

/** Só se volta a ligar a quem não disse que não: sem motivo escrito, ou sem resposta aos emails */
export const MOTIVOS_A_LIGAR = ['', 'no_response', null]

type Lead = { email?: string; telefone?: string; dataPretendida: string; dataLimite?: string }
const pessoa = (l: { email?: string; telefone?: string }) => l.email || (l.telefone ?? '').replace(/\D/g, '').slice(-9)

/** Cada pessoa aparece uma vez, na data mais próxima, e só se não estiver em "fora" (emails de quem já marcou, está a ser tratado ou disse que não).
 *  Quem pediu para ligar noutro dia fica em "depois" até esse dia chegar. */
export function separarParaLigar<T extends Lead>(leads: T[], fora: string[], hoje: string) {
  const vistas = new Set(fora)
  const lista = [...leads].sort((a, b) => a.dataPretendida.localeCompare(b.dataPretendida)).filter(l => {
    if (vistas.has(pessoa(l))) return false
    vistas.add(pessoa(l))
    return true
  })
  const espera = (l: T) => (l.dataLimite ?? '') > hoje
  return { agora: lista.filter(l => !espera(l)), depois: lista.filter(espera).sort((a, b) => a.dataLimite!.localeCompare(b.dataLimite!)) }
}
