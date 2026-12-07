// Campos de jogo VR: 3 campos, até 6 jogadores cada, sessões de 45 min.
// Um grupo fica com os campos só para ele; se não couber, joga em rondas.
export const CAMPOS = 3
export const POR_CAMPO = 6
export const SESSAO_MIN = 45

// minutos = duração marcada à mão; sem isso são 45 min por ronda
export type Ocupacao = { hora: string; pessoas: number; minutos?: number }

export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Quantos campos precisa um grupo e quantas rondas faz quando tem todos os campos livres
export function camposDoGrupo(pessoas: number) {
  const precisa = Math.max(1, Math.ceil(pessoas / POR_CAMPO))
  const campos = Math.min(CAMPOS, precisa)
  return { precisa, campos, rondas: Math.ceil(precisa / campos) }
}

const duracao = (r: Ocupacao) => r.minutos || camposDoGrupo(r.pessoas).rondas * SESSAO_MIN

// Campos ocupados no pior momento entre [inicio, inicio+durante)
export function camposOcupados(reservas: Ocupacao[], hora: string, durante = SESSAO_MIN) {
  const ini = minutos(hora)
  let pior = 0
  for (let m = ini; m < ini + durante; m += 5) {
    let n = 0
    for (const r of reservas) {
      const a = minutos(r.hora)
      if (m >= a && m < a + duracao(r)) n += camposDoGrupo(r.pessoas).campos
    }
    pior = Math.max(pior, n)
  }
  return Math.min(CAMPOS, pior)
}

// Como fica um grupo novo àquela hora: livres, rondas que vai fazer (0 = não há campo)
export function verHora(reservas: Ocupacao[], hora: string, pessoas: number, durante = SESSAO_MIN) {
  const livres = CAMPOS - camposOcupados(reservas, hora, durante)
  const { precisa } = camposDoGrupo(pessoas)
  return { livres, precisa, rondas: livres ? Math.ceil(precisa / livres) : 0 }
}

// Horas (de 15 em 15) mais perto da pedida em que o grupo cabe todo de uma vez
export function horasLivres(reservas: Ocupacao[], hora: string, pessoas: number, quantas = 4, de = '10:00', ate = '23:00', durante = SESSAO_MIN) {
  const pedida = minutos(hora)
  const { precisa } = camposDoGrupo(pessoas)
  const lista: number[] = []
  for (let m = minutos(de); m <= minutos(ate); m += 15) if (m !== pedida && CAMPOS - camposOcupados(reservas, hhmm(m), durante) >= Math.min(precisa, CAMPOS)) lista.push(m)
  return lista.sort((a, b) => Math.abs(a - pedida) - Math.abs(b - pedida) || a - b).slice(0, quantas).sort((a, b) => a - b).map(hhmm)
}

// Cabe o grupo todo a começar a esta hora? (com as rondas todas que precisa de fazer)
export function cabe(reservas: Ocupacao[], hora: string, pessoas: number) {
  const { campos, rondas } = camposDoGrupo(pessoas)
  for (let r = 0; r < rondas; r++) if (CAMPOS - camposOcupados(reservas, hhmm(minutos(hora) + r * SESSAO_MIN)) < campos) return false
  return true
}

// Horas (de 15 em 15) em que o grupo não cabe: é o que o site mostra como esgotado
export function horasCheias(reservas: Ocupacao[], pessoas: number, de = '10:00', ate = '20:00') {
  const lista: string[] = []
  for (let m = minutos(de); m <= minutos(ate); m += 15) if (!cabe(reservas, hhmm(m), pessoas)) lista.push(hhmm(m))
  return lista
}

/** Arruma as reservas de um dia pelos campos, para se verem lado a lado (a aplicação não guarda qual é o campo de cada uma).
 *  Cada bloco é um campo ocupado, em minutos; aMais = marcada por cima de outra. */
export function arrumar<T extends Ocupacao>(reservas: T[]) {
  const fim: number[] = Array(CAMPOS).fill(0)
  return [...reservas].sort((a, b) => minutos(a.hora) - minutos(b.hora) || b.pessoas - a.pessoas).flatMap(reserva => {
    const { campos } = camposDoGrupo(reserva.pessoas)
    const ini = minutos(reserva.hora)
    const ate = ini + duracao(reserva)
    // Primeiro o campo que vagou há menos tempo, para os outros ficarem seguidos; se não há, o que vaga mais cedo
    const livres = fim.map((f, campo) => ({ f, campo })).filter(x => x.f <= ini).sort((a, b) => b.f - a.f || a.campo - b.campo)
    const cheios = fim.map((f, campo) => ({ f, campo })).filter(x => x.f > ini).sort((a, b) => a.f - b.f)
    return [...livres, ...cheios].slice(0, campos).map(({ f, campo }) => {
      fim[campo] = Math.max(f, ate)
      return { campo, ini, ate, aMais: f > ini, reserva }
    })
  })
}

/** O campo está livre a partir deste minuto, durante uma sessão (ou o tempo que se quiser)? */
export const campoLivre = (blocos: { campo: number; ini: number; ate: number }[], campo: number, ini: number, durante = SESSAO_MIN) =>
  !blocos.some(b => b.campo === campo && b.ini < ini + durante && b.ate > ini)
