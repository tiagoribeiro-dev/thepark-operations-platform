// Verificação do inquérito de satisfação: npx tsx scripts/verificar-inquerito.ts
import assert from 'node:assert'
import { quandoEnviar, emailInquerito, textoCodigo, validadeAgradecimento, GOOGLE_AVALIAR } from '../src/lib/crm/inquerito'
const q = (data: string, hora: string, pessoas = 4, horas = 1) => quandoEnviar({ data, hora, pessoas, horas }).toISOString().slice(0, 16)
assert.strictEqual(q('2026-12-15', '15:00'), '2026-12-15T17:00') // acaba às 16:00, vai 1 hora depois (inverno: Lisboa = UTC)
assert.strictEqual(q('2027-07-10', '10:00', 10, 2), '2027-07-10T12:00') // festa de 2 horas, verão: 13:00 em Lisboa
assert.strictEqual(q('2026-12-15', '19:00', 30), '2026-12-15T21:30') // 30 pessoas: 2 rondas de 45 min
assert.strictEqual(q('2026-12-15', '20:30'), '2026-12-16T10:00') // depois das 22h vai às 10h do dia seguinte
assert.strictEqual(q('2026-12-31', '21:00'), '2027-01-01T10:00')
assert.strictEqual(q('2027-07-10', '07:00'), '2027-07-10T09:00') // antes das 10h espera pelas 10h
const pt = emailInquerito('Ana Maria Silva', 'pt', n => `https://x/inquerito/t?nota=${n}`)
assert(pt.texto.startsWith('Olá Ana,') && pt.texto.includes('5 - https://x/inquerito/t?nota=5') && !/jog/i.test(pt.texto))
assert(emailInquerito('', 'fr', () => '').assunto.startsWith('How was'))
// Código de agradecimento (igual para todos): só aparece quando vem; com ele vai o link para deixar de receber
const C = { codigo: 'OBRIGADO10', emPercentagem: true, valor: 10 }
assert.strictEqual(textoCodigo('pt', C, '2027-02-19'), 'Para te agradecer a visita, oferecemos-te 10% de desconto na próxima vez que vieres: usa o código OBRIGADO10 até 19/02/2027.')
assert.strictEqual(textoCodigo('en', { ...C, emPercentagem: false, valor: 550 }, '2027-02-19'), 'To thank you for your visit, here is €5.50 off your next visit: use the code OBRIGADO10 by 19/02/2027.')
assert.strictEqual(textoCodigo('pt', { ...C, emPercentagem: false, valor: 550 }, '2027-02-19').includes('5,50 €'), true)
assert(!pt.texto.includes('OBRIGADO10') && !pt.html.includes('deixar-de-receber'))
const comCodigo = emailInquerito('Ana', 'pt', n => `https://x/inquerito/t?nota=${n}`, { codigo: textoCodigo('pt', C, '2027-02-19'), sair: 'https://x/deixar-de-receber/abc' })
assert(comCodigo.texto.includes('OBRIGADO10') && comCodigo.html.includes('OBRIGADO10') && comCodigo.html.includes('https://x/deixar-de-receber/abc') && comCodigo.texto.includes('nota=5'))
// Quem fez o check-in (não fez a reserva): sem notas, com o link das avaliações do Google
const part = emailInquerito('Rui Sousa', 'en', null, { codigo: textoCodigo('en', C, '2027-02-19'), sair: 'https://x/deixar-de-receber/abc' })
assert(part.texto.startsWith('Hi Rui,') && part.texto.includes(GOOGLE_AVALIAR) && part.html.includes(GOOGLE_AVALIAR) && !part.texto.includes('nota=') && part.texto.includes('OBRIGADO10'))
assert(!/jog/i.test(comCodigo.texto + part.texto + emailInquerito('Rui', 'pt', null).texto))
// Até quando vale o código no email: visita + dias, ou o fim do próprio código se for antes; nada se já não servir
const V = { codigo: 'OBRIGADO10', valor: 10 }
assert.strictEqual(validadeAgradecimento(V, 60, '2026-12-21', '2026-12-21', 0), '2027-02-19')
assert.strictEqual(validadeAgradecimento({ ...V, ate: '2027-01-31' }, 60, '2026-12-21', '2026-12-21', 0), '2027-01-31')
assert.strictEqual(validadeAgradecimento({ ...V, ativo: false }, 60, '2026-12-21', '2026-12-21', 0), null)
assert.strictEqual(validadeAgradecimento({ ...V, ate: '2026-12-20' }, 60, '2026-12-21', '2026-12-21', 0), null)
assert.strictEqual(validadeAgradecimento({ ...V, limite: 100 }, 60, '2026-12-21', '2026-12-21', 100), null)
assert.strictEqual(validadeAgradecimento(null, 60, '2026-12-21', '2026-12-21', 0), null)
console.log('ok')
