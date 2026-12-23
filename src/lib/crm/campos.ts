// Campos de jogo VR: 3 campos, até 6 jogadores cada, sessões de 45 min.
// Um grupo fica com os campos só para ele; se não couber, joga em rondas.
export const CAMPOS = 3
export const POR_CAMPO = 6
export const SESSAO_MIN = 45
// Entre grupos diferentes fica um intervalo para limpar os óculos (não entre rondas do mesmo grupo, nem depois de horas fechadas).
// Com as horas de 15 em 15, qualquer intervalo até 15 min dá o mesmo: o grupo seguinte começa 1 hora depois, e não aos 45 min.
export const INTERVALO_MIN = 15

// O que se marcou à mão: minutos = quanto tempo (senão são 45 min por ronda); campos = quais, de 1 a 3 (senão os que estiverem livres)
export type Ocupacao = { hora: string; pessoas: number; minutos?: number; campos?: number[] }
const CADA_CAMPO = Array.from({ length: CAMPOS }, (_, i) => i)

/** Lista de campos (1 a 3) vinda do browser, sem repetidos nem inventados. */
export const lerCampos = (v: unknown) => (Array.isArray(v) ? CADA_CAMPO.map(c => c + 1).filter(c => v.includes(c)) : [])

export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Quantos campos precisa um grupo e quantas rondas faz quando tem todos os campos livres
export function camposDoGrupo(pessoas: number) {
  const precisa = Math.max(1, Math.ceil(pessoas / POR_CAMPO))
  const campos = Math.min(CAMPOS, precisa)
  return { precisa, campos, rondas: Math.ceil(precisa / campos) }
}

const quantos = (r: Ocupacao) => r.campos?.length || camposDoGrupo(r.pessoas).campos
export const duracao = (r: Ocupacao) => r.minutos || Math.ceil(camposDoGrupo(r.pessoas).precisa / quantos(r)) * SESSAO_MIN

// Quantos campos não estão livres durante o tempo todo, a começar a esta hora
export function camposOcupados(reservas: Ocupacao[], hora: string, durante = SESSAO_MIN) {
  const blocos = arrumar(reservas)
  return CADA_CAMPO.filter(c => !campoLivre(blocos, c, minutos(hora), durante)).length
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

/** Arruma as reservas de um dia pelos campos, para se verem lado a lado: primeiro as que têm os campos escolhidos, depois as outras.
 *  Cada bloco é um campo (0 a 2) ocupado, em minutos; aMais = marcada por cima de outra. */
export function arrumar<T extends Ocupacao>(reservas: T[]) {
  const blocos: { campo: number; ini: number; ate: number; aMais: boolean; reserva: T }[] = []
  const ordem = [...reservas].sort((a, b) => Number(!a.campos?.length) - Number(!b.campos?.length) || minutos(a.hora) - minutos(b.hora) || b.pessoas - a.pessoas)
  for (const reserva of ordem) {
    const ini = minutos(reserva.hora)
    const ate = ini + duracao(reserva)
    const estado = CADA_CAMPO.map(campo => {
      const dele = blocos.filter(b => b.campo === campo)
      const porCima = dele.filter(b => b.ini < ate && b.ate > ini)
      const junto = dele.some(b => b.ini < ate + folga(b) && b.ate + folga(b) > ini) // sem tempo para limpar os óculos
      return { campo, cheio: porCima.length > 0, junto, vaga: Math.max(0, ...(porCima.length ? porCima : dele.filter(b => b.ate <= ini)).map(b => b.ate)) }
    })
    // Sem campos escolhidos: um com o intervalo; desses, o que vagou há menos tempo, para os outros ficarem seguidos; se não há, o que vaga mais cedo
    const onde = reserva.campos?.length
      ? estado.filter(e => reserva.campos!.includes(e.campo + 1))
      : estado.sort((a, b) => Number(a.cheio) - Number(b.cheio) || Number(a.junto) - Number(b.junto) || (a.cheio ? a.vaga - b.vaga : b.vaga - a.vaga) || a.campo - b.campo).slice(0, quantos(reserva))
    blocos.push(...onde.map(e => ({ campo: e.campo, ini, ate, aMais: e.cheio, reserva })))
  }
  return blocos
}

/** As horas fechadas (página Slots) que não deixam marcar isto, ou a pré-reserva que se vai tapar (a equipa é avisada e pode marcar na mesma).
 *  Sem campos escolhidos: fechado se não chegam os campos abertos, mesmo sem contar com os outros grupos. */
export function preReservaNoCaminho<T extends Ocupacao & { preReserva?: boolean; fechado?: boolean }>(doDia: T[], nova: Ocupacao): T | undefined {
  const ini = minutos(nova.hora)
  const ate = ini + duracao(nova)
  const nesseTempo = arrumar(doDia).filter(b => b.ini < ate + folga(b) && b.ate + folga(b) > ini)
  const fechados = nesseTempo.filter(b => b.reserva.fechado)
  const guardados = nesseTempo.filter(b => b.reserva.preReserva)
  if (nova.campos?.length) return [...fechados, ...guardados].find(b => nova.campos!.includes(b.campo + 1))?.reserva
  const livres = CADA_CAMPO.filter(c => !nesseTempo.some(b => b.campo === c)).length
  if (quantos(nova) <= livres) return undefined
  return (quantos(nova) > CAMPOS - new Set(fechados.map(b => b.campo)).size ? fechados[0] : guardados[0])?.reserva
}

/** O intervalo que um bloco pede antes e depois dele: nenhum se são horas fechadas. */
const folga = (b: { reserva?: object }) => ((b.reserva as { fechado?: boolean } | undefined)?.fechado ? 0 : INTERVALO_MIN)

/** O campo está livre a partir deste minuto, durante uma sessão (ou o tempo que se quiser), com o intervalo antes e depois? */
export const campoLivre = (blocos: { campo: number; ini: number; ate: number; reserva?: object }[], campo: number, ini: number, durante = SESSAO_MIN) =>
  !blocos.some(b => b.campo === campo && b.ini < ini + durante + folga(b) && b.ate + folga(b) > ini)

/** Horas a que uma reserva do site pode começar, para acabar até ao fecho (20:00). Os mesmos limites de tp_porto_last_start no tema do site. */
export function horasDoSite(tipo: string, pessoas: number) {
  const ultima = tipo === 'kids_party' ? (pessoas > 18 ? '18:00' : '18:30') : '19:15'
  return Array.from({ length: 38 }, (_, i) => hhmm(600 + i * 15)).filter(h => h <= ultima)
}
