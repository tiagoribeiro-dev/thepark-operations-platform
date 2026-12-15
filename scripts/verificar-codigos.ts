// Verificação das regras dos códigos de desconto: npx tsx scripts/verificar-codigos.ts
import assert from 'node:assert'
import { codigoNaoServe, diaDaSemana } from '../src/lib/crm/codigos'
const v = { hoje: '2026-12-15', data: '2026-12-15', hora: '11:00', usos: 0, onde: 'office' as const }
assert.strictEqual(diaDaSemana('2026-12-15'), 2) // terça
assert.strictEqual(codigoNaoServe({}, v), null)
assert.strictEqual(codigoNaoServe({ ativo: false }, v), 'prazo')
assert.strictEqual(codigoNaoServe({ ate: '2026-12-14' }, v), 'prazo')
assert.strictEqual(codigoNaoServe({ ate: '2026-12-15' }, v), null) // o último dia ainda conta
assert.strictEqual(codigoNaoServe({ onde: 'site' }, v), 'onde')
assert.strictEqual(codigoNaoServe({ onde: 'office' }, { ...v, onde: 'site' }), 'onde')
assert.strictEqual(codigoNaoServe({ limite: 2 }, { ...v, usos: 1 }), null)
assert.strictEqual(codigoNaoServe({ limite: 2 }, { ...v, usos: 2 }), 'esgotado')
assert.strictEqual(codigoNaoServe({ dias: [1, 2, 3, 4, 5] }, v), null) // dias úteis
assert.strictEqual(codigoNaoServe({ dias: [1, 2, 3, 4, 5] }, { ...v, data: '2026-12-19' }), 'dia') // sábado
assert.strictEqual(codigoNaoServe({ horaAte: '12:00' }, v), null)
assert.strictEqual(codigoNaoServe({ horaAte: '12:00' }, { ...v, hora: '12:00' }), 'hora') // antes das 12h
assert.strictEqual(codigoNaoServe({ horaDe: '14:00' }, v), 'hora')
console.log('ok')
