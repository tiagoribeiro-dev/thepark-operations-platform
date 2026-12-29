// Regras de pagamento, cancelamento e vouchers (29/12/2026). Correr: npx tsx scripts/verificar-vouchers.ts
import assert from 'node:assert'
import { arrumarVoucher, aTempo, cabeNaReserva, contaDaReserva, deGrupo, emitidoEmVouchers, emVoucher, estadoVoucher, inicio, porDevolver, prazosPagamento, precisaNif, regrasNovas, valorVR, vouchersUsados } from '../src/lib/crm/regras'

const linha = (precoCentimos: number, quantidade: number, produto = 'vr', taxaIva = 23) => ({ _id: Math.random(), produto, precoCentimos, quantidade, taxaIva, descontoCentimos: 0 })
const categoria = (p: unknown) => ({ vr: 'teambuilding', menu: 'food' } as Record<string, string>)[String(p)]
const pago = (valorCentimos: number, mais = {}) => ({ _id: Math.random(), valorCentimos, metodo: 'card', ...mais })
const base = { tipo: 'teambuilding', tipoCliente: 'B2B', estado: 'booked', data: '2027-03-20', hora: '15:00', createdAt: '2027-02-01T10:00:00Z', descontoCentimos: 0, linhas: [linha(100, 1000)], pagamentos: [] as any[] }
const op = { vouchers: true, vouchersDesde: '2027-01-15T00:00:00Z' }

// Só valem ligadas, e para as reservas criadas depois
assert(regrasNovas(base, op) && !regrasNovas(base, { ...op, vouchers: false }) && !regrasNovas({ ...base, createdAt: '2027-01-10T00:00:00Z' }, op) && !regrasNovas({ ...base, tipo: 'sale' }, op))

// 48 horas certas, também na mudança da hora (28 de março de 2027)
assert(aTempo('2027-03-20', '15:00', +new Date('2027-03-18T15:00:00Z')) && !aTempo('2027-03-20', '15:00', +new Date('2027-03-18T15:00:01Z')))
assert.equal(inicio('2027-03-29', '15:00').toISOString(), '2027-03-29T14:00:00.000Z')

// NIF: empresas sempre; particulares só a partir de 1000 €
assert(precisaNif({ tipoCliente: 'B2B' }, 100) && !precisaNif({ tipoCliente: 'B2C' }, 99_999) && precisaNif({ tipoCliente: 'B2C' }, 100_000))
assert(deGrupo(base) && deGrupo({ tipo: 'experience', tipoCliente: 'B2B' }) && !deGrupo({ tipo: 'experience', tipoCliente: 'B2C' }) && deGrupo({ tipo: 'kids_party', tipoCliente: 'B2C' }))

// Exemplo do chefe: 1000 € pagos, 30 -> 25 pessoas = 166,67 € a favor
const menos = { ...base, linhas: [linha(83_333, 1)], pagamentos: [pago(100_000)] }
assert.equal(porDevolver(menos, true, 83_333), 16_667)
assert.equal(porDevolver(menos, false, 83_333), 0) // regras antigas: nada muda

// Cancelada: só com direito, até ao valor das experiências
const comMenu = { ...base, linhas: [linha(2250, 20), linha(650, 20, 'menu', 13)], pagamentos: [pago(58_000)] }
const vr = valorVR(comMenu, categoria)
assert.equal(vr, 45_000)
const cancelada = (c: any, x: any = comMenu) => ({ ...x, estado: 'cancelled', cancelamento: c })
assert.equal(porDevolver(cancelada({ direito: false }), true, vr), 0)
assert.equal(porDevolver(cancelada({ direito: true }), true, vr), 45_000)
assert.equal(porDevolver(cancelada({ direito: true, tudo: true }), true, vr), 58_000)
assert.equal(porDevolver(cancelada({ direito: true }, { ...comMenu, pagamentos: [pago(29_000)] }), true, vr), 29_000) // só pagou metade
// Depois de sair o voucher não volta a sair outro
assert.equal(porDevolver(cancelada({ direito: true, emitido: 45_000 }, { ...comMenu, pagamentos: [pago(58_000), pago(-45_000, { metodo: 'voucher', voucher: 'VC-AAAA-AAAA', emissao: true })] }), true, vr), 0)
// Desconto de 10%: as experiências também descem
assert.equal(valorVR({ ...comMenu, descontoCentimos: 5800 }, categoria), 40_500)
assert.equal(valorVR({ ...base, linhas: [{ ...linha(2250, 2), produto: undefined }] }, categoria), 4500)

// O voucher usado desconta na fatura; o dinheiro que saiu para um voucher não
const usada = { ...comMenu, pagamentos: [pago(20_000, { metodo: 'voucher', voucher: 'VC-BBBB-BBBB' }), pago(38_000)] }
assert.deepEqual(vouchersUsados(usada), { 'VC-BBBB-BBBB': 20_000 })
assert.equal(emVoucher(usada), 20_000)
const devolvida = { ...usada, pagamentos: [...usada.pagamentos, pago(-20_000, { metodo: 'voucher', voucher: 'VC-BBBB-BBBB', emissao: true }), pago(-25_000, { metodo: 'voucher', voucher: 'VC-CCCC-CCCC', emissao: true })] }
assert.deepEqual(vouchersUsados(devolvida), {})
assert(emVoucher(devolvida) === 20_000 && emitidoEmVouchers(devolvida) === 45_000)

// Quanto cabe: o que o voucher tem, o que falta pagar e só as experiências
const v = { valorCentimos: 50_000, usadoCentimos: 0 }
assert.equal(cabeNaReserva(v, { ...comMenu, pagamentos: [] }, vr), 45_000)
assert.equal(cabeNaReserva({ ...v, tudo: true }, { ...comMenu, pagamentos: [] }, vr), 50_000)
assert.equal(cabeNaReserva({ ...v, usadoCentimos: 40_000 }, { ...comMenu, pagamentos: [] }, vr), 10_000)
assert.equal(cabeNaReserva(v, usada, vr), 0)

// Estados e código
const x = { valorCentimos: 1000, usadoCentimos: 0, validade: '2027-06-30' }
assert.deepEqual([estadoVoucher(x, '2027-06-30'), estadoVoucher(x, '2027-07-01'), estadoVoucher({ ...x, usadoCentimos: 1 }, '2027-01-01'), estadoVoucher({ ...x, usadoCentimos: 1000 }, '2027-07-01'), estadoVoucher({ ...x, cancelado: {} }, '2027-01-01')], ['ativo', 'expirado', 'parcial', 'usado', 'cancelado'])
assert.equal(arrumarVoucher(' vc abcd efgh'), 'VC-ABCD-EFGH')
assert.equal(arrumarVoucher('PORTO15'), '')

// Prazos: 50% em 5 dias, nunca depois das 48 horas antes; particulares e reservas antigas até começar
const p = prazosPagamento(base, true)
assert.deepEqual([p.sinal!.toISOString(), p.resto.toISOString()], ['2027-02-06T10:00:00.000Z', '2027-03-18T15:00:00.000Z'])
assert.equal(prazosPagamento({ ...base, createdAt: '2027-03-16T10:00:00Z' }, true).sinal!.toISOString(), '2027-03-18T15:00:00.000Z')
assert.equal(prazosPagamento({ ...base, createdAt: '2027-03-19T10:00:00Z' }, true).sinal, undefined)
assert.equal(prazosPagamento(base, false).resto.toISOString(), '2027-03-20T15:00:00.000Z')

// A conta da reserva
const conta = (b: any, agora: string, mais = {}) => contaDaReserva(b, { novas: true, vr: 100_000, faturado: 0, creditado: 0, porCreditar: 0, agora: +new Date(agora), ...mais })
assert.equal(conta(base, '2027-02-03T10:00:00Z').estado, 'aguarda')
assert.equal(conta(base, '2027-02-07T10:00:00Z').estado, 'atraso')
const meio = conta({ ...base, pagamentos: [pago(50_000)] }, '2027-02-07T10:00:00Z')
assert.deepEqual([meio.estado, meio.percentagem, meio.emDivida, meio.sinal], ['parcial', 50, 50_000, undefined])
assert.equal(conta({ ...base, pagamentos: [pago(50_000)] }, '2027-03-19T10:00:00Z').estado, 'atraso')
assert.equal(conta({ ...base, pagamentos: [pago(100_000)] }, '2027-03-19T10:00:00Z').estado, 'paga')
assert.equal(conta(menos, '2027-02-07T10:00:00Z').estado, 'saldo')
assert.equal(conta(cancelada({ direito: true }, menos), '2027-02-07T10:00:00Z').estado, 'cancelada') // falta o voucher
assert.equal(conta(cancelada({ direito: false }, menos), '2027-02-07T10:00:00Z').estado, 'regularizada')
assert.equal(conta(cancelada({ direito: false }, menos), '2027-02-07T10:00:00Z', { porCreditar: 100 }).estado, 'cancelada') // falta a nota de crédito
assert.deepEqual([conta(cancelada({ direito: false }, base), '2027-02-07T10:00:00Z').estado, conta(cancelada({}, base), '2027-02-07T10:00:00Z').emDivida], ['cancelada', 0])

console.log('ok')
