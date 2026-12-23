// Verificação de preços, descontos, IVA e feriados: npx tsx scripts/verificar-precos.ts
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { descontoValido, estadoDesconto, precoSemDesconto, precoUnitario, repartirDesconto, repartirPagamento, totais } from '../src/lib/crm/precos'
import { CATALOGO_SITE, ofertaPeloNome, produtoDaOferta, PRODUTOS_WOO } from '../src/lib/crm/catalogoSite'
import { DESCONTO_GRUPO, faltaAoGrupo, PRODUTOS_PACK } from '../src/lib/crm/grupos'
import { mudarParticipantes } from '../src/lib/crm/participantes'
import { anoDeComissoes, categoriaDaLinha, ganho, outroMes, percentagensDoMes, pontuacoes, rankingDeVendas, vendasDoParkPorMes, vendasPagas } from '../src/lib/crm/comissoes'
import { feriado, fimDeSemana } from '../src/lib/crm/feriados'

// Ranking para os horários: 3 h a mais para o 1º, 0 para o último; sem vendas não entra
// Pontos: 10 por reserva, 5 por lead, 1 por cada 10 € no bar (os cêntimos que sobram não contam)
assert.deepStrictEqual(pontuacoes(['a', 'b'], { reservas: { a: 2 }, leads: { a: 1, b: 3 }, barCentimos: { b: 2599, c: 9999 } }),
  [{ id: 'a', reservas: 2, leads: 1, bar: 0, pontos: 25 }, { id: 'b', reservas: 0, leads: 3, bar: 2, pontos: 17 }])
const rank = (v: Record<string, number>) => rankingDeVendas(v).map(x => `${x.id}${x.lugar}:${x.horas}`).join(' ')
assert.equal(rank({ a: 0, b: 900, c: 100 }), 'b1:3 c2:1.5')
assert.equal(rank({ a: 50, b: 900, c: 50 }), 'b1:3 a2:0 c2:0')
assert.equal(rank({ a: 50, b: 50 }), 'a1:0 b1:0')
assert.equal(rank({ a: 0, b: -20 }), '')

// Packs de bebidas com e sem espumante (23/12/2026): todos menos as 2 horas de bar aberto se vendem no site
assert.deepStrictEqual(PRODUTOS_PACK.map(c => CATALOGO_SITE.find(p => p.codigo === c)?.precoCentimos), [349, 499, 1230, 1499, 2460, 2998])
assert.deepStrictEqual(PRODUTOS_PACK.filter(c => !Object.values(PRODUTOS_WOO).includes(c)), ['bar-aberto-2h', 'bar-aberto-2h-espumante'])

const tb = { precoCentimos: 2250, escaloes: [{ de: 40, precoCentimos: 1800 }, { de: 20, precoCentimos: 2000 }] }
assert.deepStrictEqual([1, 19, 20, 39, 40, 90].map(n => precoUnitario(tb, n)), [2250, 2250, 2000, 2000, 1800, 1800])
assert.equal(precoUnitario({ precoCentimos: 500 }, 10), 500)

// Desconto só de um produto: por cima do escalão e só entre as datas
const dez = { ...tb, desconto: { valor: 10, emPercentagem: true, de: '2026-12-10', ate: '2026-12-12' } }
assert.deepStrictEqual(['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'].map(d => precoUnitario(dez, 1, d)), [2250, 2025, 2025, 2250])
assert.deepStrictEqual([precoUnitario(dez, 40, '2026-12-11'), precoSemDesconto(dez, 40)], [1620, 1800])
assert.equal(precoUnitario({ precoCentimos: 210, desconto: { valor: 15, emPercentagem: true } }, 1), 179) // 178,5 arredonda
assert.equal(precoUnitario({ precoCentimos: 150, desconto: { valor: 200, emPercentagem: false, de: '', ate: '' } }, 3), 0) // nunca negativo
assert.deepStrictEqual(['2026-12-09', '2026-12-13'].map(d => estadoDesconto(dez.desconto, d)), ['futuro', 'acabou'])
const vale = (valor: number, emPercentagem: boolean, de = '', ate = '') => descontoValido({ valor, emPercentagem, de, ate }, 500)
assert.deepStrictEqual([vale(100, true), vale(101, true), vale(500, false), vale(501, false), vale(0, true), vale(NaN, true), vale(5, true, '2026-12-12', '2026-12-10')], [true, false, true, false, false, false, false])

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

const ec = { festas: 2, bar: 3.5 }
assert.deepStrictEqual([ganho({ festas: 50000, bar: 100000 }, ec), ganho({ festas: -500 }, ec), ganho({ experiencias: 1000 }, ec)], [4500, 0, 0])
assert.deepStrictEqual([categoriaDaLinha({ codigo: 'play-again', categoria: 'experience' }, 'kids_party'), categoriaDaLinha({ categoria: 'drinks' }, 'teambuilding'), categoriaDaLinha({ categoria: 'experience' }, 'kids_party'), categoriaDaLinha({ categoria: 'school' }, 'school'), categoriaDaLinha(undefined, 'sale'), categoriaDaLinha({ categoria: 'food', comissao: 'nenhuma' }, 'kids_party'), categoriaDaLinha({ categoria: 'experience', comissao: 'bar' }, 'kids_party'), categoriaDaLinha({ categoria: 'room' }, 'room_rental')], ['play_again', 'bar', 'festas', 'experiencias', 'bar', 'fora', 'bar', 'fora'])
// O plano: sobe aos 12 500 € e aos 25 000 €; o que o admin muda a uma pessoa ganha ao plano, mesmo 0
assert.deepStrictEqual([percentagensDoMes(1_249_999).bar, percentagensDoMes(1_250_000).bar, percentagensDoMes(2_500_000).play_again, percentagensDoMes(0, { bar: 0 }).bar], [5, 10, 35, 0])
// A linha do plano vem do que o The Park vendeu: 13 000 € -> 10% dos 100 € de bar
const comPark = anoDeComissoes('2026', [{ mes: '2026-12', tipo: 'fora', base: 5000 }, { mes: '2026-12', tipo: 'bar', base: 10000 }], {}, { '2026-12': 1_300_000 })[11]
assert.deepStrictEqual([comPark.base, comPark.escalao, comPark.valor], [15000, 1, 1000])

// Comissões: cada produto é de quem o vendeu, sem IVA, e só a parte paga no mês
const reserva = {
  _id: 1, numero: 'BKN-1', nomeCliente: 'Rui', tipo: 'kids_party', responsavel: { id: 'a' },
  linhas: [{ quantidade: 10, precoCentimos: 2460, taxaIva: 23, nome: 'Festa' }, { quantidade: 2, precoCentimos: 1230, taxaIva: 23, nome: 'Fino', produto: 'fino', utilizador: { id: 'b' } }],
  pagamentos: [{ valorCentimos: 13530, data: '2026-12-05T10:00:00Z' }, { valorCentimos: 13530, data: '2027-01-05T10:00:00Z' }],
}
const pagas = vendasPagas([reserva], p => (p === 'fino' ? { categoria: 'drinks' } : undefined))
const vendas = (eu: string, mes: string) => pagas.filter(x => x.pessoa === eu && x.mes === mes).map(x => [x.tipo, x.base])
assert.deepStrictEqual(vendas('a', '2026-12'), [['festas', 10000]])
assert.deepStrictEqual(vendas('b', '2027-01'), [['bar', 1000]])
assert.deepStrictEqual(vendas('b', '2026-11'), [])
// Lead com várias pessoas: divide-se em partes iguais, e as partes somam o total ao cêntimo
const linha = (produto: string, id: string, precoCentimos = 12300) => ({ quantidade: 1, precoCentimos, taxaIva: 23, nome: produto, produto, utilizador: { id } })
const CATS: Record<string, any> = { tb: { categoria: 'teambuilding' }, fino: { categoria: 'drinks' }, pa: { codigo: 'play-again' } }
const repartir = (linhas: any[], partilha: string[] | undefined, pago?: number) => vendasPagas([{ _id: 2, numero: 'BKN-2', nomeCliente: 'X', tipo: 'teambuilding', responsavel: { id: 'chefe' }, criadoPor: { id: 'chefe' }, partilha: partilha?.map(id => ({ id, nome: id })), linhas, pagamentos: [{ valorCentimos: pago ?? linhas.reduce((t, l) => t + l.precoCentimos, 0), data: '2026-12-05T10:00:00Z' }] }], p => CATS[p as string])
  .map(v => [v.pessoa, v.tipo, v.base, v.dividida])
assert.deepStrictEqual(repartir([linha('tb', 'a')], ['a', 'b']), [['a', 'teambuilding', 5000, 2], ['b', 'teambuilding', 5000, 2]]) // 100 € sem IVA: 5 € a 5% passam a 2,50 € para cada
assert.deepStrictEqual(repartir([linha('tb', 'chefe')], ['a', 'b']), [['a', 'teambuilding', 5000, 2], ['b', 'teambuilding', 5000, 2]]) // quem fez a reserva não é da lead
assert.deepStrictEqual(repartir([linha('tb', 'a'), linha('tb', 'b')], ['a', 'b', 'c']).map(v => v[2]), [6667, 6666, 6667])
assert.deepStrictEqual(repartir([linha('tb', 'a')], ['a', 'b'], -12300).map(v => v[2]), [-5000, -5000]) // devolução
assert.deepStrictEqual(repartir([linha('tb', 'a'), linha('fino', 'host', 1230), linha('pa', 'b', 1230)], ['a', 'b']), [['a', 'teambuilding', 5000, 2], ['b', 'teambuilding', 5000, 2], ['host', 'bar', 1000, undefined], ['b', 'play_again', 1000, undefined]])
assert.deepStrictEqual(repartir([linha('tb', 'a')], undefined), [['a', 'teambuilding', 10000, undefined]]) // uma pessoa só: como até aqui
// Reserva de uma lead: 30% para quem a criou (se for da equipa) e 70% para quem a fechou, em partes iguais se forem várias
const daLead = (criou: string | undefined, linhas: any[], partilha?: string[], pago?: number) => vendasPagas([{ _id: 3, numero: 'BKN-3', nomeCliente: 'Y', tipo: 'teambuilding', responsavel: { id: 'a' }, criadoPor: { id: 'a' }, criouLead: criou ? { id: criou, nome: criou } : undefined, partilha: partilha?.map(id => ({ id, nome: id })), linhas, pagamentos: [{ valorCentimos: pago ?? linhas.reduce((t, l) => t + l.precoCentimos, 0), data: '2027-01-05T10:00:00Z' }] }], p => CATS[p as string])
  .map(v => [v.pessoa, v.tipo, v.base, v.parte, v.dividida])
assert.deepStrictEqual(daLead('c', [linha('tb', 'a')]), [['c', 'teambuilding', 3000, 'criou', undefined], ['a', 'teambuilding', 7000, 'fechou', undefined]]) // 5 € a 5%: 1,50 € e 3,50 €
assert.deepStrictEqual(daLead('a', [linha('tb', 'a')]), [['a', 'teambuilding', 10000, undefined, undefined]]) // criou e fechou: tudo dela
assert.deepStrictEqual(daLead(undefined, [linha('tb', 'a')]), [['a', 'teambuilding', 10000, undefined, undefined]]) // do site ou do Salesforce: tudo de quem fecha
assert.deepStrictEqual(daLead('c', [linha('tb', 'a')], ['a', 'b']), [['c', 'teambuilding', 3000, 'criou', undefined], ['a', 'teambuilding', 3500, 'fechou', 2], ['b', 'teambuilding', 3500, 'fechou', 2]])
assert.deepStrictEqual(daLead('a', [linha('tb', 'a')], ['a', 'b']), [['a', 'teambuilding', 3000, 'criou', undefined], ['a', 'teambuilding', 3500, 'fechou', 2], ['b', 'teambuilding', 3500, 'fechou', 2]])
assert.deepStrictEqual(daLead('c', [linha('tb', 'a'), linha('fino', 'host', 1230), linha('pa', 'a', 1230)]), [['c', 'teambuilding', 3000, 'criou', undefined], ['a', 'teambuilding', 7000, 'fechou', undefined], ['host', 'bar', 1000, undefined, undefined], ['a', 'play_again', 1000, undefined, undefined]]) // o bar de outra pessoa e o Play Again não se dividem
assert.deepStrictEqual(daLead('c', [linha('tb', 'a')], undefined, -12300).map(v => v[2]), [-3000, -7000]) // devolução
const partes = daLead('c', [linha('tb', 'a', 1001)], ['a', 'b', 'd']).map(v => v[2] as number)
assert.deepStrictEqual([partes.length, partes.reduce((t, x) => t + x, 0)], [4, daLead(undefined, [linha('tb', 'a', 1001)])[0][2]]) // as partes somam o total, ao cêntimo
// As percentagens só valem no mês em que foram postas
const ano2026 = anoDeComissoes('2026', pagas.filter(x => x.pessoa === 'a'), { '2026-11': ec, '2026-12': { festas: 5 } }, {})
assert.deepStrictEqual([ano2026.length, ano2026[11].base, ano2026[11].percentagens.festas, ano2026[11].percentagens.bar, ano2026[11].valor], [12, 10000, 5, 5, 500])
// Num mês sem percentagens próprias vale o plano (5% até 12 500 €)
assert.equal(anoDeComissoes('2027', pagas.filter(x => x.pessoa === 'a'), { '2026-12': ec }, {})[0].valor, 500)
// O total do The Park conta todas as linhas pagas, de quem for: 200 € de festa + 20 € de bar, metade em cada mês
assert.deepStrictEqual(vendasDoParkPorMes([reserva]), { '2026-12': 11000, '2027-01': 11000 })
assert.deepStrictEqual([outroMes('2026-12', 1), outroMes('2027-01', -1)], ['2027-01', '2026-12'])

// Pagar com vários métodos: o que não se escreve é o resto
assert.deepStrictEqual(repartirPagamento([null], 5000), [5000])
assert.deepStrictEqual(repartirPagamento([2000, null], 5000), [2000, 3000])
assert.deepStrictEqual(repartirPagamento([null, 1000, null], 5000), [0, 1000, 4000])
assert.deepStrictEqual(repartirPagamento([6000, null], 5000), [6000, 0])
assert.deepStrictEqual(repartirPagamento([2000, 3000], 5000), [2000, 3000])

// Mais ou menos participantes
const prod = [{ _id: 'tb', ...tb }, { _id: 'bar', precoCentimos: 500 }]
const l = (produto: string, quantidade: number, precoCentimos: number, descontoCentimos = 0) => ({ _id: `${produto}${quantidade}`, produto, nome: produto, quantidade, precoCentimos, descontoCentimos })
const ver = (linhas: any[], de: number, para: number, presa = (_: any) => false, aParte = false) => {
  const r = mudarParticipantes(linhas, de, para, prod, presa, aParte)
  return [r.linhas.map(x => [x.produto, x.quantidade, x.precoCentimos, x.descontoCentimos]), r.sobram]
}
assert.deepStrictEqual(ver([l('tb', 10, 2250), l('bar', 10, 500, 1000), l('cafe', 3, 100)], 10, 12), [[['tb', 12, 2250, 0], ['bar', 12, 500, 1200], ['cafe', 3, 100, 0]], 0])
assert.deepStrictEqual(ver([l('tb', 18, 2250)], 18, 20), [[['tb', 20, 2000, 0]], 0]) // passa ao escalão dos 20
assert.deepStrictEqual(ver([l('tb', 18, 1990)], 18, 20), [[['tb', 20, 1990, 0]], 0]) // preço combinado à mão
assert.deepStrictEqual(ver([l('tb', 5, 2250)], 10, 12), [[['tb', 5, 2250, 0]], 0]) // não era para o grupo todo
assert.deepStrictEqual(ver([l('tb', 10, 2250)], 10, 12, () => false, true), [[['tb', 10, 2250, 0], ['tb', 2, 2250, 0]], 0]) // já pago: as 2 novas à parte
assert.deepStrictEqual(ver([l('tb', 10, 2250)], 10, 12, () => true), [[['tb', 10, 2250, 0], ['tb', 2, 2250, 0]], 0]) // já faturado
assert.deepStrictEqual(ver([l('tb', 10, 2250), l('tb', 2, 2250)], 12, 9, x => x._id === 'tb10'), [[['tb', 10, 2250, 0]], 1]) // a menos do que o faturado
assert.deepStrictEqual(ver([l('tb', 10, 2250), l('tb', 2, 2250)], 12, 13), [[['tb', 10, 2250, 0], ['tb', 3, 2250, 0]], 0])
assert(!('_id' in mudarParticipantes([l('tb', 10, 2250)], 10, 12, prod, () => true, false).linhas[1])) // a linha nova leva outro id

assert.equal(feriado('2026-12-08'), 'Imaculada Conceição')
assert.equal(feriado('2026-04-03'), 'Sexta-feira Santa')
assert.equal(feriado('2026-04-05'), 'Páscoa')
assert.equal(feriado('2027-03-28'), 'Páscoa')
assert.equal(feriado('2026-05-26'), 'Senhor de Matosinhos')
assert.equal(feriado('2026-06-04'), 'Corpo de Deus')
assert.equal(feriado('2026-12-07'), '')
assert(fimDeSemana('2026-12-08') && fimDeSemana('2026-12-12') && fimDeSemana('2026-12-13') && !fimDeSemana('2026-12-11'))
console.log('ok')

// Festas e team buildings (23/12/2026): mínimo de 12, um menu por pessoa e 10% a partir de 19, só na experiência
const doSite = (codigo: string) => CATALOGO_SITE.find(p => p.codigo === codigo)!
assert.deepStrictEqual(['aniversarios-semana', 'aniversarios-fim-de-semana', 'team-building', 'menu-cake', 'menu-no-cake'].map(c => [12, 18, 19, 29].map(n => precoUnitario(doSite(c), n))),
  [[1600, 1600, 1440, 1440], [2000, 2000, 1800, 1800], [2250, 2250, 2025, 2025], [650, 650, 650, 650], [450, 450, 450, 450]])
const festa = (...menus: [string, number][]) => [{ produto: { categoria: 'party', codigo: 'aniversarios-semana' }, quantidade: 15 }, ...menus.map(([codigo, quantidade]) => ({ produto: { categoria: 'food', codigo }, quantidade }))]
const equipa = [{ produto: { categoria: 'teambuilding', codigo: 'team-building' }, quantidade: 12 }]
assert.deepStrictEqual([faltaAoGrupo(festa(['menu-cake', 15]), 15), faltaAoGrupo(festa(['menu-cake', 10], ['menu-no-cake', 5]), 15), faltaAoGrupo(festa(['menu-cake', 14]), 15), faltaAoGrupo(festa(), 12), faltaAoGrupo(festa(['menu-cake', 11]), 11)], ['', '', 'menus', 'menus', 'pessoas'])
assert.deepStrictEqual([faltaAoGrupo(equipa, 12), faltaAoGrupo(equipa, 11), faltaAoGrupo([{ produto: { categoria: 'experience' }, quantidade: 4 }], 4)], ['', 'pessoas', ''])
assert.deepStrictEqual(['Team Building — 12 a 29 participantes', 'Team Building — 10 a 25 participantes', 'Team Building — 26 a 40 participantes'].map(n => produtoDaOferta(ofertaPeloNome(n), '2027-01-10')), Array(3).fill('team-building'))

// Os 10% de grupo começam no mesmo número no Office e no plugin do site: a partir daí os códigos não se juntam
assert(readFileSync('wordpress/thepark-crm/thepark-crm.php', 'utf8').includes(`(int) ($linha['quantity'] ?? 0) >= ${DESCONTO_GRUPO})`))
