// Verificação da Lista para ligar: npx tsx scripts/verificar-ligar.ts (não usa a base de dados)
import assert from 'node:assert'
import { separarParaLigar } from '../src/lib/crm/ligar'
const leads = [
  { n: 1, email: 'a@x.pt', dataPretendida: '2027-02-10' },
  { n: 2, email: 'a@x.pt', dataPretendida: '2027-01-05' }, // a mesma pessoa, com data mais próxima
  { n: 3, email: 'b@x.pt', dataPretendida: '2027-01-02' }, // já marcou
  { n: 4, email: 'c@x.pt', dataPretendida: '2027-03-01', dataLimite: '2026-12-30' }, // ligar noutro dia
  { n: 5, email: 'd@x.pt', dataPretendida: '2027-03-02', dataLimite: '2026-12-24' }, // é hoje
  { n: 6, email: 'e@x.pt', dataPretendida: '2027-03-03', dataLimite: '2026-12-26' },
  { n: 7, email: '', telefone: '+351 912 345 678', dataPretendida: '2027-04-01' },
  { n: 8, email: '', telefone: '912345678', dataPretendida: '2027-04-02' }, // o mesmo número
]
const r = separarParaLigar(leads, ['b@x.pt'], '2026-12-24')
assert.deepStrictEqual(r.agora.map(l => l.n), [2, 5, 7])
assert.deepStrictEqual(r.depois.map(l => l.n), [6, 4]) // primeiro quem se liga mais cedo
assert.strictEqual(leads[0].n, 1) // não mexe na lista original
console.log('ok')
