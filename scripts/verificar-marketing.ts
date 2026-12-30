// Verifica as contas do Marketing: npx tsx scripts/verificar-marketing.ts
import assert from 'node:assert/strict'
import { comValorDaReserva, dadosMarketing, linhasDoOffice, semSaber, type LinhaMarketing } from '../src/lib/crm/marketing'

const linha = (dia: string, campanha: string, canal: LinhaMarketing['canal'], gasto: number, cliques: number, retorno: number): LinhaMarketing =>
  ({ dia, campanha, canal, gasto, cliques, retorno, liquido: Math.round(retorno / 1.23), impressoes: cliques * 50, interacoes: cliques * 2, leads: 0, reservas: retorno ? 1 : 0, semValor: 0 })
const linhas = [
  linha('2026-11-25', 'A', 'meta', 500, 10, 0),
  linha('2026-12-01', 'A', 'meta', 1000, 40, 6000),
  linha('2026-12-09', 'A', 'google_ads', 2000, 20, 0), // o mesmo nome noutro sítio é outra campanha
  linha('2026-12-05', 'B', 'meta', 0, 0, 0),
]
const pedir = (p: Partial<Parameters<typeof dadosMarketing>[1]> = {}) => dadosMarketing(linhas, { de: '2026-12-01', ate: '2026-12-31', canal: '', hoje: '2026-12-09', ...p })

const d = pedir()
assert.equal(d.dias, 9, 'o mês ainda a meio conta só até hoje')
assert.deepEqual([d.resumo.gasto, d.resumo.cliques, d.resumo.interacoes, d.resumo.retorno], [3000, 60, 120, 6000])
assert.deepEqual([d.resumo.porClique, d.resumo.porEuro, d.resumo.porReserva], [50, 2, 3000])
assert.equal(d.antes.gasto, 500, 'compara com os 9 dias antes')
assert.deepEqual(d.campanhas.map(c => [c.nome, c.canal, c.ativa]), [['A', 'meta', undefined], ['A', 'google_ads', undefined], ['B', 'meta', undefined]])
// Aparecem todas, também as desativadas, as que não gastaram nestas datas e as que nunca gastaram
const todas = [{ canal: 'meta' as const, nome: 'A', ativa: true }, { canal: 'meta' as const, nome: 'B', ativa: false }, { canal: 'meta' as const, nome: 'C', ativa: false }]
const comTodas = (p: object) => dadosMarketing(linhas, { de: '2026-12-08', ate: '2026-12-31', canal: '', hoje: '2026-12-09', ...p }, todas)
assert.deepEqual(comTodas({}).campanhas.map(c => [c.nome, c.canal, c.ativa, c.gasto]), [['A', 'google_ads', undefined, 2000], ['A', 'meta', true, 0], ['B', 'meta', false, 0], ['C', 'meta', false, 0]])
assert.deepEqual([comTodas({}).resumo.gasto, comTodas({ canal: 'google_ads' }).campanhas.length], [2000, 1], 'as paradas não mudam os totais')
assert.equal(d.campanhas[2].porClique, null, 'sem cliques não há custo por clique')
assert.deepEqual(d.sitios.map(c => [c.canal, c.gasto]), [['meta', 1000], ['google_ads', 2000], ['tiktok', 0], ['linkedin', 0], ['chatgpt', 0], ['website', 0]], 'aparecem todos os sítios')
assert.deepEqual([d.meses.length, d.meses[11].mes, d.meses[11].gasto, d.meses[10].gasto], [12, '2026-12', 3000, 500])
assert.equal(pedir({ canal: 'meta' }).resumo.gasto, 1000)
// O gasto do LinkedIn de antes de se guardar quem vinha de lá conta no total, mas não entra no que cada euro rendeu
const comLinkedin = (canal: string) => dadosMarketing([...linhas, linha('2026-12-02', 'L', 'linkedin', 9000, 30, 0), linha('2026-12-22', 'L', 'linkedin', 1000, 10, 500)], { de: '2026-12-01', ate: '2026-12-09', canal, hoje: '2026-12-31' }).resumo
assert.deepEqual([comLinkedin('').gasto, comLinkedin('').semRasto, comLinkedin('').porEuro, comLinkedin('').porReserva], [12000, 9000, 2, 3000])
assert.deepEqual([comLinkedin('linkedin').gasto, comLinkedin('linkedin').porEuro, comLinkedin('linkedin').porLead], [9000, null, null])
assert.equal(dadosMarketing([linha('2026-12-22', 'L', 'linkedin', 1000, 10, 500)], { de: '2026-12-01', ate: '2026-12-31', canal: 'linkedin', hoje: '2026-12-31' }).resumo.porEuro, 0.5, 'daí em diante já conta')
assert.deepEqual([semSaber({ canal: 'linkedin', ...comLinkedin('linkedin') }), semSaber({ canal: '', ...comLinkedin('') })], [true, false], 'anúncios antigos do LinkedIn: não se sabe que pedidos trouxeram')
const semPreco = (semValor: number) => dadosMarketing([{ ...linha('2026-12-01', 'A', 'meta', 1000, 10, 0), reservas: 2, retorno: semValor < 2 ? 500 : 0, semValor }], { de: '2026-12-01', ate: '2026-12-31', canal: '', hoje: '2026-12-09' }).resumo.porEuro
assert.deepEqual([semPreco(2), semPreco(1)], [null, 0.5], 'sem o preço de nenhuma reserva não se sabe quanto rendeu')
const diasGasto = (de: string) => dadosMarketing([linha('2026-12-05', 'A', 'meta', 1000, 10, 0)], { de, ate: '2026-12-31', canal: 'meta', hoje: '2026-12-09' }).diasComGasto
assert.deepEqual([diasGasto('2026-12-01'), diasGasto('2026-12-08')], [5, 2], 'o gasto por dia conta só desde o primeiro dia com gasto')
const antigo = [...linhas, linha('2025-03-28', 'L', 'linkedin', 9000, 30, 0)]
const desdeQuando = (canal: string) => { const x = dadosMarketing(antigo, { de: '2026-06-01', ate: '2026-06-30', canal, hoje: '2026-12-31' }); return [x.desdeGasto, x.comparaGasto] }
assert.deepEqual([desdeQuando(''), desdeQuando('linkedin')], [['2026-11-25', false], ['2025-03-28', true]], 'os dados antigos do LinkedIn não chegam para comparar o geral')
const futuro = pedir({ de: '2027-01-01', ate: '2027-01-31' })
assert.deepEqual([futuro.resumo.gasto, futuro.antes.gasto, futuro.resumo.porEuro], [0, 0, null], 'datas no futuro não dão nada')

// Os números verdadeiros: leads de anúncios (ganhas contam como reserva) e reservas pagas no site que vieram de um anúncio
const real = linhasDoOffice(
  [
    { createdAt: new Date('2026-12-02T10:00:00Z'), origem: 'meta', fase: 'invoiced', proveniencia: { campanha: 'Natal' }, linhas: [{ quantidade: 2, precoCentimos: 1500, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'chatgpt', fase: 'new' },
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'website', fase: 'invoiced', proveniencia: { formulario: 'Contactos' } }, // sem anúncio: conta no site
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'meta', fase: 'lost', proveniencia: { campanha: '' } },
  ],
  [
    { createdAt: new Date('2026-12-04T23:30:00Z'), estado: 'booked', proveniencia: { canal: 'chatgpt', campanha: '' }, linhas: [{ quantidade: 4, precoCentimos: 2000, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-04T10:00:00Z'), estado: 'cancelled', proveniencia: { canal: 'chatgpt' }, linhas: [{ quantidade: 1, precoCentimos: 2000, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-04T10:00:00Z'), estado: 'booked', origem: 'website', tipo: 'kids_party', linhas: [{ quantidade: 1, precoCentimos: 2000, taxaIva: 23 }] }, // sem anúncio: conta no site
    { createdAt: new Date('2026-12-04T10:00:00Z'), estado: 'booked', origem: 'walk_in', linhas: [{ quantidade: 1, precoCentimos: 2000, taxaIva: 23 }] }, // ao balcão: fica de fora
  ],
)
assert.deepEqual(real.map(l => [l.dia, l.canal, l.campanha, l.leads, l.reservas, l.retorno, l.gasto]), [
  ['2026-12-02', 'meta', 'Natal', 1, 1, 3000, 0],
  ['2026-12-03', 'chatgpt', '', 1, 0, 0, 0],
  ['2026-12-03', 'meta', '', 1, 0, 0, 0],
  ['2026-12-03', 'website', 'Contactos', 1, 1, 0, 0],
  ['2026-12-04', 'chatgpt', '', 0, 1, 8000, 0], // dia de Lisboa
  ['2026-12-04', 'website', 'online_kids_party', 0, 1, 2000, 0],
])
const verReal = (canal: string) => dadosMarketing(real, { de: '2026-12-01', ate: '2026-12-31', canal, hoje: '2026-12-21' })
assert.deepEqual([verReal('').resumo.reservas, verReal('').resumo.retorno, verReal('').campanhas.some(c => c.canal === 'website')], [2, 11000, false], 'o geral dos anúncios não leva o que se vende no site')
assert.deepEqual([verReal('website').resumo.leads, verReal('website').resumo.reservas, verReal('website').resumo.retorno], [1, 2, 2000])
assert.equal(verReal('meta').sitios.find(s => s.canal === 'website')!.reservas, 2, 'a tabela de todos os sítios não muda com o separador')
const r2 = dadosMarketing(real, { de: '2026-12-01', ate: '2026-12-31', canal: 'chatgpt', hoje: '2026-12-21' }).resumo
assert.deepEqual([r2.leads, r2.reservas, r2.retorno, r2.porEuro], [1, 1, 8000, null])

// Sem IVA, cada produto com a sua taxa e depois do desconto da reserva: (12300 a 23% + 11300 a 13%) menos metade
const comMenu = linhasDoOffice([], [{ createdAt: '2026-12-04T10:00:00Z', origem: 'website', tipo: 'kids_party', descontoCentimos: 11800, linhas: [{ quantidade: 1, precoCentimos: 12300, taxaIva: 23 }, { quantidade: 2, precoCentimos: 5650, taxaIva: 13 }] }])
const iva = (semIva: boolean) => { const x = dadosMarketing(comMenu, { de: '2026-12-01', ate: '2026-12-31', canal: 'website', hoje: '2026-12-21', semIva }); return [x.resumo.retorno, x.meses[11].retorno, x.campanhas[0].retorno] }
assert.deepEqual([iva(false), iva(true)], [[11800, 11800, 11800], [10000, 10000, 10000]])

// Leads do Salesforce: contam na campanha que usava o formulário, e o preço vem da reserva que a mesma pessoa fez a seguir
const preco = [{ quantidade: 1, precoCentimos: 5000, taxaIva: 23 }]
const mistura = (campanha: string) => dadosMarketing([linha('2026-12-01', 'A', 'meta', 1000, 10, 3000), { ...linha('2026-12-01', campanha, 'meta', 0, 0, 0), leads: 4 }], { de: '2026-12-01', ate: '2026-12-31', canal: '', hoje: '2026-12-09' })
assert.deepEqual([mistura('A').campanhas[0].porLead, mistura('A').campanhas[0].porEuro, mistura('A').semNome], [250, 3, false])
assert.deepEqual([mistura('').campanhas[0].porLead, mistura('').campanhas[0].porEuro, mistura('').resumo.porLead, mistura('').semNome], [null, null, 250, true], 'com pedidos sem campanha só o total é certo')
const antigas = comValorDaReserva([
  { createdAt: '2026-11-20T10:00:00Z', origem: 'meta', fase: 'invoiced', cliente: 'c1', proveniencia: { campanha: 'Meta Ads - Aniversarios' } },
  { createdAt: '2026-11-20T10:00:00Z', origem: 'meta', fase: 'booked', cliente: 'c2', proveniencia: { campanha: 'ig' } },
  { createdAt: '2026-11-20T10:00:00Z', origem: 'meta', fase: 'lost', cliente: 'c1', proveniencia: { campanha: 'Meta Ads - Natal Empresas' } },
], [
  { cliente: 'c1', createdAt: '2026-11-25T10:00:00Z', linhas: preco },
  { cliente: 'c1', createdAt: '2026-10-01T10:00:00Z', linhas: [{ ...preco[0], precoCentimos: 900 }] }, // antes do pedido: não veio dele
  { cliente: 'c2', createdAt: '2026-10-01T10:00:00Z', linhas: preco },
])
assert.deepEqual(linhasDoOffice(antigas, []).map(l => [l.campanha, l.leads, l.reservas, l.retorno, l.semValor]), [
  ['', 1, 1, 0, 1],
  ['Forms Facebook | Team Building | Portugal', 1, 0, 0, 0],
  ['Leads | Aniversários | Portugal', 1, 1, 5000, 0],
])
// O que veio do BookNow aparece à parte do site novo, e uma reserva sem preço não entra na média
const doBookNow = linhasDoOffice([], [{ ...{ createdAt: '2026-11-25T10:00:00Z', origem: 'website', tipo: 'experience' }, referenciaExterna: 'booknow-1', linhas: preco }, { createdAt: '2026-11-25T10:00:00Z', origem: 'website', tipo: 'experience', referenciaExterna: 'woo-1', linhas: [] }])
assert.deepEqual(doBookNow.map(l => [l.campanha, l.reservas, l.semValor]), [['booknow_experience', 1, 0], ['online_experience', 1, 1]])
const nov = (de: string) => dadosMarketing(doBookNow, { de, ate: '2026-12-31', canal: 'website', hoje: '2026-12-31' })
assert.equal(nov('2026-11-01').resumo.media, 5000)
assert.deepEqual([nov('2026-12-20').compara, nov('2026-11-01').compara], [true, false], 'sem dados desde o início do período anterior não se compara')
// Pediu informações e depois reservou no site: é uma reserva, não duas
const doSite = [{ _id: 'r1', cliente: 'c1', createdAt: '2026-11-25T10:00:00Z', origem: 'website', tipo: 'experience', linhas: preco }]
const ganhaNoSite = comValorDaReserva([{ createdAt: '2026-11-20T10:00:00Z', origem: 'website', fase: 'invoiced', cliente: 'c1', proveniencia: { campanha: 'jotform' } }], doSite)
assert.deepEqual(linhasDoOffice(ganhaNoSite, doSite).map(l => [l.campanha, l.leads, l.reservas, l.retorno]), [['jotform', 1, 1, 5000]])
console.log('Marketing: tudo certo')
// De onde veio, pelo endereço de entrada
import { origemDoEndereco } from '../src/lib/crm/enquiries'
assert.deepEqual(origemDoEndereco('/reservar/?utm_source=chatgpt.com'), { origem: 'chatgpt', campanha: '' })
assert.deepEqual(origemDoEndereco('/?utm_source=linkedin&utm_campaign=Empresas'), { origem: 'linkedin', campanha: 'Empresas' })
assert.equal(origemDoEndereco('/reservar/').origem, 'website')
console.log('Origem: tudo certo')
