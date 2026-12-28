// Verificação do equilíbrio das horas: npx tsx scripts/verificar-horario.ts
import assert from 'node:assert'
import { equilibrarTurnos, type Turno } from '../src/lib/equilibrarTurnos'
import { mesDaSemana } from '../src/app/components/SeletorSemanas'

// O ranking que conta é o do mês da semana: a última de janeiro ainda é de janeiro, a primeira de fevereiro já começa do zero
assert.deepEqual(['2026-12-28', '2027-01-04', '2027-01-25', '2027-02-01', '2027-03-29'].map(mesDaSemana), ['2026-12-01', '2027-01-01', '2027-01-01', '2027-02-01', '2027-04-01'])

const pessoas = Array.from({ length: 13 }, (_, i) => `p${i}`)
const extra = Object.fromEntries(pessoas.map((p, i) => [p, 3 * (1 - i / 12)]))
let n = 7
const acaso = (max: number) => (n = (n * 16807) % 2147483647) % max

for (let vez = 0; vez < 20; vez++) {
  // 7 dias com 10 turnos de 4 a 6 horas, uma pessoa por turno; p3 não trabalha ao domingo; p4 e p5 nunca juntas
  const folga = (p: string, t: Turno) => p === 'p3' && t.dia === 6
  const antes: Turno[] = []
  for (let dia = 0; dia < 7; dia++) {
    const livres = pessoas.filter(p => !(p === 'p3' && dia === 6) && p !== 'p5')
    for (let k = 0; k < 10; k++) {
      const inicio = acaso(14)
      antes.push({ dia, inicio, fim: inicio + 8 + acaso(5), pessoa: livres.splice(acaso(livres.length), 1)[0] })
    }
  }
  const pode = (p: string, t: Turno, outros: Turno[]) => !folga(p, t) &&
    !outros.some(o => o.dia === t.dia && o.inicio < t.fim && t.inicio < o.fim && ((p === 'p4' && o.pessoa === 'p5') || (p === 'p5' && o.pessoa === 'p4')))
  const depois = equilibrarTurnos(antes, pessoas, extra, pode)

  assert.deepEqual(depois.map(({ pessoa, ...t }) => t), antes.map(({ pessoa, ...t }) => t)) // os turnos são os mesmos
  assert(depois.every(t => !folga(t.pessoa, t)))
  for (let dia = 0; dia < 7; dia++) assert.equal(new Set(depois.filter(t => t.dia === dia).map(t => t.pessoa)).size, 10) // um por dia
  for (const t of depois) assert(pode(t.pessoa, t, depois.filter(x => x !== t)))
  const horas = pessoas.map(p => depois.filter(t => t.pessoa === p).reduce((s, t) => s + (t.fim - t.inicio) / 2, 0))
  // p4 e p5 podem não chegar lá, porque não podem trabalhar juntas
  const desvios = horas.map((h, i) => h - extra[pessoas[i]]).filter((_, i) => i !== 4 && i !== 5)
  assert(Math.max(...desvios) - Math.min(...desvios) <= 1.5, horas.join(' '))
}
console.log('ok')
