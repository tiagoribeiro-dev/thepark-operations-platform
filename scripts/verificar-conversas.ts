// Verificação das conversas de email: npx tsx scripts/verificar-conversas.ts
import assert from 'node:assert'
import { assuntoBase, emConversas, semCitacao } from '../src/lib/crm/conversas'

assert.strictEqual(assuntoBase('RE: Re: Fwd: Orçamento [ENQ-000001]'), 'Orçamento [ENQ-000001]')
assert.strictEqual(assuntoBase('Reserva de sábado'), 'Reserva de sábado')

const e = (id: string, dia: number, assunto: string, inReplyTo = '') => ({ id, messageId: `<${id}>`, inReplyTo, assunto, data: `2030-01-0${dia}T10:00:00Z` })
const ver = (l: ReturnType<typeof e>[]) => emConversas(l).map(c => c.map(x => x.id).join(''))
assert.deepStrictEqual(ver([e('c', 3, 'Re: Orçamento'), e('a', 1, 'Orçamento'), e('b', 2, 'Re: Orçamento', '<a>')]), ['cba']) // a mais recente primeiro
assert.deepStrictEqual(ver([e('a', 1, 'Orçamento'), e('b', 2, 'Outro assunto', '<a>'), e('c', 3, 'Fatura')]), ['ba', 'c']) // a resposta manda mais do que o assunto
assert.deepStrictEqual(ver([e('a', 1, 'Olá [ENQ-000001]'), e('b', 2, 'Olá [ENQ-000002]')]), ['a', 'b']) // leads diferentes
assert.deepStrictEqual(ver([e('a', 1, 'Olá'), e('b', 2, 'RES: olá', '<não temos>')]), ['ba'])
assert.deepStrictEqual(ver([]), [])

const nosso = '\n\nOlá Ana, temos vaga.'
for (const citado of [
  'Em seg., 7 de dez. de 2030 às 15:00, The Park <porto@thepark.pt> escreveu:\n> Olá Ana',
  'Em seg., 7 de dez. de 2030 às 15:00, The Park VR Porto <\r\nporto@thepark.pt> escreveu:\r\n> Olá Ana',
  'The Park <porto@thepark.pt> escreveu no dia 07/12/2030 às 15:00:\n> Olá Ana',
  'On Mon, Dec 7, 2030 at 3:00 PM The Park <porto@thepark.pt> wrote:\n> Olá Ana',
  '________________________________\nDe: The Park <porto@thepark.pt>\nEnviado: segunda-feira, 7 de dezembro de 2030 15:00\nPara: Ana\nAssunto: Orçamento' + nosso,
  'From: The Park <porto@thepark.pt>\nSent: Monday, December 7, 2030 3:00 PM\nTo: Ana' + nosso,
  'De: The Park <porto@thepark.pt>\nPara: Ana <ana@x.pt>\nData: 07/12/2030' + nosso,
  '-----Mensagem original-----\nDe: The Park' + nosso,
]) assert.strictEqual(semCitacao(`Sim, pode ser.\nObrigada\n\n${citado}`), 'Sim, pode ser.\nObrigada', citado)
// O que não é citação fica
for (const t of ['Em 2030 fomos 12 pessoas.\nDe: 15h às 17h', 'A Ana escreveu:\nsim', '> tudo citado']) assert.strictEqual(semCitacao(t), t)
assert.strictEqual(semCitacao('Em 7/12/2030 às 15:00, The Park <p@x.pt> escreveu:\n> Olá\n\nresposta por baixo').includes('resposta por baixo'), true)
console.log('ok')
