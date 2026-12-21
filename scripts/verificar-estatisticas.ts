// Verificação das contas dos dashboards: npx tsx scripts/verificar-estatisticas.ts
import assert from 'node:assert'
import { dozeMeses, estatisticasLeads, estatisticasReservas, somarDias, diaDaSemana, type Lead, type Reserva } from '../src/lib/crm/estatisticas'
import { NUMERO_DE_TESTE } from '../src/lib/crm/testes'

assert.equal(somarDias('2026-03-01', -1), '2026-02-28')
assert.equal(diaDaSemana('2026-12-07'), 0) // segunda
assert.deepStrictEqual([dozeMeses('2026-12-31')[0], dozeMeses('2026-12-31')[11], dozeMeses('2027-01-05')[0]], ['2026-01', '2026-12', '2026-02'])

const agora = new Date('2026-12-07T12:00:00Z')
const lead = (x: Partial<Lead>): Lead => ({ _id: Math.random(), fase: 'new', createdAt: new Date('2026-12-01T10:00:00Z'), mudancas: [], ...x })
const ganha = lead({
  fase: 'booked', origem: 'meta', contactadaEm: new Date('2026-12-01T12:00:00Z'),
  mudancas: [{ de: 'new', para: 'contacted', em: new Date('2026-12-01T12:00:00Z') }, { de: 'contacted', para: 'booked', em: new Date('2026-12-04T10:00:00Z') }],
})
const perdida = lead({ fase: 'lost', faseAnterior: 'offer_sent', origem: 'meta', contactadaEm: new Date('2026-12-03T10:00:00Z'), motivoPerda: 'price', mudancas: [{ de: 'offer_sent', para: 'lost', em: new Date('2026-12-05T10:00:00Z') }] })
const parada = lead({ origem: 'website', ultimoMovimento: new Date('2026-11-25T12:00:00Z'), dataPretendida: '2026-12-01' })
const nova = lead({ createdAt: new Date('2026-12-07T11:00:00Z'), ultimoMovimento: new Date('2026-12-07T11:00:00Z') })
const velha = lead({ createdAt: new Date('2026-11-28T10:00:00Z') })
const l = estatisticasLeads([ganha, perdida, parada, nova, velha], [parada, nova], '2026-12-01', '2026-12-07', agora)
assert.deepStrictEqual([l.resumo.recebidas, l.resumo.ganhas, l.resumo.perdidas, l.resumo.abertas], [4, 1, 1, 2])
assert.deepStrictEqual([l.resumo.conversao, l.resumo.conversaoFechadas, l.resumo.diasGanhar], [0.25, 0.5, 3])
assert.equal(l.resumo.horasContacto, 25) // (2 h + 48 h) / 2
assert.equal(l.resumo.em24h, 1 / 3) // a nova ainda não conta
assert.deepStrictEqual(l.funil.map(f => f.n), [4, 2, 2, 1, 1, 0]) // a perdida chegou a Offer sent
assert.equal(estatisticasLeads([lead({ fase: 'contacted', mudancas: [{ de: 'contacted', para: 'booked', em: agora }, { de: 'booked', para: 'contacted', em: agora }] })], [], '2026-12-01', '2026-12-07', agora).funil[4].n, 0) // voltou para trás
assert.equal(l.antes.recebidas, 1)
assert.deepStrictEqual([l.agora.abertas, l.agora.paradas7, l.dataPassada.length], [2, 1, 1])
assert.deepStrictEqual(l.paradas.filter(p => p.n).map(p => [p.desde, p.ate]), [[10, 19], [0, 1]])
assert.deepStrictEqual(l.origem.map(o => [o.chave, o.recebidas, o.conversao]), [['meta', 2, 0.5], ['website', 1, 0], ['other', 1, 0]])
assert.equal(l.meses[11].recebidas, 4)
assert.equal(estatisticasLeads([], [], '2026-12-01', '2026-12-07', agora).resumo.conversao, null)
// Porque não fecharam: as que não foram ganhas, perdidas por motivo e abertas por fase; e o que escreveram ao perdê-las
assert.deepStrictEqual(l.naoFechadas.map(x => [x.chave, x.n]), [['open:new', 2], ['lost:price', 1]])
const nf = estatisticasLeads([lead({ fase: 'lost', motivoPerda: 'other', motivoPerdaTexto: 'Foram a outro sítio' }), lead({ fase: 'lost' }), lead({ fase: 'lost' }), lead({ fase: 'lost', faseAnterior: 'venue_visit' })], [], '2026-12-01', '2026-12-07', agora)
assert.deepStrictEqual(nf.naoFechadas.map(x => [x.chave, x.n]), [['lost:', 2], ['lost:other', 1], ['semMotivo:offer_sent', 1]])
assert.deepStrictEqual(nf.motivosEscritos.map(x => x.texto), ['Foram a outro sítio'])

const reserva = (x: Partial<Reserva>): Reserva => ({ estado: 'booked', tipo: 'experience', data: '2026-12-07', hora: '15:00', pessoas: 4, linhas: [], pagamentos: [], ...x })
const linha = (nome: string, quantidade: number, precoCentimos: number, descontoCentimos = 0) => ({ nome, quantidade, precoCentimos, taxaIva: 23, descontoCentimos })
const r = estatisticasReservas([
  reserva({ tipo: 'kids_party', data: '2026-12-08', pessoas: 10, linhas: [linha('Festa de Aniversário', 10, 2000, 2000), linha('Menu de aniversário sem bolo', 10, 450)], pagamentos: [{ valorCentimos: 5000, metodo: 'cash', data: new Date('2026-12-07T12:00:00Z') }] }), // feriado
  reserva({ antiga: true, pessoas: 20, tipo: 'teambuilding' }),
  reserva({ estado: 'cancelled', linhas: [linha('X', 1, 99999)] }),
  reserva({ tipo: 'sale', pessoas: 0, linhas: [linha('Cola', 2, 200)], pagamentos: [{ valorCentimos: 400, metodo: 'card', data: new Date('2026-12-07T12:00:00Z') }] }),
  reserva({ data: '2026-11-30', linhas: [linha('Jogo', 4, 2250)] }),
], new Map(), '2026-12-01', '2026-12-10')
assert.deepStrictEqual([r.resumo.n, r.resumo.pessoas, r.resumo.valor, r.resumo.emFalta, r.resumo.ticket, r.resumo.porPessoa], [2, 30, 22500, 17500, 22500, 2250])
assert.deepStrictEqual([r.vendas.n, r.vendas.valor, r.antigas, r.resumo.canceladas, r.antes.valor], [1, 400, 1, 1, 9000])
assert.deepStrictEqual([r.festas[0].n, r.festas[1].n, r.festas[1].partes.semBolo.qtd, r.festas[1].partes.experiencia.valor], [0, 1, 10, 18000])
assert.deepStrictEqual(r.metodos.map(m => [m.chave, m.valor]), [['cash', 5000], ['card', 400]])
assert.deepStrictEqual(r.atividades.map(a => [a.tipo, a.n, a.peso]).sort(), [['kids_party', 1, 0.5], ['teambuilding', 1, 0.5]])
assert.equal(r.mapa[0]['15'], 20)
assert.deepStrictEqual([r.meses[10].n, r.meses[11].n, r.meses[11].vendas], [1, 2, 400])
// As reservas de teste ficam de fora das contas; as verdadeiras (a partir da 19) não
assert.deepStrictEqual(['DEMO-01', 'BKN-0000000001', 'BKN-0000000018', 'BKN-0000000019', 'BKN-0000000021', 'BKN-0000000022', 'BKN-0000000113', 'VND-000004', 'VND-000005', 'VND-000021'].filter(n => !NUMERO_DE_TESTE.test(n)), ['BKN-0000000019', 'BKN-0000000021', 'BKN-0000000113', 'VND-000005', 'VND-000021'])
console.log('ok')
