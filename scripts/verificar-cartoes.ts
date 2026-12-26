// Verificação dos cartões presente: npx tsx scripts/verificar-cartoes.ts
import assert from 'node:assert'
import { arrumarCodigo, cartoesPorCriar, cartoesVisiveis, estadoCartao, lerCartao, prazoEm } from '../src/lib/crm/cartoes'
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
// Prazo dos cartões novos
assert.deepEqual([prazoEm('2026-12-26', 12), prazoEm('2026-12-26', 0)], ['2027-12-26', ''])
// Só os vendidos por alguém no Office ganham código, um por unidade, e cada um uma só vez
const linha = (_id: string, produto: string, quantidade: number, utilizador?: { id?: string }) => ({ _id, produto, nome: 'X', quantidade, precoCentimos: 6750, utilizador })
const linhas = [linha('a', 'cartao', 3, { id: 'u' }), linha('b', 'cartao', 1, {}), linha('c', 'cartao', 1), linha('d', 'cerveja', 2, { id: 'u' })]
assert.deepEqual(cartoesPorCriar({ linhas }, new Set(['cartao'])).map(x => x.linha), ['a', 'a', 'a'])
assert.equal(cartoesPorCriar({ linhas, cartoes: [{ linha: 'a' }, { linha: 'a' }] }, new Set(['cartao'])).length, 1)
assert.equal(cartoesPorCriar({ linhas, cartoes: [{ linha: 'a' }, { linha: 'a' }, { linha: 'a' }] }, new Set(['cartao'])).length, 0)
// O código só o vê quem o criou ou um gestor
const vendido = [{ linha: 'a', nome: 'X', valorCentimos: 6750, codigo: 'ABCD', validade: '', utilizador: { id: 'u', nome: 'Ana' } }]
assert.deepEqual([{ id: 'u', role: 'host' }, { id: 'z', role: 'host' }, { role: 'host' }, { id: 'z', role: 'manager' }].map(eu => cartoesVisiveis(vendido, eu)[0].codigo), ['ABCD', '', '', 'ABCD'])
console.log('ok')
