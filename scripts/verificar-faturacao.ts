// Verificação da fatura: npx tsx scripts/verificar-faturacao.ts (não liga à internet)
import assert from 'node:assert'
import { eFatura, emailDocumento, numeroDoc } from '../src/lib/crm/documentos'
import { ofertaPeloNome, produtoDaOferta } from '../src/lib/crm/catalogoSite'
import { emVoucher, faturas, nifValido, pagaNoSite, porFaturar, prepararFatura, refFatura } from '../src/lib/crm/faturacao'
import { precoDaLinha } from '../src/lib/crm/precos'
import { emConta, podeCreditar, porAcertar, prepararNota, prepararRecibo, queSomam } from '../src/lib/crm/contaCorrente'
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

// Conta-corrente: o exemplo do chefe. Team Building de 1.000 € para 30, sinal de 500 €, passa a 25 pessoas.
const tb: any = {
  numero: 'BKN-9', estado: 'booked', tipo: 'teambuilding', data: '2099-01-10', hora: '15:00', pessoas: 30, descontoCentimos: 0,
  linhas: [{ _id: 'x', nome: 'Team Building', quantidade: 30, precoCentimos: 3334, descontoCentimos: 20, taxaIva: 23 }],
  pagamentos: [{ _id: 's', metodo: 'transfer', valorCentimos: 50000 }],
}
const contas = (b: any) => { const { fatura, credito, recibo, porReceber, erro } = porAcertar(b, 'normal'); return { fatura, credito, recibo, porReceber, erro } }
delete process.env.CONTA_CORRENTE
assert(!emConta(tb, 'normal')) // desligado: tudo como antes
process.env.CONTA_CORRENTE = '1'
assert(emConta(tb, 'normal') && !emConta({ ...tb, tipo: 'sale' }, 'normal') && !emConta({ ...tb, estado: 'cancelled' }, 'normal'))
assert(!emConta({ ...tb, documentos: ['FT 1/1'] }, 'normal')) // já faturada à mão no Cloudware
assert(!emConta({ ...tb, pagamentos: [{ _id: 's', metodo: 'card', valorCentimos: 100000 }] }, 'normal')) // toda paga: fatura-recibo, como até aqui
assert.deepStrictEqual(contas(tb), { fatura: 100000, credito: 0, recibo: 50000, porReceber: 0, erro: '' })
const daConta: any = { ...base, metodos: [...base.metodos, { id: 4, title: 'Transferência Bancária', type: 'TB', status: 'on' }], ligacoes: { x: 7 }, modo: 'normal', conta: porAcertar(tb, 'normal').valor, booking: { ...tb, pagamentos: [] } }
assert.match((prepararFatura(daConta) as any).erro, /NIF/)
const ft: any = prepararFatura({ ...daConta, nif: '123456789', nome: 'Empresa' })
assert(ft.corpo.type === 'FT' && ft.corpo.date_due === '2099-01-10' && !ft.corpo.payments && !ft.corpo.discount_amount)
assert.deepStrictEqual(ft.corpo.items, [{ id: 7, qty: 30, gross_price: '33.34', discount_amount: '0.20' }])
const pedido = { numero: 'BKN-9-2', caixa: 1, modo: 'normal' as const, formato: 'escpos' }
const recibo: any = prepararRecibo(pedido, porAcertar(tb, 'normal').semRecibo, [{ numero: 'FT 1/9', centimos: 100000 }], daConta.metodos)
assert(recibo.corpo.type === 'RG' && recibo.corpo.payments[0].amount === '500.00' && recibo.corpo.invoices[0].document_number === 'FT 1/9' && !recibo.corpo.items)
assert.match((prepararRecibo(pedido, tb.pagamentos, [{ numero: 'FT 1/9', centimos: 49999 }], daConta.metodos) as any).erro, /mais do que falta/) // o Cloudware cortava sem avisar
const docFT = { estado: 'emitida', modo: 'normal', id: 1, numero: 'FT 1/9', totalCentimos: 100000, linhas: ['x'], itens: [{ linha: 'x', fila: 1, posId: 7, quantidade: 30, precoCentimos: 3334, centimos: 100000 }] }
const docRG = { estado: 'emitida', modo: 'normal', id: 2, numero: 'RG 1/4', totalCentimos: 50000, pagamentos: ['s'] }
const comSinal = { ...tb, faturasAntigas: [docFT], fatura: docRG }
assert.deepStrictEqual(contas(comSinal), { fatura: 0, credito: 0, recibo: 0, porReceber: 50000, erro: '' })
const para25 = { ...comSinal, pessoas: 25, linhas: [{ ...tb.linhas[0], quantidade: 25, descontoCentimos: 17 }] }
assert.deepStrictEqual(contas(para25), { fatura: 0, credito: 16667, recibo: 0, porReceber: 50000, erro: '' })
const nc: any = prepararNota(pedido, porAcertar(para25, 'normal').creditos, 25)
assert.deepStrictEqual(nc.corpo.items, [{ id: 7, qty: 5, reference_document: { document_number: 'FT 1/9', document_row: 1 } }])
assert(nc.corpo.type === 'NC' && /ficam 25 participantes/.test(nc.corpo.notes))
const docNC = { estado: 'emitida', modo: 'normal', id: 3, numero: 'NC 1/2', totalCentimos: 16667, itens: nc.itens }
const comNota = { ...para25, faturasAntigas: [docFT, docRG], fatura: docNC }
assert.deepStrictEqual(contas(comNota), { fatura: 0, credito: 0, recibo: 0, porReceber: 33333, erro: '' })
const pagaTudo = { ...comNota, pagamentos: [...tb.pagamentos, { _id: 'r', metodo: 'card', valorCentimos: 33333 }] }
assert.deepStrictEqual(contas(pagaTudo), { fatura: 0, credito: 0, recibo: 33333, porReceber: 33333, erro: '' })
// NIF: as empresas sempre; os particulares só a partir de 1000 € (o limite conta com a reserva inteira)
const conta999: any = { x: 99999 }
assert.match((prepararFatura({ ...daConta, conta: conta999, booking: { ...daConta.booking, tipoCliente: 'B2B' } }) as any).erro, /empresa precisa do NIF/)
assert.match((prepararFatura({ ...daConta, booking: { ...daConta.booking, tipoCliente: 'B2C' } }) as any).erro, /1000 €/)
const semNif: any = prepararFatura({ ...daConta, conta: conta999, booking: { ...daConta.booking, tipoCliente: 'B2C' } })
assert(semNif.corpo?.type === 'FT' && !semNif.corpo.client, semNif.erro)
// Cancelada com a fatura do total: a nota de crédito é só do que ninguém pagou
assert(emConta({ ...comSinal, estado: 'cancelled' }, 'normal'))
assert.deepStrictEqual(contas({ ...comSinal, estado: 'cancelled' }), { fatura: 0, credito: 50000, recibo: 0, porReceber: 50000, erro: '' })
// Paga e depois com menos pessoas a tempo: o que está a mais vai para voucher, não há nota de crédito
const pagaE25 = { ...para25, pagamentos: [...tb.pagamentos, { _id: 'r', metodo: 'card', valorCentimos: 50000, fatura: 'RG 1/5' }, { _id: 'v', metodo: 'voucher', voucher: 'VC-AAAA-BBBB', emissao: true, valorCentimos: -16667 }] }
assert.equal(contas(pagaE25).credito, 0)
assert.deepStrictEqual(contas({ ...pagaTudo, pagamentos: pagaTudo.pagamentos.map((p: any) => (p._id === 'r' ? { ...p, fatura: 'RG 1/5' } : p)) }), { fatura: 0, credito: 0, recibo: 0, porReceber: 0, erro: '' }) // recibo feito no Cloudware
delete process.env.CONTA_CORRENTE
assert(emConta(comNota, 'normal') && podeCreditar(comNota, 'x', 'normal') && !podeCreditar(comNota, 'y', 'normal')) // uma conta aberta acaba-se mesmo que se desligue
// Desconto geral e voucher descontam na primeira fatura, repartidos ao cêntimo; quem se junta depois vai noutra
const misto: any = { ...tb, descontoCentimos: 1000, linhas: [{ _id: 'e', nome: 'VR', quantidade: 20, precoCentimos: 2025, taxaIva: 23 }, { _id: 'm', nome: 'Menu', quantidade: 20, precoCentimos: 1001, taxaIva: 13 }], pagamentos: [{ _id: 'v', metodo: 'voucher', valorCentimos: 2000 }, { _id: 'c', metodo: 'card', valorCentimos: 20000 }] }
const um = porAcertar(misto, 'normal')
assert(um.fatura === 40500 + 20020 - 3000 && um.valor.e + um.valor.m === um.fatura && um.recibo === 20000)
const docMisto = { ...docFT, totalCentimos: um.fatura, linhas: ['e', 'm'], itens: um.novas.map((l: any, i: number) => ({ linha: l._id, fila: i + 1, posId: 7, quantidade: l.quantidade, precoCentimos: l.precoCentimos, centimos: um.valor[l._id] })) }
const maisDois = porAcertar({ ...misto, fatura: docMisto, linhas: [...misto.linhas, { _id: 'n', nome: 'VR', quantidade: 2, precoCentimos: 2025, taxaIva: 23 }] }, 'normal')
assert(maisDois.fatura === 4050 && maisDois.credito === 0 && !maisDois.erro)
for (const n of [19, 15, 12, 7, 1]) { // sem menus de quem saiu: a nota dá sempre a diferença certa do total
  const x = porAcertar({ ...misto, fatura: docMisto, linhas: [misto.linhas[0], { ...misto.linhas[1], quantidade: n }] }, 'normal')
  assert(x.credito === (20 - n) * 1001 && !x.erro, `menus ${n}: ${x.credito}`)
}
const semMenu = porAcertar({ ...misto, fatura: docMisto, linhas: [misto.linhas[0]] }, 'normal')
assert(semMenu.credito === 20020 && prepararNota(pedido, semMenu.creditos, 20).itens.find(i => i.linha === 'm')!.quantidade === 20)
// O total que o Cloudware faz da nota tem de ser o nosso, ao cêntimo (30 passam a n, com desconto geral e dois IVA)
for (const desconto of [0, 1000, 1777, 6240]) {
  const festa: any = { ...tb, descontoCentimos: desconto, pagamentos: [], linhas: [{ _id: 'f', nome: 'Festa', quantidade: 30, precoCentimos: 1440, taxaIva: 23 }, { _id: 'm', nome: 'Menu', quantidade: 30, precoCentimos: 650, taxaIva: 13 }] }
  const v = porAcertar(festa, 'normal')
  const daFesta = { ...docFT, totalCentimos: v.fatura, itens: v.novas.map((l: any, i: number) => ({ linha: l._id, fila: i + 1, posId: 7, quantidade: 30, precoCentimos: l.precoCentimos, centimos: v.valor[l._id] })) }
  for (let n = 29; n > 0; n--) {
    const x = porAcertar({ ...festa, fatura: daFesta, linhas: festa.linhas.map((l: any) => ({ ...l, quantidade: n })) }, 'normal')
    const { itens } = prepararNota(pedido, x.creditos, n)
    const la = Math.round(itens.reduce((s, i) => s + Math.round(i.quantidade * i.precoCentimos) * (v.valor[String(i.linha)] / (30 * i.precoCentimos)), 0))
    assert(la === x.credito && x.credito === Math.min((30 - n) * 2090, v.fatura), `desconto ${desconto}, ${n} pessoas: ${la} em vez de ${x.credito}`)
  }
}
assert.match(porAcertar({ ...misto, fatura: docMisto, linhas: [{ ...misto.linhas[0], quantidade: 19, precoCentimos: 2250 }, misto.linhas[1]] }, 'normal').erro, /mais caro/)
assert.deepStrictEqual([queSomam(misto.pagamentos, 22000).length, queSomam(misto.pagamentos, 20000).length], [2, 0])
console.log('ok')
