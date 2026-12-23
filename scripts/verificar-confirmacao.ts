// npx tsx scripts/verificar-confirmacao.ts
import assert from 'assert'
import { emailConfirmacao } from '../src/lib/crm/emailConfirmacao'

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
console.log(emailConfirmacao({ ...paga, pagamentos: [{ valorCentimos: 3500 }] }).texto, '\nok')
