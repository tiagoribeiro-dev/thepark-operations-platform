// Verificação das Leads por ligar: npx tsx scripts/verificar-ligar.ts (não usa a base de dados)
import assert from 'node:assert'
import { adiadasNoFim, umaPorPessoa } from '../src/lib/crm/ligar'
const leads = [
  { n: 1, email: 'a@x.pt', dataPretendida: '2027-02-10' },
  { n: 2, email: 'a@x.pt', dataPretendida: '2027-01-05' }, // a mesma pessoa, com data mais próxima
  { n: 3, email: 'b@x.pt', dataPretendida: '2027-01-02' }, // já marcou, ou foi removida
  { n: 4, email: '', telefone: '+351 912 345 678', dataPretendida: '2027-04-01' },
  { n: 5, email: '', telefone: '912345678', dataPretendida: '2027-04-02' }, // o mesmo número
]
assert.deepStrictEqual(umaPorPessoa(leads, ['b@x.pt']).map(l => l.n), [2, 4])
assert.strictEqual(leads[0].n, 1) // não mexe na lista original
const adiadas = [{ n: 1, dataLimite: '2026-12-30' }, { n: 2 }, { n: 3, dataLimite: '2026-12-26' }, { n: 4, dataLimite: '2026-12-24' }] // a 4 é para hoje
assert.deepStrictEqual(adiadasNoFim(adiadas, '2026-12-24').map(l => l.n), [2, 4, 3, 1])
console.log('ok')
