// Verificação do inquérito de satisfação: npx tsx scripts/verificar-inquerito.ts
import assert from 'node:assert'
import { quandoEnviar, emailInquerito } from '../src/lib/crm/inquerito'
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
console.log('ok')
