// Verificação da fatura: npx tsx scripts/verificar-faturacao.ts (não liga à internet)
import assert from 'node:assert'
import { eFatura, emailDocumento, numeroDoc } from '../src/lib/crm/documentos'
import { ofertaPeloNome, produtoDaOferta } from '../src/lib/crm/catalogoSite'
import { aFaturar, emVoucher, faturas, nifValido, pagamentosDaFatura, pagaNoSite, porFaturar, prepararFatura, refFatura, sinalPorTaxa } from '../src/lib/crm/faturacao'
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
// Fatura do sinal. Team Building de 1000 € com IVA de 23% e 13%: sinal de 50% faturado no dia, o resto numa segunda fatura
const produtosSinal = [
  { id: 7, title: 'Team Building', tax_id: 'NOR', status: 'on' }, { id: 8, title: 'Menu', tax_id: 'INT', status: 'on' },
  { id: 91, title: 'Sinal 23%', tax_id: 'NOR', status: 'on' }, { id: 92, title: 'Sinal 13%', tax_id: 'INT', status: 'on' },
]
const evento: any = {
  numero: 'BKN-9', estado: 'booked', descontoCentimos: 0,
  linhas: [{ _id: 'x', nome: 'Team Building', quantidade: 30, precoCentimos: 2333, taxaIva: 23 }, { _id: 'y', nome: 'Menu', quantidade: 30, precoCentimos: 1001, taxaIva: 13 }],
  pagamentos: [{ _id: 's', metodo: 'transfer', valorCentimos: 50000 }],
}
const total = 30 * 2333 + 30 * 1001
const doSinal: any = { ...base, modo: 'normal', produtos: produtosSinal, ligacoes: { x: 7, y: 8 }, metodos: [...base.metodos, { id: 3, title: 'Transferência', type: 'TB', status: 'on' }] }
const preparar = (b: any, m: 'normal' | 'tests' = 'normal'): any => prepararFatura({ ...doSinal, booking: { ...porFaturar(b, m), numero: refFatura(b, m) } })
const linhasDoc = (c: any) => c.items.map((i: any) => ({ iva: produtosSinal.find(p => p.id === i.id)!.tax_id, valor: Math.round(i.qty * i.gross_price * 100) - Math.round(Number(i.discount_amount ?? 0) * 100) }))
const doIva = (docs: any[], iva: string) => docs.flatMap(linhasDoc).filter(x => x.iva === iva).reduce((s, x) => s + x.valor, 0)
const pagoNoDoc = (c: any) => Math.round(c.payments.reduce((s: number, p: any) => s + Number(p.amount), 0) * 100)
// Desligado (como está hoje): sem estar tudo pago não sai fatura nenhuma
delete process.env.FATURAR_SINAL
assert.match(preparar(evento).erro, /faltam pagar 500\.20/)
assert.deepStrictEqual(aFaturar(porFaturar(evento, 'normal')), { falta: total, emFalta: total - 50000, agora: 0 })
process.env.FATURAR_SINAL = '1'
const fSinal = preparar(evento).corpo
assert(fSinal.items.length === 2 && fSinal.items[0].id === 91 && fSinal.items[1].id === 92 && fSinal.stock_operation === 'none' && /BKN-9: 30x Team Building/.test(fSinal.items[0].text))
assert(pagoNoDoc(fSinal) === 50000 && doIva([fSinal], 'NOR') + doIva([fSinal], 'INT') === 50000)
assert.match((prepararFatura({ ...doSinal, produtos: produtosSinal.slice(0, 2), booking: evento }) as any).erro, /produto "Sinal" com IVA de 23%/)
assert.match(preparar({ ...evento, pagamentos: [] }).erro, /faltam/)
// O resto: as duas faturas juntas dão a reserva, também em cada taxa de IVA
const comSinal = (b: any) => ({ ...b, fatura: { estado: 'emitida', modo: 'normal', id: 1, numero: 'FR 1/1', totalCentimos: 50000, sinal: sinalPorTaxa(b), linhas: [], pagamentos: ['s'] } })
const pagar = (b: any, valorCentimos: number) => ({ ...b, pagamentos: [...b.pagamentos, { _id: 'r', metodo: 'card', valorCentimos }] })
const aSeguir = { fatura: { estado: 'a_emitir', modo: 'normal' } }
const depoisDoSinal = comSinal(evento)
assert(porFaturar(depoisDoSinal, 'normal').linhas.length === 2 && aFaturar(porFaturar(depoisDoSinal, 'normal')).agora === 0)
const pago: any = pagar(depoisDoSinal, total - 50000)
const fResto = preparar({ ...pago, ...aSeguir, faturasAntigas: [depoisDoSinal.fatura] }).corpo
assert(fResto.external_reference === 'BKN-9-2' && fResto.stock_operation === 'out' && !fResto.discount_amount && /Sinal já faturado e descontado aqui: FR 1\/1 \(500\.00 €\)/.test(fResto.notes))
assert(pagoNoDoc(fResto) === total - 50000 && doIva([fSinal, fResto], 'NOR') === 30 * 2333 && doIva([fSinal, fResto], 'INT') === 30 * 1001)
// Com desconto geral e cartão presente também bate certo com o que se recebeu
const comTudo = comSinal({ ...evento, descontoCentimos: 1234 })
const pagoTudo = { ...comTudo, pagamentos: [...comTudo.pagamentos, { _id: 'v', metodo: 'voucher', valorCentimos: 3000 }, { _id: 'r', metodo: 'card', valorCentimos: total - 1234 - 3000 - 50000 }] }
const fTudo = preparar(pagoTudo).corpo
assert(pagoNoDoc(fTudo) === total - 1234 - 3000 - 50000 && doIva([fTudo], 'NOR') + doIva([fTudo], 'INT') === pagoNoDoc(fTudo))
// Passa de 30 para 25 antes do dia: só com o sinal faturado não é preciso nota de crédito, o resto é que baixa
const com = (b: any, quantidade: number) => ({ ...b, linhas: b.linhas.map((l: any) => ({ ...l, quantidade })) })
const f25 = preparar(pagar(com(depoisDoSinal, 25), 25 * 3334 - 50000)).corpo
assert(pagoNoDoc(f25) === 25 * 3334 - 50000 && doIva([fSinal, f25], 'NOR') === 25 * 2333)
// O sinal já vale mais do que a reserva, ou mudou o IVA: tem de haver nota de crédito
assert.match(preparar(com(depoisDoSinal, 10)).erro, /passa 166\.60 € .* nota de crédito/)
assert.match(preparar(pagar({ ...depoisDoSinal, linhas: [depoisDoSinal.linhas[0]] }, 30 * 2333 - 50000)).erro, /outro IVA/)
// Depois da última fatura o sinal já foi descontado: as pessoas a mais não o descontam outra vez
const fechada = { ...pago, linhas: [...pago.linhas, { _id: 'z', nome: 'Team Building', quantidade: 2, precoCentimos: 2333, taxaIva: 23 }], faturasAntigas: [depoisDoSinal.fatura], fatura: { estado: 'emitida', modo: 'normal', id: 2, numero: 'FR 1/2', totalCentimos: total - 50000, linhas: ['x', 'y'], pagamentos: ['r'] } }
assert.deepStrictEqual(aFaturar(porFaturar(fechada, 'normal')), { falta: 4666, emFalta: 4666, agora: 0 })
// Uma fatura que ficou a meio só tem os pagamentos que já lá estavam
assert.deepStrictEqual([pagamentosDaFatura(pago.pagamentos, 50000).length, pagamentosDaFatura(pago.pagamentos, total).length, pagamentosDaFatura(pagoTudo.pagamentos, pagoNoDoc(fTudo) + 50000).length], [1, 2, 3])
// Desligar outra vez não perde o sinal já faturado
delete process.env.FATURAR_SINAL
assert(pagoNoDoc(preparar(pago).corpo) === total - 50000)
console.log('ok')
