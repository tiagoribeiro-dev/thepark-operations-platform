// Verificação das contas da Gestão Financeira: npx tsx scripts/verificar-financas.ts (não liga à base de dados nem ao Cloudware)
import assert from 'node:assert'
import { contasDe, despesaNo, grupoDe, lerFatura, periodos, porTempo, sinais, type Dados, type DespesaEscrita } from '../src/lib/crm/financas'
import { juntarLivros } from '../src/lib/horas/regras'

// Grupos, pela categoria do Cloudware e pelo nome
for (const [titulo, categoria, grupo] of [
  ['Mission Planet X VR', 'Experiência', 'experiencias'], ['Weekend Warriors', 'Festas Aniversário', 'festas'], ['Menu Festa de Aniversário (com bolo)', 'Catering interno', 'festas'],
  ['School Trip', 'Team Building', 'escolas'], ['Virtual Reality Experience', 'Team Building', 'teambuilding'], ['Menu Coffe Break', 'Catering externo', 'catering'],
  ['Gift Card', 'Experiência', 'vales'], ['Café', 'Café', 'bar'], ['Tosta Mista', 'Comida', 'bar'], ['Taxa ocupação', 'Outras Receitas', 'outros'], ['Televisor', undefined, 'outros'],
  ['After School Legends / Weekdays', undefined, 'festas'], ['Weekend Warriors', undefined, 'festas'], ['2H Bar Aberto', 'Catering interno', 'bar'], ['Menu 4', undefined, 'catering'], ['Red Bull Lata 0,25L', undefined, 'bar'],
] as const) assert.equal(grupoDe(titulo, categoria), grupo, titulo)

// Fatura com desconto geral: os produtos somam o total do documento, ao cêntimo; a nota de crédito desconta
const doc = { id: 1, number: 'FT 01/1', date: '2026-12-10', local_time: '2026-12-10 19:25:02', date_due: '2026-12-20', status: 'N', amount_gross: '100.00', amount_net: '83.00', debt: { unpaid: '40.00' }, taxes: [{ rate: 23, base: '60.00', amount: '13.80' }, { rate: 13, base: '23.00', amount: '2.99' }],
  items: [1, 2, 3].map(id => ({ id, qty: 1, title: 'x', amounts: { gross_total: '40.00', net_total: '33.33' } })) }
const f = lerFatura(doc, () => 'Experiência')
assert.equal(f.quando, '2026-12-10 19:25:02')
assert.equal(f.itens.reduce((s, i) => s + i.bruto, 0), 10000)
assert.equal(f.itens.reduce((s, i) => s + i.liquido, 0), 8300)
assert.equal(f.porPagar, 4000)
const nc = lerFatura({ ...doc, number: 'NC 01/1' }, () => 'Experiência')
assert.deepEqual([nc.bruto, nc.taxas[0].iva, nc.itens.reduce((s, i) => s + i.bruto, 0), nc.porPagar], [-10000, -1380, -10000, 0])
assert(lerFatura({ ...doc, status: { id: 'A' } }, () => '').anulada)

// Períodos: sempre com os mesmos dias, e o que ainda não aconteceu não conta
assert.deepEqual(periodos('2026-12-01', '2026-12-31', '2026-12-10'), { atual: { de: '2026-12-01', ate: '2026-12-10' }, antes: { de: '2026-11-01', ate: '2026-11-10' }, homologo: { de: '2025-12-01', ate: '2025-12-10' } })
assert.deepEqual(periodos('2026-02-01', '2026-02-28', '2026-12-10').antes, { de: '2026-01-01', ate: '2026-01-31' })
assert.deepEqual(periodos('2026-01-01', '2026-12-31', '2026-12-30').antes, { de: '2025-01-01', ate: '2025-12-30' })
assert.deepEqual(periodos('2026-12-08', '2026-12-10', '2026-12-30').antes, { de: '2026-12-05', ate: '2026-12-07' })

// Despesas: a mensal conta por dias, só enquanto se paga; o IVA sai do valor
const renda: DespesaEscrita = { _id: '1', nome: 'Renda', categoria: 'renda', valorCentimos: 123000, taxaIva: 23, mensal: true, dia: '2026-11-16' }
assert.deepEqual(despesaNo(renda, { de: '2026-12-01', ate: '2026-12-31' }), { bruto: 123000, liquido: 100000, iva: 23000 })
assert.equal(despesaNo(renda, { de: '2026-11-01', ate: '2026-12-31' }).bruto, 184500)
assert.equal(despesaNo({ ...renda, fim: '2026-11-30' }, { de: '2026-12-01', ate: '2026-12-31' }).bruto, 0)
assert.equal(despesaNo({ ...renda, mensal: false }, { de: '2026-11-16', ate: '2026-11-16' }).bruto, 123000)

// As contas de um mês e o que se destaca
const venda = (dia: string, grupo: 'festas' | 'bar', liquido: number) => ({ dia, grupo, liquido, bruto: Math.round(liquido * 1.23) })
const d: Dados = {
  vendas: [venda('2026-11-05', 'festas', 200000), venda('2026-12-05', 'festas', 100000), venda('2026-11-05', 'bar', 10000), venda('2026-12-06', 'bar', 60000)],
  iva: [{ dia: '2026-12-05', taxa: 23, base: 160000, iva: 36800 }], horas: [{ dia: '2026-12-05', minutos: 600 }],
  custos: [{ dia: '2026-12-05', custo: 'horas', valor: 7000 }, { dia: '2026-12-05', custo: 'anuncios', valor: 3000 }], despesas: [renda],
  reservas: [{ dia: '2026-12-05', tipo: 'kids_party', pessoas: 12, valor: 27000 }, { dia: '2026-12-06', tipo: 'kids_party', pessoas: 12, valor: 0 }], porReceber: [{ numero: 'FT 1', dia: '2026-11-01', vence: '2026-11-30', valor: 5000 }],
}
const p = periodos('2026-12-01', '2026-12-31', '2026-12-31')
const [atual, antes, homologo] = [p.atual, p.antes, p.homologo].map(x => contasDe(d, x))
assert.deepEqual([atual.liquido, atual.gasto, atual.sobra, atual.cobrado, atual.descontar], [160000, 110000, 50000, 36800, 23000])
assert.deepEqual([atual.reservas[0].n, atual.reservas[0].media], [2, 27000])
const s = sinais(atual, antes, homologo, d, '2026-12-31')
assert(s.some(x => x.tom === 'mau' && x.que === 'grupo' && x.grupo === 'festas') && s.some(x => x.tom === 'bom' && x.que === 'grupo' && x.grupo === 'bar'))
assert(s.some(x => x.que === 'receber' && x.valor === 5000) && s.some(x => x.que === 'faltam' && !x.categorias.includes('renda')))
const novo = { ...d, vendas: [...d.vendas, { ...venda('2026-12-09', 'bar', 950000), grupo: 'catering' as const }] }
assert(sinais(contasDe(novo, p.atual), contasDe(novo, p.antes), homologo, novo, '2026-12-31').some(x => x.tom === 'bom' && x.que === 'grupo' && x.grupo === 'catering')) // antes não havia nada
assert(sinais(contasDe(novo, p.atual), contasDe(novo, p.antes), homologo, novo, '2026-12-31').some(x => x.que === 'depende' && x.grupo === 'catering' && x.agora === 160000 && x.antes === 210000))
assert(!s.some(x => x.que === 'depende'))
assert(!s.some(x => x.que === 'homologo' || x.que === 'prejuizo')) // sem ano passado não se compara

// Com os meses de 2025 sem dados completos não se compara; antes deles, só o total
assert.deepEqual(['2025-06', '2025-08', '2025-11'].map(m => contasDe(d, { de: `${m}-01`, ate: `${m}-28` }).comparavel), [{ total: true, tipos: false }, { total: false, tipos: false }, { total: true, tipos: true }])
const vendidoEm = (mes: string) => ({ ...d, vendas: [venda(`${mes}-05`, 'festas', 900000), venda('2026-08-05', 'festas', 100000)] })
const deAgosto = (x: Dados) => { const q = periodos('2026-08-01', '2026-08-31', '2026-12-31'); return sinais(contasDe(x, q.atual), contasDe(x, q.antes), contasDe(x, q.homologo), x, '2026-12-31') }
assert(!deAgosto(vendidoEm('2025-08')).some(x => x.que === 'homologo') && deAgosto(vendidoEm('2026-07')).some(x => x.que === 'vendas'))

// Dia, semana e mês dão o mesmo total, com os dias vazios a zero
for (const [passo, n] of [['dia', 31], ['semana', 5], ['mes', 1]] as const) {
  const l = porTempo(d.vendas, p.atual, passo)
  assert.equal(l.length, n); assert.equal(l.reduce((x, y) => x + y.liquido, 0), 160000)
}

// Horas: o que se escreveu no site substitui o mesmo dia no Excel, e quem não está ligado ao relógio não se perde
const dia = (userName: string, date: string, minutes: number) => ({ userName, date, minutes, periods: [], createdAt: new Date() })
const h = juntarLivros([{ employeeId: 7, name: 'Ana Sousa' }], [{ month: '2026-12', employeeId: 7, totalMinutes: 180, days: [{ date: '2026-12-01', minutes: 60 }, { date: '2026-12-02', minutes: 120 }] }], [], [dia('Ana Maria Sousa', '2026-12-02', 300), dia('Rui', '2026-12-03', 90)])
assert.equal(h.livros['2026-12']['7'].total, 360)
assert.equal(h.semLigacao.Rui[0].minutes, 90)
console.log('ok')
