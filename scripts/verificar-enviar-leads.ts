// Verificação do envio de leads: npx tsx --env-file=.env.local scripts/verificar-enviar-leads.ts (não escreve nada)
import assert from 'node:assert'
import { jaEnviada, mudancaDeEnvio, nomeNoHistorico, type Destino } from '../src/lib/crm/enviarLeads'
import { BOT_WHATSAPP, criadorDaLead, soParaVer, textoDivisao } from '../src/lib/crm/responsaveis'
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
// Só para ver: B2B com mais de 30 pessoas que não é School Trip. Os gestores mexem sempre, e quem a recebeu de um gestor também.
const b2b = (pessoas: number, extra = {}) => ({ tipoCliente: 'B2B', tipoEvento: 'teambuilding', pessoas, ...extra })
assert(soParaVer(b2b(31), 'host', 'a') && !soParaVer(b2b(30), 'host', 'a') && !soParaVer(b2b(0), 'host', 'a'))
assert(!soParaVer(b2b(40, { tipoEvento: 'school' }), 'host', 'a') && !soParaVer({ tipoCliente: 'B2C', tipoEvento: 'kids_party', pessoas: 40 }, 'host', 'a'))
assert(!soParaVer(b2b(40), 'admin', 'a') && !soParaVer(b2b(40), 'manager', 'a') && soParaVer(b2b(40), 'marketing', 'a'))
assert(!soParaVer(b2b(40, { responsavel: ana, enviada: { em: new Date() } }), 'host', 'a')) // um gestor enviou-lha
assert(!soParaVer(b2b(40, { responsavel: bia, outrosResponsaveis: [ana], enviada: { em: new Date() } }), 'host', 'a'))
assert(soParaVer(b2b(40, { responsavel: bia, enviada: { em: new Date() } }), 'host', 'a')) // enviada a outra pessoa
assert(soParaVer(b2b(40, { responsavel: ana }), 'host', 'a')) // está com ela, mas nenhum gestor lha enviou
assert(!soParaVer(b2b(40, { enviada: { todos: true } }), 'host', 'a'))
// Por quem se divide a comissão: 30% de quem criou a lead (se for da equipa) e 70% de quem fecha
const carla = { id: 'c', nome: 'Carla' }
assert.equal(textoDivisao(carla, [ana]), 'Carla 30% · Ana 70%')
assert.equal(textoDivisao(carla, [ana, bia]), 'Carla 30% · Ana, Bia 70%')
assert.equal(textoDivisao(ana, [ana]), '') // criou e fecha: é tudo dela
assert.equal(textoDivisao(undefined, [ana]), '')
assert.equal(textoDivisao(undefined, [ana, bia]), 'Ana, Bia')
assert.equal(textoDivisao({ id: '', nome: 'Website' }, [ana]), 'Ana 70%') // pedido feito no site: 70% para quem fecha
const SITE = { id: '', nome: 'Website' }
assert.deepStrictEqual(criadorDaLead({ origem: 'phone', criadoPor: carla }), carla)
assert.deepStrictEqual(criadorDaLead({ origem: 'website', criadoPor: SITE }), SITE)
assert.deepStrictEqual(['meta', 'google_ads', 'linkedin', 'chatgpt'].map(origem => criadorDaLead({ origem, criadoPor: carla })), [undefined, undefined, undefined, undefined]) // campanhas: 100% para quem fecha
assert.deepStrictEqual(criadorDaLead({ origem: 'whatsapp', criadoPor: carla }), carla) // escrita à mão por alguém da equipa
assert.deepStrictEqual(criadorDaLead({ origem: 'whatsapp', criadoPor: BOT_WHATSAPP }), BOT_WHATSAPP) // pedido ao bot: 70% para quem fecha
assert.equal(criadorDaLead({ origem: 'other', criadoPor: { id: '', nome: 'Rocha' } }), undefined) // antigas do Salesforce
console.log('ok')
process.exit(0)
