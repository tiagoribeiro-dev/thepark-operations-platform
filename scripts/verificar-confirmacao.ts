// npx tsx scripts/verificar-confirmacao.ts
import assert from 'assert'
import { emailConfirmacao } from '../src/lib/crm/emailConfirmacao'
import { emailLembrete, queLembrete } from '../src/lib/crm/lembretes'

const linha = (nome: string, quantidade: number, precoCentimos: number) => ({ nome, quantidade, precoCentimos, taxaIva: 23, descontoCentimos: 0 })
const b = { numero: 'BKN-1', data: '2026-12-28', hora: '15:00', pessoas: 6, nomeCliente: 'TESTE Silva', linhas: [linha('Free try-out', 6, 0)], pagamentos: [] as any[] }
const gratis = emailConfirmacao(b)
assert.equal(gratis.assunto, 'Reserva confirmada no The Park: 28/12/2026, 15:00')
for (const s of ['Olá TESTE,', 'Dia: 28/12/2026', 'Hora: 15:00', 'Pessoas: 6', 'BKN-1', '- 6x Free try-out']) assert(gratis.texto.includes(s), s)
assert(!/€|pag/.test(gratis.texto), 'o Free Try Out não fala em dinheiro')

const paga = { ...b, linhas: [linha('Roboclash', 6, 2250)] }
const porPagar = emailConfirmacao(paga).texto
assert(porPagar.includes('Total: 135,00 €\nFalta pagar: 135,00 €') && !porPagar.includes('Já pago'))
assert(emailConfirmacao({ ...paga, pagamentos: [{ valorCentimos: 3500 }] }).texto.includes('Total: 135,00 €\nJá pago: 35,00 €\nFalta pagar: 100,00 €'))
assert(emailConfirmacao({ ...paga, pagamentos: [{ valorCentimos: 13500 }] }).texto.includes('Total: 135,00 €\nEstá tudo pago.'))
assert(emailConfirmacao(paga, 'en').texto.startsWith('Hi TESTE,'))
assert(emailConfirmacao(paga, 'pt', 'Ana Silva').texto.endsWith('Até breve,\nEquipa The Park\nAna Silva'))

// Regras novas (só com o interruptor ligado): um grupo por pagar recebe o pedido dos primeiros 50%; marcada, até quando paga o resto
const grupo = { ...paga, tipo: 'teambuilding', estado: 'provisional', data: '2099-01-20', createdAt: '2099-01-01T10:00:00Z' }
const pedido = emailConfirmacao(grupo, 'pt', '', true)
assert(pedido.assunto.startsWith('Pedido de reserva') && !/confirmada:/.test(pedido.texto))
for (const s of ['Para confirmar a reserva: 67,50 €, até 06/01/2099', 'até 18/01/2099, 15:00', 'direitos legais']) assert(pedido.texto.includes(s), s)
const marcada = emailConfirmacao({ ...grupo, estado: 'booked', pagamentos: [{ valorCentimos: 6750 }] }, 'pt', '', true).texto
assert(marcada.includes('está confirmada') && marcada.includes('voucher com 6 meses') && !marcada.includes('Para confirmar'))
assert(!/voucher|48 horas/.test(porPagar), 'sem as regras novas não se fala nelas')

// Lembretes: 5 dias antes as pessoas, 3 dias antes o que falta pagar; nunca a menos de 48 horas, nem a quem não é grupo
const g = { ...grupo, estado: 'booked', emailCliente: 'teste@example.com' }, as = (s: string) => +new Date(s)
assert.equal(queLembrete(g, as('2099-01-14T12:00:00Z')), null)
assert.equal(queLembrete(g, as('2099-01-16T12:00:00Z')), 'pessoas')
const avisado = { ...g, lembretes: { pessoas: '2099-01-16T12:00:00Z' } }
assert.equal(queLembrete(avisado, as('2099-01-17T10:00:00Z')), null, 'nunca dois em menos de um dia')
assert.equal(queLembrete(avisado, as('2099-01-17T18:00:00Z')), 'pagamento')
assert.equal(queLembrete({ ...avisado, pagamentos: [{ valorCentimos: 13500 }] }, as('2099-01-17T18:00:00Z')), null)
assert.equal(queLembrete(g, as('2099-01-18T16:00:00Z')), null, 'a menos de 48 horas já não serve')
assert.equal(queLembrete({ ...g, tipo: 'experience', tipoCliente: 'B2C' }, as('2099-01-16T12:00:00Z')), null)
for (const l of ['pt', 'en']) assert(emailLembrete(g, 'pagamento', l).texto.includes('135,00 €') && emailLembrete(g, 'pessoas', l).texto.includes('18/01/2099, 15:00'), l)
console.log(emailConfirmacao({ ...paga, pagamentos: [{ valorCentimos: 3500 }] }).texto, '\nok')
