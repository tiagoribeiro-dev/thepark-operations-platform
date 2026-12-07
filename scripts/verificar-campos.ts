// Verificação das contas dos campos: npx tsx scripts/verificar-campos.ts
import assert from 'node:assert'
import { cabe, camposDoGrupo, horasCheias, verHora, horasLivres, camposOcupados } from '../src/lib/crm/campos'
assert.deepStrictEqual(camposDoGrupo(8), { precisa: 2, campos: 2, rondas: 1 })
assert.deepStrictEqual(camposDoGrupo(33), { precisa: 6, campos: 3, rondas: 2 })
const r = [{ hora: '15:00', pessoas: 12 }] // 2 campos 15:00-15:45
assert.strictEqual(camposOcupados(r, '15:30'), 2)
assert.strictEqual(camposOcupados(r, '15:45'), 0)
assert.deepStrictEqual(verHora(r, '15:15', 8), { livres: 1, precisa: 2, rondas: 2 }) // 8 -> 4 de cada vez
const cheio = [{ hora: '15:00', pessoas: 18 }]
assert.strictEqual(verHora(cheio, '15:30', 2).rondas, 0)
assert.deepStrictEqual(horasLivres(cheio, '15:30', 2, 2), ['15:45', '16:00'])
assert.strictEqual(camposOcupados([{ hora: '15:00', pessoas: 33 }], '16:00'), 3) // 2.ª ronda
assert(cabe(r, '15:00', 6) && !cabe(r, '15:00', 7))
assert(!cabe([{ hora: '15:45', pessoas: 6 }], '15:00', 20)) // a 2.ª ronda apanha a reserva seguinte
assert.deepStrictEqual(horasCheias(cheio, 2), ['14:30', '14:45', '15:00', '15:15', '15:30'])
assert.deepStrictEqual(horasCheias([], 40), [])
console.log('ok')
