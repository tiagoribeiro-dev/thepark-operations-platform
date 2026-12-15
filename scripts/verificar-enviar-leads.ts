// Verificação do envio de leads: npx tsx --env-file=.env.local scripts/verificar-enviar-leads.ts (não escreve nada)
import assert from 'node:assert'
import { jaEnviada, mudancaDeEnvio } from '../src/lib/crm/enviarLeads'
const chefe = { id: 'c', nome: 'Chefe' }, ana = { id: 'a', nome: 'Ana' }
const equipa = ['a', 'b']
const daBia = { responsavel: { id: 'b', nome: 'Bia' }, enviada: { todos: false }, porVer: ['b', 'g'] }
const aTodos = { enviada: { todos: true }, porVer: ['a', 'b', 'g'] }

let m = mudancaDeEnvio(daBia, ana, equipa, chefe)
assert.deepStrictEqual(m.set.porVer, ['g', 'a']) // a Bia deixa de ter o aviso, o outro gestor não
assert.deepStrictEqual(m.set.responsavel, ana)
assert.deepStrictEqual(m.unset, {})
m = mudancaDeEnvio(aTodos, ana, equipa, chefe)
assert.deepStrictEqual([m.set.porVer, (m.set.enviada as any).todos], [['g', 'a'], false])
m = mudancaDeEnvio(daBia, 'todos', equipa, chefe)
assert.deepStrictEqual([m.set.porVer, m.unset], [['g', 'a', 'b'], { responsavel: 1 }])
m = mudancaDeEnvio(daBia, 'ninguem', equipa, chefe)
assert.deepStrictEqual([m.set.porVer, m.unset, 'enviada' in m.set], [['g'], { responsavel: 1, enviada: 1 }, false])
assert.deepStrictEqual(mudancaDeEnvio({}, chefe, equipa, chefe).set.porVer, []) // enviar a si próprio não avisa

assert(jaEnviada(daBia, { id: 'b', nome: 'Bia' }) && !jaEnviada(daBia, ana) && !jaEnviada(daBia, 'todos') && !jaEnviada(daBia, 'ninguem'))
assert(jaEnviada(aTodos, 'todos') && !jaEnviada(aTodos, ana))
assert(jaEnviada({ responsavel: ana }, 'ninguem')) // é dela sem ninguém lha ter enviado: "tirar" não lhe mexe
assert(!jaEnviada({ responsavel: ana }, ana)) // por enviar: numa B2B, sem o envio ela não a vê
console.log('ok')
process.exit(0)
