// Verificação das contas dos campos: npx tsx scripts/verificar-campos.ts
import assert from 'node:assert'
import { comAcentos, paginaHtml, preencherTemplate } from '../src/lib/crm/templates'
import { arrumar, campoLivre, cabe, camposDoGrupo, horasCheias, verHora, horasLivres, camposOcupados, lerCampos, preReservaNoCaminho, horasDoSite } from '../src/lib/crm/campos'
// Modelos de email com imagens: o que o cliente escreveu no formulário não vira código
assert.strictEqual(preencherTemplate('<p>{{nome}} {{outro}}</p>', { nome: '<b>A&B' }, true), '<p>&lt;b&gt;A&amp;B {{outro}}</p>')
// Assinatura: a equipa e, por baixo, quem envia; os automáticos não têm nome
assert.strictEqual(preencherTemplate('Até breve,\n{{remetente}}', { remetente: 'Ana Silva' }), 'Até breve,\nEquipa The Park\nAna Silva')
assert.strictEqual(preencherTemplate('<b>{{ remetente }}</b>', { remetente: 'Ana <Silva>' }, true), '<b>Equipa The Park<br>Ana &lt;Silva&gt;</b>')
assert.deepStrictEqual([preencherTemplate('{{remetente}}', {}), preencherTemplate('{{remetente}}', { remetente: 'Ana', idioma: 'en' })], ['Equipa The Park', 'The Park Team\nAna'])
// Nomes sem acento nas contas saem certos no email; os que já estão certos ou não estão na lista ficam iguais
assert.deepStrictEqual(['Ines Silva', 'Inês Silva', 'Jose Guimaraes', 'Carlota', ''].map(comAcentos), ['Inês Silva', 'Inês Silva', 'José Guimarães', 'Carlota', ''])
assert.strictEqual(preencherTemplate('{{remetente}}', { remetente: 'Ines Silva' }), 'Equipa The Park\nInês Silva')
assert(/<style>a<\/style><\/head><body style="margin:0"><p>x<\/p><\/body>/.test(paginaHtml('<style>a</style><p>x</p>')))
assert.deepStrictEqual(camposDoGrupo(8), { precisa: 2, campos: 2, rondas: 1 })
assert.deepStrictEqual(camposDoGrupo(33), { precisa: 6, campos: 3, rondas: 2 })
const r = [{ hora: '15:00', pessoas: 12 }] // 2 campos 15:00-15:45
assert.strictEqual(camposOcupados(r, '15:30'), 2)
assert.strictEqual(camposOcupados(r, '15:45'), 2) // 15 min para limpar os óculos
assert.strictEqual(camposOcupados(r, '16:00'), 0)
assert.deepStrictEqual(verHora(r, '15:15', 8), { livres: 1, precisa: 2, rondas: 2 }) // 8 -> 4 de cada vez
const cheio = [{ hora: '15:00', pessoas: 18 }]
assert.strictEqual(verHora(cheio, '15:30', 2).rondas, 0)
assert.deepStrictEqual(horasLivres(cheio, '15:30', 2, 2), ['16:00', '16:15'])
assert.strictEqual(camposOcupados([{ hora: '15:00', pessoas: 33 }], '16:00'), 3) // 2.ª ronda
assert(cabe(r, '15:00', 6) && !cabe(r, '15:00', 7))
assert(!cabe([{ hora: '15:45', pessoas: 6 }], '15:00', 20)) // a 2.ª ronda apanha a reserva seguinte
assert.deepStrictEqual(horasCheias(cheio, 2), ['14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '15:45'])
assert.deepStrictEqual(horasCheias([], 40), [])
// Arrumar pelos campos: campo, início e fim de cada bloco
const ver = (l: { hora: string; pessoas: number }[]) => arrumar(l).map(b => [b.campo, b.ini, b.ate, b.aMais])
assert.deepStrictEqual(ver([{ hora: '17:00', pessoas: 4 }, { hora: '15:00', pessoas: 12 }]), [[0, 900, 945, false], [1, 900, 945, false], [0, 1020, 1065, false]])
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 6 }, { hora: '15:15', pessoas: 6 }, { hora: '16:00', pessoas: 6 }]).map(x => x[0]), [0, 1, 0]) // o campo 2 vagou às 16:00, sem intervalo
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 6 }, { hora: '15:15', pessoas: 6 }, { hora: '16:15', pessoas: 6 }]).map(x => x[0]), [0, 1, 1]) // vai para o que vagou há menos tempo
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 18 }, { hora: '15:45', pessoas: 6 }]).map(x => x[3]), [false, false, false, false]) // as antigas sem intervalo não ficam "por cima"
assert.deepStrictEqual(ver([{ hora: '10:00', pessoas: 36 }]), [[0, 600, 690, false], [1, 600, 690, false], [2, 600, 690, false]]) // 2 rondas
assert.deepStrictEqual(ver([{ hora: '10:00', pessoas: 18 }, { hora: '10:30', pessoas: 2 }]).at(-1), [0, 630, 675, true]) // por cima de outra
const dia = arrumar([{ hora: '18:30', pessoas: 6 }])
assert.deepStrictEqual([1050, 1065, 1155, 1170].map(m => campoLivre(dia, 0, m)), [true, false, false, true])
assert(campoLivre(dia, 1, 1110))
// Duração marcada à mão: 15:00-17:00
const longa = [{ hora: '15:00', pessoas: 18, minutos: 120 }]
assert.strictEqual(camposOcupados(longa, '16:45'), 3)
assert.strictEqual(camposOcupados(longa, '17:00'), 3)
assert.strictEqual(camposOcupados(longa, '17:15'), 0)
assert.deepStrictEqual(ver(longa)[0], [0, 900, 1020, false])
assert.strictEqual(verHora(longa, '14:00', 2).rondas, 1)
assert.strictEqual(verHora(longa, '14:00', 2, 75).rondas, 0) // até às 15:15 já apanha a outra
assert(campoLivre(dia, 0, 1035, 60) && !campoLivre(dia, 0, 1035, 75))
// Campos escolhidos à mão: ficam onde se marcou e os outros arrumam-se à volta
assert.deepStrictEqual(lerCampos([3, 1, 1, 4, 'x']), [1, 3])
assert.deepStrictEqual(lerCampos(undefined), [])
assert.deepStrictEqual(ver([{ hora: '14:30', pessoas: 6 }, { hora: '15:00', pessoas: 6, campos: [1] } as any]), [[0, 900, 945, false], [1, 870, 915, false]])
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 2, campos: [1, 2, 3] } as any]).map(x => x[0]), [0, 1, 2])
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 12, campos: [2] } as any]), [[1, 900, 990, false]]) // 12 num só campo: 2 rondas
assert.deepStrictEqual(ver([{ hora: '15:00', pessoas: 2, campos: [2] }, { hora: '15:30', pessoas: 2, campos: [2] }] as any).map(x => x[3]), [false, true])
assert.strictEqual(camposOcupados([{ hora: '15:00', pessoas: 2, campos: [2, 3] }], '15:00'), 2)
// Pré-reservas: avisam nas horas e nos campos delas, e mais nada (a equipa pode marcar na mesma)
const pre = { hora: '10:00', pessoas: 30, campos: [1, 2, 3], preReserva: true } // 2 rondas: 10:00-11:30
const bate = (dia: any[], nova: any) => preReservaNoCaminho(dia, nova) !== undefined
assert.deepStrictEqual(['09:00', '09:15', '10:00', '11:30', '11:45'].map(hora => bate([pre], { hora, pessoas: 2 })), [false, true, true, true, false])
assert.strictEqual(bate([{ hora: '10:00', pessoas: 30 }], { hora: '10:00', pessoas: 2 }), false) // uma reserva normal só avisa
const meia = { hora: '10:00', pessoas: 12, campos: [2, 3], preReserva: true }
assert.deepStrictEqual([6, 7].map(pessoas => bate([meia], { hora: '10:00', pessoas })), [false, true]) // sobra 1 campo
assert.deepStrictEqual([[1], [1, 2], [3]].map(campos => bate([meia], { hora: '10:00', pessoas: 6, campos })), [false, true, true])
assert.strictEqual(bate([meia, { hora: '10:00', pessoas: 6, campos: [1] }], { hora: '10:00', pessoas: 2 }), true) // o que sobrava já tem gente
assert.strictEqual(bate([meia], { hora: '09:00', pessoas: 6, campos: [2], minutos: 120 }), true)
// Horas fechadas (página Slots): os campos fechados não deixam marcar, nem no Office nem no site
const fechado = { hora: '14:00', minutos: 120, pessoas: 12, campos: [1, 2], fechado: true }
assert.deepStrictEqual([4, 7].map(pessoas => bate([fechado], { hora: '15:00', pessoas })), [false, true]) // sobra o campo 3
assert.strictEqual(bate([fechado], { hora: '15:00', pessoas: 2, campos: [1] }), true)
assert.strictEqual(bate([fechado], { hora: '16:00', pessoas: 18 }), false) // já reabriu
assert.strictEqual(bate([fechado, { hora: '15:00', pessoas: 6, campos: [3] }], { hora: '15:00', pessoas: 4 }), false) // o campo aberto só tem outro grupo: avisa, não trava
assert.strictEqual(preReservaNoCaminho([pre, { ...fechado, hora: '10:00', campos: [1, 2, 3] }] as any, { hora: '10:00', pessoas: 2 })?.hasOwnProperty('fechado'), true) // fechado manda mais do que a pré-reserva
const todos = { ...fechado, pessoas: 18, campos: [1, 2, 3] }
assert.deepStrictEqual(['13:15', '13:30', '15:45', '16:00'].filter(h => horasCheias([todos], 2).includes(h)), ['13:30', '15:45'])
// Última hora para começar uma reserva do site: 19:15; festas 18:30, ou 18:00 com mais de 18
assert.deepStrictEqual([horasDoSite('experience', 2), horasDoSite('kids_party', 18), horasDoSite('kids_party', 19)].map(h => [h[0], h[h.length - 1], h.length]), [['10:00', '19:15', 38], ['10:00', '18:30', 35], ['10:00', '18:00', 33]])
console.log('ok')
