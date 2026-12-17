// Verificação do envio de leads: npx tsx --env-file=.env.local scripts/verificar-enviar-leads.ts (não escreve nada)
import assert from 'node:assert'
import { jaEnviada, mudancaDeEnvio, nomeNoHistorico, type Destino } from '../src/lib/crm/enviarLeads'
const chefe = { id: 'c', nome: 'Chefe' }, ana = { id: 'a', nome: 'Ana' }
const equipa = ['a', 'b']
const daBia = { responsavel: { id: 'b', nome: 'Bia' }, enviada: { todos: false }, porVer: ['b', 'g'] }
const aTodos = { enviada: { todos: true }, porVer: ['a', 'b', 'g'] }

let m = mudancaDeEnvio(daBia, [ana], equipa, chefe)
assert.deepStrictEqual(m.set.porVer, ['g', 'a']) // a Bia deixa de ter o aviso, o outro gestor não
assert.deepStrictEqual(m.set.responsavel, ana)
assert.deepStrictEqual(m.unset, {})
m = mudancaDeEnvio(aTodos, [ana], equipa, chefe)
assert.deepStrictEqual([m.set.porVer, (m.set.enviada as any).todos], [['g', 'a'], false])
m = mudancaDeEnvio(daBia, 'todos', equipa, chefe)
assert.deepStrictEqual([m.set.porVer, m.unset], [['g', 'a', 'b'], { responsavel: 1 }])
m = mudancaDeEnvio(daBia, 'ninguem', equipa, chefe)
assert.deepStrictEqual([m.set.porVer, m.unset, 'enviada' in m.set], [['g'], { responsavel: 1, enviada: 1 }, false])
assert.deepStrictEqual(mudancaDeEnvio({}, [chefe], equipa, chefe).set.porVer, []) // enviar a si próprio não avisa

assert(jaEnviada(daBia, [{ id: 'b', nome: 'Bia' }]) && !jaEnviada(daBia, [ana]) && !jaEnviada(daBia, 'todos') && !jaEnviada(daBia, 'ninguem'))
assert(jaEnviada(aTodos, 'todos') && !jaEnviada(aTodos, [ana]))
assert(jaEnviada({ responsavel: ana }, 'ninguem')) // é dela sem ninguém lha ter enviado: "tirar" não lhe mexe
assert(!jaEnviada({ responsavel: ana }, [ana])) // por enviar: numa B2B, sem o envio ela não a vê
// A várias pessoas
const bia = { id: 'b', nome: 'Bia' }, rui = { id: 'r', nome: 'Rui' }
m = mudancaDeEnvio(daBia, [ana, bia, rui], equipa, chefe)
assert.deepStrictEqual([m.set.responsavel, m.set.outrosResponsaveis, m.set.porVer, m.unset], [ana, [bia, rui], ['g', 'a', 'b', 'r'], {}])
const dasDuas = { responsavel: ana, outrosResponsaveis: [bia], enviada: { todos: false }, porVer: ['a', 'b', 'g'] }
assert(jaEnviada(dasDuas, [bia, ana]) && !jaEnviada(dasDuas, [ana]) && !jaEnviada(dasDuas, [ana, bia, rui]) && !jaEnviada(daBia, [ana, bia]))
assert.equal(nomeNoHistorico(dasDuas), 'Ana, Bia')
for (const d of [[rui], 'todos', 'ninguem'] as Destino[]) assert.equal(mudancaDeEnvio(dasDuas, d, equipa, chefe).unset.outrosResponsaveis, 1) // a outra pessoa deixa de a ter
assert.deepStrictEqual(mudancaDeEnvio(dasDuas, [rui], equipa, chefe).set.porVer, ['g', 'r'])
console.log('ok')
process.exit(0)
