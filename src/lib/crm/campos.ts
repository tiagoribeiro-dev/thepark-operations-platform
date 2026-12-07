// Campos de jogo VR: 3 campos, até 6 jogadores cada, sessões de 45 min.
// Um grupo fica com os campos só para ele; se não couber, joga em rondas.
export const CAMPOS = 3
export const POR_CAMPO = 6
export const SESSAO_MIN = 45

export type Ocupacao = { hora: string; pessoas: number }

const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Quantos campos precisa um grupo e quantas rondas faz quando tem todos os campos livres
export function camposDoGrupo(pessoas: number) {
  const precisa = Math.max(1, Math.ceil(pessoas / POR_CAMPO))
  const campos = Math.min(CAMPOS, precisa)
  return { precisa, campos, rondas: Math.ceil(precisa / campos) }
}

// Campos ocupados no pior momento entre [inicio, inicio+45)
export function camposOcupados(reservas: Ocupacao[], hora: string) {
  const ini = min(hora)
  let pior = 0
  for (let m = ini; m < ini + SESSAO_MIN; m += 5) {
    let n = 0
    for (const r of reservas) {
      const g = camposDoGrupo(r.pessoas)
      const a = min(r.hora)
      if (m >= a && m < a + g.rondas * SESSAO_MIN) n += g.campos
    }
    pior = Math.max(pior, n)
  }
  return Math.min(CAMPOS, pior)
}

// Como fica um grupo novo àquela hora: livres, rondas que vai fazer (0 = não há campo)
export function verHora(reservas: Ocupacao[], hora: string, pessoas: number) {
  const livres = CAMPOS - camposOcupados(reservas, hora)
  const { precisa } = camposDoGrupo(pessoas)
  return { livres, precisa, rondas: livres ? Math.ceil(precisa / livres) : 0 }
}

// Horas (de 15 em 15) mais perto da pedida em que o grupo cabe todo de uma vez
export function horasLivres(reservas: Ocupacao[], hora: string, pessoas: number, quantas = 4, de = '10:00', ate = '23:00') {
  const pedida = min(hora)
  const { precisa } = camposDoGrupo(pessoas)
  const lista: number[] = []
  for (let m = min(de); m <= min(ate); m += 15) if (m !== pedida && CAMPOS - camposOcupados(reservas, hhmm(m)) >= Math.min(precisa, CAMPOS)) lista.push(m)
  return lista.sort((a, b) => Math.abs(a - pedida) - Math.abs(b - pedida) || a - b).slice(0, quantas).sort((a, b) => a - b).map(hhmm)
}

// Cabe o grupo todo a começar a esta hora? (com as rondas todas que precisa de fazer)
export function cabe(reservas: Ocupacao[], hora: string, pessoas: number) {
  const { campos, rondas } = camposDoGrupo(pessoas)
  for (let r = 0; r < rondas; r++) if (CAMPOS - camposOcupados(reservas, hhmm(min(hora) + r * SESSAO_MIN)) < campos) return false
  return true
}

// Horas (de 15 em 15) em que o grupo não cabe: é o que o site mostra como esgotado
export function horasCheias(reservas: Ocupacao[], pessoas: number, de = '10:00', ate = '20:00') {
  const lista: string[] = []
  for (let m = min(de); m <= min(ate); m += 15) if (!cabe(reservas, hhmm(m), pessoas)) lista.push(hhmm(m))
  return lista
}
