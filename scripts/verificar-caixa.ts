// Verificação da caixa: npx tsx scripts/verificar-caixa.ts (não liga à base de dados nem imprime)
import assert from 'node:assert'
import { contasDaCaixa, pontoDeCaixa, type CaixaDia } from '../src/lib/crm/caixa'

const p = (metodo: string, valorCentimos: number, hora: string) => ({ metodo, valorCentimos, data: `2027-01-16T${hora}:00Z` })
const c: CaixaDia = {
  _id: 'c1', desde: '2027-01-15T20:00:00Z', abertaEm: '2027-01-16T10:00:00Z', abertaPor: { nome: 'Inês Conceição' }, trocoCentimos: 5000,
  movimentos: [{ centimos: -1000, motivo: 'Comprar gelo e muitas outras coisas que faziam falta no bar', data: '2027-01-16T12:00:00Z' }, { centimos: 200, motivo: 'Moedas', data: '2027-01-16T12:30:00Z' }],
}
const pagos = [
  p('cash', 700, '09:30'), // antes de abrir: já estava na gaveta
  p('stripe', 9000, '08:00'), // de noite, no site: conta
  p('cash', 5870, '11:00'), p('cash', -150, '11:10'), // com um reembolso
  p('card', 10801, '12:00'), p('mbway', 1500, '12:01'), p('voucher', 2000, '12:02'),
  { metodo: 'card', valorCentimos: 999, data: '2027-01-15T19:59:00Z' }, // da caixa anterior
]
const x = contasDaCaixa(c, pagos)
assert.deepStrictEqual(x.metodos, { stripe: { n: 1, centimos: 9000 }, cash: { n: 2, centimos: 5720 }, card: { n: 1, centimos: 10801 }, mbway: { n: 1, centimos: 1500 }, voucher: { n: 1, centimos: 2000 } })
assert.strictEqual(x.antesDeAbrir, 700)
assert.strictEqual(x.recebido, 27021) // sem o voucher
assert.strictEqual(x.esperado, 5000 + 5720 - 1000 + 200)
// Depois de fechada, um pagamento mais tarde já não entra
assert.strictEqual(contasDaCaixa({ ...c, fechadaEm: '2027-01-16T11:05:00Z' }, pagos).metodos.cash.centimos, 5870)
assert.strictEqual(contasDaCaixa(c, []).esperado, 4200)

const agora = new Date('2027-01-16T20:01:00Z')
const papel = pontoDeCaixa({ ...c, fechadaEm: '2027-01-16T20:00:00Z', fechadaPor: { nome: 'Zé' }, contadoCentimos: 9900, ficaCentimos: 5000, terminalCentimos: 10801, motivo: 'Um troco mal dado de manhã, e o cliente já tinha saído quando demos por isso.' }, pagos, agora)
assert(papel.every(l => l.length <= 48 && /^[ -~]*$/.test(l)), 'linhas de 48 letras e sem acentos')
const tem = (l: RegExp) => assert(papel.some(y => l.test(y)), `falta ${l}`)
tem(/^Aberta por Ines Conceicao +16\/01\/2027 10:00$/)
tem(/^Dinheiro \(2\) +57,20$/); tem(/^Cartao \(1\) +108,01$/); tem(/^MB WAY \(1\) +15,00$/); tem(/^Transferencia \(0\) +0,00$/); tem(/^Online, no site \(1\) +90,00$/)
tem(/^TOTAL RECEBIDO +270,21$/); tem(/^Dinheiro antes de abrir, ja no troco +7,00$/); tem(/^Saiu: Comprar gelo.* -10,00$/); tem(/^DEVE ESTAR NA GAVETA +99,20$/); tem(/^FALTAM +0,20$/); tem(/^Retirado +49,00$/); tem(/^Diferenca para o Office +0,00$/)
assert(pontoDeCaixa(c, pagos, agora).includes('Caixa ainda aberta') && !pontoDeCaixa(c, pagos, agora).some(l => /Contado|FALTAM|Outro/.test(l)))
if (process.argv.includes('--ver')) console.log(papel.join('\n'))
console.log('ok')
