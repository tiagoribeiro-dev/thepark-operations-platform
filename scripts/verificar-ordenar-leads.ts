// Verificação da ordem da lista das leads: npx tsx scripts/verificar-ordenar-leads.ts (não usa a base de dados)
import assert from 'node:assert'
import { ordenarLeads } from '../src/lib/crm/ordenarLeads'
import { tipoLead } from '../src/lib/crm/tipoLead'
import { lerFiltro, escreverFiltro } from '../src/lib/crm/filtroLeads'
const leads = [
  { n: 1, nome: 'Zé', empresa: '', fase: 'offer_sent', pessoas: 10, ultimoMovimento: '2026-12-10', dataPretendida: '2026-12-20' },
  { n: 2, nome: 'ália', empresa: 'Beta', fase: 'new', pessoas: 9, ultimoMovimento: '2026-12-01', dataPretendida: '' },
  { n: 3, nome: 'Bruno', empresa: 'alfa', fase: 'lost', pessoas: 0, ultimoMovimento: '2026-11-01', dataPretendida: '2026-12-05' },
]
const ordem = (o: string) => ordenarLeads(leads, o)?.map(l => l.n)
assert.deepStrictEqual(ordem('nome'), [2, 3, 1]) // acentos e maiúsculas não contam
assert.deepStrictEqual(ordem('-nome'), [1, 3, 2])
assert.deepStrictEqual(ordem('empresa'), [3, 2, 1]) // sem empresa fica no fim...
assert.deepStrictEqual(ordem('-empresa'), [2, 3, 1]) // ...nos dois sentidos
assert.deepStrictEqual(ordem('pessoas'), [2, 1, 3])
assert.deepStrictEqual(ordem('fase'), [2, 1, 3]) // pela ordem do percurso
assert.deepStrictEqual(ordem('-parada'), [2, 1, 3]) // há mais tempo sem mexer primeiro; a perdida não conta
assert.deepStrictEqual(ordem('dataPretendida'), [3, 1, 2])
assert.strictEqual(ordem('constructor'), undefined)
assert.deepStrictEqual(leads.map(l => l.n), [1, 2, 3]) // não mexe na lista original
assert.deepStrictEqual([{ tipoCliente: 'B2B' }, {}, { tipoCliente: 'B2B', tipoEvento: 'school' }, { tipoCliente: 'B2C', tipoEvento: 'school' }].map(tipoLead), ['B2B', 'B2C', 'ST', 'ST'])
assert.deepStrictEqual([null, '', '!', 'new,lost', '!new,lost'].map(lerFiltro), [
  { diferente: false, valores: [] }, { diferente: false, valores: [] }, { diferente: true, valores: [] },
  { diferente: false, valores: ['new', 'lost'] }, { diferente: true, valores: ['new', 'lost'] },
])
assert.strictEqual(escreverFiltro(true, ['new', 'lost']), '!new,lost')
console.log('ok')
