// Verificação dos grupos do check-in: npx tsx scripts/verificar-grupos-checkin.ts (não liga à base de dados)
import assert from 'node:assert'
import { dividir, limparGrupos, mover } from '../src/lib/crm/gruposCheckin'

const lugares = (total: number, n: number) => dividir(total, n).map(g => g.lugares)
assert.deepEqual(lugares(10, 2), [5, 5])
assert.deepEqual(lugares(10, 3), [4, 3, 3])
assert.deepEqual(lugares(1, 2), [1, 1])

let g = mover(dividir(4, 2), 'a', 0)
g = mover(mover(g, 'b', 0), 'a', 1)
assert.deepEqual(g.map(x => x.pessoas), [['b'], ['a']])
assert.deepEqual(mover(g, 'a', 1), g)
assert.deepEqual(mover(g, 'a', null).map(x => x.pessoas), [['b'], []])

// Pessoas de outra reserva e repetidas ficam de fora
assert.deepEqual(limparGrupos([{ lugares: 2, pessoas: ['a', 'x', 'a'] }, { lugares: 1, pessoas: ['a', 'b', 3] }], ['a', 'b']), [{ lugares: 2, pessoas: ['a'] }, { lugares: 1, pessoas: ['b'] }])
assert.deepEqual(limparGrupos([], ['a']), [])
for (const mau of [null, {}, [null], [{ lugares: 0, pessoas: [] }], [{ lugares: 101, pessoas: [] }], [{ lugares: '5', pessoas: [] }], [{ lugares: 5 }], Array(21).fill({ lugares: 1, pessoas: [] })]) assert.equal(limparGrupos(mau, ['a']), null)
console.log('ok')
