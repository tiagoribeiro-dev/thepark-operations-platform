// Verificação de preços, descontos, IVA e feriados: npx tsx scripts/verificar-precos.ts
import assert from 'node:assert'
import { comissao, precoUnitario, repartirDesconto, totais } from '../src/lib/crm/precos'
import { feriado, fimDeSemana } from '../src/lib/crm/feriados'

const tb = { precoCentimos: 2250, escaloes: [{ de: 40, precoCentimos: 1800 }, { de: 20, precoCentimos: 2000 }] }
assert.deepStrictEqual([1, 19, 20, 39, 40, 90].map(n => precoUnitario(tb, n)), [2250, 2250, 2000, 2000, 1800, 1800])
assert.equal(precoUnitario({ precoCentimos: 500 }, 10), 500)

// Desconto só nas experiências, não no menu
assert.deepStrictEqual(repartirDesconto([{ valor: 20000, entra: true }, { valor: 6500, entra: false }], 10, true), [2000, 0])
assert.deepStrictEqual(repartirDesconto([{ valor: 100, entra: true }, { valor: 100, entra: true }, { valor: 100, entra: true }], 100, false), [33, 33, 34])
assert.deepStrictEqual(repartirDesconto([{ valor: 500, entra: true }], 900, false), [500]) // nunca mais do que vale
assert.deepStrictEqual(repartirDesconto([{ valor: 500, entra: true }], NaN, true), [0])

const t = totais({ linhas: [{ quantidade: 10, precoCentimos: 2000, taxaIva: 23, descontoCentimos: 2000 }, { quantidade: 10, precoCentimos: 650, taxaIva: 13 }], pagamentos: [{ valorCentimos: 5000 }] })
assert.deepStrictEqual([t.subtotal, t.desconto, t.bruto, t.emFalta], [26500, 2000, 24500, 19500])
assert.deepStrictEqual(t.porTaxa, [{ taxa: 23, base: 14634, iva: 3366 }, { taxa: 13, base: 5752, iva: 748 }])
const g = totais({ linhas: [{ quantidade: 2, precoCentimos: 2250, taxaIva: 23 }], descontoCentimos: 500 })
assert.deepStrictEqual([g.bruto, g.liquido, g.iva, g.descontoGeral], [4000, 3252, 748, 500])
assert.equal(totais({}).bruto, 0)

const ec = [{ de: 0, percentagem: 2 }, { de: 100000, percentagem: 3.5 }]
assert.deepStrictEqual([50000, 100000, -500].map(b => comissao(b, ec).valor), [1000, 3500, 0])

assert.equal(feriado('2026-12-08'), 'Imaculada Conceição')
assert.equal(feriado('2026-04-03'), 'Sexta-feira Santa')
assert.equal(feriado('2026-04-05'), 'Páscoa')
assert.equal(feriado('2027-03-28'), 'Páscoa')
assert.equal(feriado('2026-05-26'), 'Senhor de Matosinhos')
assert.equal(feriado('2026-06-04'), 'Corpo de Deus')
assert.equal(feriado('2026-12-07'), '')
assert(fimDeSemana('2026-12-08') && fimDeSemana('2026-12-12') && fimDeSemana('2026-12-13') && !fimDeSemana('2026-12-11'))
console.log('ok')
