// Feriados de Portugal + o municipal de Matosinhos. Servem para o preço das festas (feriado = fim de semana).
const mmdd = (d: Date) => d.toISOString().slice(5, 10)

/** Domingo de Páscoa (calendário gregoriano), em UTC */
export function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const x = h + l - 7 * m + 114
  return new Date(Date.UTC(ano, Math.floor(x / 31) - 1, (x % 31) + 1))
}

const FIXOS: Record<string, string> = {
  '01-01': 'Ano Novo', '04-25': 'Dia da Liberdade', '05-01': 'Dia do Trabalhador', '06-10': 'Dia de Portugal', '08-15': 'Assunção de Nossa Senhora',
  '10-05': 'Implantação da República', '11-01': 'Todos os Santos', '12-01': 'Restauração da Independência', '12-08': 'Imaculada Conceição', '12-25': 'Natal',
}
// Dias a contar da Páscoa
const MOVEIS: [number, string][] = [[-2, 'Sexta-feira Santa'], [0, 'Páscoa'], [51, 'Senhor de Matosinhos'], [60, 'Corpo de Deus']]

/** Nome do feriado (ou '') de uma data AAAA-MM-DD */
export function feriado(iso: string): string {
  const dia = iso.slice(5)
  if (FIXOS[dia]) return FIXOS[dia]
  const p = pascoa(Number(iso.slice(0, 4))).getTime()
  return MOVEIS.find(([n]) => mmdd(new Date(p + n * 86_400_000)) === dia)?.[1] ?? ''
}

/** Sábado, domingo ou feriado */
export function fimDeSemana(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay()
  return d === 0 || d === 6 || !!feriado(iso)
}
