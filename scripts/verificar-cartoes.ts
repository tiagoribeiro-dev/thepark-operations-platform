// Verificação dos cartões presente: npx tsx scripts/verificar-cartoes.ts
import assert from 'node:assert'
import { arrumarCodigo, estadoCartao, lerCartao } from '../src/lib/crm/cartoes'
assert.equal(arrumarCodigo(' abcd efgh-jklm npqr '), 'ABCD-EFGH-JKLM-NPQR')
assert.equal(arrumarCodigo('natal 2026'), 'NATAL 2026')
assert.equal(arrumarCodigo(null), '')
const m = (valor: number, acao = 'transaction') => ({ quando: 1, acao, valor, nota: '' })
const c = lerCartao({ codigo: 'X', ativo: true, validade: '2026-12-31', encomenda: null, movimentos: [m(0, 'create'), m(67.5), m(-22.5), m(-0.1)] })
assert(c.valorCentimos === 6750 && c.saldoCentimos === 4490)
assert.equal(estadoCartao(c, '2026-12-31'), 'ativo') // no último dia ainda serve
assert.equal(estadoCartao(c, '2027-01-01'), 'acabou')
assert.equal(estadoCartao({ ...c, validade: '' }, '2030-01-01'), 'ativo')
assert.equal(estadoCartao({ ...c, saldoCentimos: 0 }, '2026-12-01'), 'usado')
assert.equal(estadoCartao({ ...c, ativo: false }, '2026-12-01'), 'bloqueado')
console.log('ok')
