// Verifica as contas do Marketing: npx tsx scripts/verificar-marketing.ts
import assert from 'node:assert/strict'
import { dadosMarketing, linhasDoOffice, type LinhaMarketing } from '../src/lib/crm/marketing'

const linha = (dia: string, campanha: string, canal: LinhaMarketing['canal'], gasto: number, cliques: number, retorno: number): LinhaMarketing =>
  ({ dia, campanha, canal, gasto, cliques, retorno, impressoes: cliques * 50, interacoes: cliques * 2, leads: 0, reservas: retorno ? 1 : 0 })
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
assert.deepEqual(d.campanhas.map(c => [c.nome, c.canal, c.ativa]), [['A', 'meta', false], ['A', 'google_ads', true], ['B', 'meta', false]])
assert.equal(d.campanhas[2].porClique, null, 'sem cliques não há custo por clique')
assert.deepEqual(d.canais.map(c => [c.canal, c.gasto]), [['google_ads', 2000], ['meta', 1000]])
assert.deepEqual([d.meses.length, d.meses[11].mes, d.meses[11].gasto, d.meses[10].gasto], [12, '2026-12', 3000, 500])
assert.equal(pedir({ canal: 'meta' }).resumo.gasto, 1000)
const futuro = pedir({ de: '2027-01-01', ate: '2027-01-31' })
assert.deepEqual([futuro.resumo.gasto, futuro.antes.gasto, futuro.resumo.porEuro], [0, 0, null], 'datas no futuro não dão nada')

// Os números verdadeiros: leads de anúncios (ganhas contam como reserva) e reservas pagas no site que vieram de um anúncio
const real = linhasDoOffice(
  [
    { createdAt: new Date('2026-12-02T10:00:00Z'), origem: 'meta', fase: 'invoiced', proveniencia: { campanha: 'Natal' }, linhas: [{ quantidade: 2, precoCentimos: 1500, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'chatgpt', fase: 'new' },
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'website', fase: 'invoiced' }, // não veio de anúncio: fica de fora
    { createdAt: new Date('2026-12-03T10:00:00Z'), origem: 'meta', fase: 'lost', proveniencia: { campanha: '' } },
  ],
  [
    { createdAt: new Date('2026-12-04T23:30:00Z'), estado: 'booked', proveniencia: { canal: 'chatgpt', campanha: '' }, linhas: [{ quantidade: 4, precoCentimos: 2000, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-04T10:00:00Z'), estado: 'cancelled', proveniencia: { canal: 'chatgpt' }, linhas: [{ quantidade: 1, precoCentimos: 2000, taxaIva: 23 }] },
    { createdAt: new Date('2026-12-04T10:00:00Z'), estado: 'booked', linhas: [{ quantidade: 1, precoCentimos: 2000, taxaIva: 23 }] }, // sem anúncio
  ],
)
assert.deepEqual(real.map(l => [l.dia, l.canal, l.campanha, l.leads, l.reservas, l.retorno, l.gasto]), [
  ['2026-12-02', 'meta', 'Natal', 1, 1, 3000, 0],
  ['2026-12-03', 'chatgpt', '', 1, 0, 0, 0],
  ['2026-12-03', 'meta', '', 1, 0, 0, 0],
  ['2026-12-04', 'chatgpt', '', 0, 1, 8000, 0], // dia de Lisboa
])
const r2 = dadosMarketing(real, { de: '2026-12-01', ate: '2026-12-31', canal: 'chatgpt', hoje: '2026-12-21' }).resumo
assert.deepEqual([r2.leads, r2.reservas, r2.retorno, r2.porEuro], [1, 1, 8000, null])
console.log('Marketing: tudo certo')
// De onde veio, pelo endereço de entrada
import { origemDoEndereco } from '../src/lib/crm/enquiries'
assert.deepEqual(origemDoEndereco('/reservar/?utm_source=chatgpt.com'), { origem: 'chatgpt', campanha: '' })
assert.deepEqual(origemDoEndereco('/?utm_source=linkedin&utm_campaign=Empresas'), { origem: 'linkedin', campanha: 'Empresas' })
assert.equal(origemDoEndereco('/reservar/').origem, 'website')
console.log('Origem: tudo certo')
