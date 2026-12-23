// Verificação da fatura: npx tsx scripts/verificar-faturacao.ts (não liga à internet)
import assert from 'node:assert'
import { eFatura, emailDocumento, numeroDoc } from '../src/lib/crm/documentos'
import { ofertaPeloNome, produtoDaOferta } from '../src/lib/crm/catalogoSite'
import { emVoucher, faturas, nifValido, pagaNoSite, porFaturar, prepararFatura, refFatura } from '../src/lib/crm/faturacao'
import { precoDaLinha } from '../src/lib/crm/precos'
assert(nifValido('123456789') && !nifValido('123456788') && !nifValido('999999990') && !nifValido(''))
const base: any = {
  booking: { numero: 'BKN-1', estado: 'booked', descontoCentimos: 500, linhas: [{ _id: 'a', nome: 'VR', quantidade: 2, precoCentimos: 2250, taxaIva: 23 }], pagamentos: [{ metodo: 'card', valorCentimos: 3000 }, { metodo: 'cash', valorCentimos: 1000 }] },
  ligacoes: { a: 7 }, caixa: 1, nif: '', nome: '', modo: 'tests', formato: 'escpos',
  produtos: [{ id: 7, title: 'VR', gross_price: '22.50', tax_id: 'NOR', status: 'on' }],
  metodos: [{ id: 1, title: 'Multibanco', type: 'CD', status: 'on' }, { id: 2, title: 'Dinheiro', type: 'NU', status: 'on' }],
}
const f: any = prepararFatura(base)
assert.deepStrictEqual(f.corpo.payments, [{ id: '1', amount: '30.00' }, { id: '2', amount: '10.00' }])
assert.deepStrictEqual(f.corpo.items, [{ id: 7, qty: 2, gross_price: '22.50' }])
assert(f.corpo.output === 'escpos')
assert(f.corpo.external_reference === 'TESTE-BKN-1' && /TESTE/.test(f.corpo.notes))
const real: any = prepararFatura({ ...base, modo: 'normal' })
assert(real.corpo.external_reference === 'BKN-1' && !real.corpo.notes && real.corpo.mode === 'normal')
assert.equal((prepararFatura({ ...base, modo: 'normal', booking: { ...base.booking, empresa: { po: 'PO-77' } } }) as any).corpo.notes, 'Referência externa: PO-77')
assert.equal((prepararFatura({ ...base, modo: 'normal', atendente: 'Ana Silva' }) as any).corpo.notes, 'Feito por: Ana Silva')
assert(f.corpo.mode === 'tests' && f.corpo.stock_operation === 'none' && f.corpo.discount_amount === '5.00' && !f.corpo.client)
const erro = (x: any) => (prepararFatura({ ...base, ...x }) as any).erro
assert.match(erro({ ligacoes: {} }), /Escolha/)
assert.match(erro({ nif: '123' }), /NIF/)
assert.match(erro({ produtos: [{ ...base.produtos[0], tax_id: 'INT' }] }), /IVA/)
assert.match(erro({ booking: { ...base.booking, pagamentos: [] } }), /faltam/)
assert.match(erro({ booking: { ...base.booking, pagamentos: [{ metodo: 'voucher', valorCentimos: 4000 }] } }), /voucher/)
assert.match(erro({ modo: 'normal', booking: { ...base.booking, pagamentos: [{ metodo: 'card', valorCentimos: 4000, fatura: 'FR 1/2' }] } }), /FR 1\/2/)
// Pago em parte com cartão presente: só se fatura o resto, e na caixa do site se esse resto foi pago lá
const comCartao = { ...base.booking, pagamentos: [{ metodo: 'voucher', valorCentimos: 1500 }, { metodo: 'card', valorCentimos: 2500 }] }
const parte: any = prepararFatura({ ...base, booking: comCartao })
assert(emVoucher(comCartao) === 1500 && parte.corpo.discount_amount === '20.00' && /cartão presente: 15.00/.test(parte.corpo.notes))
assert.deepStrictEqual(parte.corpo.payments, [{ id: '1', amount: '25.00' }])
// Segunda fatura: só as pessoas que se juntaram depois
const dupla: any = {
  numero: 'BKN-2', estado: 'booked', descontoCentimos: 500,
  linhas: [{ ...base.booking.linhas[0] }, { _id: 'b', nome: 'VR', quantidade: 1, precoCentimos: 2250, taxaIva: 23 }],
  pagamentos: [{ _id: 'p1', metodo: 'card', valorCentimos: 4000 }, { _id: 'p2', metodo: 'cash', valorCentimos: 1250 }, { _id: 'p3', metodo: 'card', valorCentimos: 1000 }],
  fatura: { estado: 'a_emitir', modo: 'normal' },
  faturasAntigas: [{ estado: 'emitida', modo: 'normal', id: 1, linhas: ['a'], pagamentos: ['p1'] }],
}
const resto = porFaturar(dupla, 'normal')
assert(refFatura(dupla, 'normal') === 'BKN-2-2' && refFatura({ numero: 'BKN-3' }, 'normal') === 'BKN-3')
const seg: any = prepararFatura({ ...base, booking: { ...resto, numero: 'BKN-2-2' }, ligacoes: { a: 7, b: 7 }, modo: 'normal' })
assert.deepStrictEqual(seg.corpo.items, [{ id: 7, qty: 1, gross_price: '22.50' }])
assert.deepStrictEqual(seg.corpo.payments, [{ id: '2', amount: '12.50' }, { id: '1', amount: '10.00' }])
assert(seg.corpo.external_reference === 'BKN-2-2' && !seg.corpo.discount_amount)
// Uma fatura de teste não conta como faturado quando se passar a emitir a sério
const soTeste = { ...dupla, fatura: undefined, faturasAntigas: [{ ...dupla.faturasAntigas[0], modo: 'tests' }] }
assert(faturas(soTeste, 'normal').length === 0 && porFaturar(soTeste, 'normal').linhas.length === 2 && porFaturar(soTeste, 'tests').linhas.length === 1)
// Reservas do site: método e caixa "Website/Booking"; as festas ligam ao produto do dia
const site: any = prepararFatura({ ...base, metodos: [...base.metodos, { id: 9, title: 'Website/Booking', type: 'OU', status: 'on' }], booking: { ...base.booking, pagamentos: [{ metodo: 'stripe', valorCentimos: 4000 }] } })
assert.deepStrictEqual(site.corpo.payments, [{ id: '9', amount: '40.00' }])
assert(pagaNoSite({ pagamentos: [{ metodo: 'stripe' }] }) && !pagaNoSite({ pagamentos: [{ metodo: 'stripe' }, { metodo: 'cash' }] }) && !pagaNoSite({ pagamentos: [] }))
assert(pagaNoSite({ pagamentos: [{ metodo: 'voucher' }, { metodo: 'stripe' }] }) && !pagaNoSite({ pagamentos: [{ metodo: 'voucher' }] }))
assert.deepStrictEqual(['2026-12-09', '2026-12-12', '2026-12-25'].map(d => produtoDaOferta('aniversarios', d)), ['aniversarios-semana', 'aniversarios-fim-de-semana', 'aniversarios-fim-de-semana'])
assert(produtoDaOferta('roboclash', '2026-12-12') === 'roboclash')
assert(produtoDaOferta(ofertaPeloNome('Team Building — 10 a 25 participantes'), '2026-12-12') === 'team-building')
// Documentos juntados à mão: uma fatura trava outra igual no Office; um orçamento ou uma pró-forma não
assert.match(erro({ modo: 'normal', booking: { ...base.booking, documentos: ['OT 1/1', 'FT 1/2'] } }), /FT 1\/2/)
assert.equal(erro({ modo: 'normal', booking: { ...base.booking, documentos: ['OT 1/1', 'PF 1/3', 'NC 1/4'] } }), undefined)
assert(numeroDoc(' ft01cp2026/345 ') === 'FT 01CP2026/345' && eFatura('fr 1/2') && !eFatura('PF 1/2'))
const doc = { numero: 'NC 01CP2026/79', teste: false, nome: 'Maria Silva', data: '2027-01-21', venda: false, idioma: 'pt' }
assert(emailDocumento(doc).assunto === 'Nota de crédito NC 01CP2026/79 | The Park VR Porto' && /^Olá Maria,[\s\S]+21\/01\/2027/.test(emailDocumento(doc).texto) && emailDocumento(doc).ficheiro === 'NC-01CP2026-79.pdf')
assert(/^TESTE - Credit note/.test(emailDocumento({ ...doc, teste: true, nome: '', idioma: 'en' }).assunto) && /^Hi,/.test(emailDocumento({ ...doc, nome: '', idioma: 'en' }).texto))
assert(emailDocumento({ ...doc, quemEnvia: 'Ana Silva' }).texto.endsWith('Com os melhores cumprimentos,\nEquipa The Park\nAna Silva'))
// Código de desconto do site: a fatura mostra o preço inicial, o desconto e, no fim, o código
assert.deepStrictEqual(precoDaLinha(2, 90, 4500), { precoCentimos: 2250, descontoCentimos: 4410 })
assert.deepStrictEqual([precoDaLinha(2, 4500, 4500), precoDaLinha(2, 4500, 0), precoDaLinha(3, 0, 6750)], [{ precoCentimos: 2250, descontoCentimos: 0 }, { precoCentimos: 2250, descontoCentimos: 0 }, { precoCentimos: 2250, descontoCentimos: 6750 }])
const comCodigo: any = prepararFatura({ ...base, booking: { ...base.booking, descontoCentimos: 0, codigoPromocional: 'NATAL10', linhas: [{ ...base.booking.linhas[0], descontoCentimos: 450 }], pagamentos: [{ metodo: 'card', valorCentimos: 4050 }] } })
assert(comCodigo.corpo.items[0].gross_price === '22.50' && comCodigo.corpo.items[0].discount_amount === '4.50' && comCodigo.corpo.notes.startsWith('Código de desconto: NATAL10'))
console.log('ok')
