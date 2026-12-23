// Verificação do email da pré-reserva: npx tsx scripts/verificar-pre-reserva.ts
import assert from 'node:assert'
import { estadoPreReserva, montarPreReserva } from '../src/lib/crm/preReserva'

const lead = { nome: 'Ana <b>', idioma: 'pt', dataPretendida: '2030-01-15', horaPretendida: '15:00', pessoas: 12, bloqueio: { hora: '15:00', minutos: 120, dias: 1, ate: '2030-01-10T18:00:00Z' } }
const url = 'https://x.pt/pre-reserva/abc'
const m = montarPreReserva({ assunto: '{{data}}, {{horario}}', corpo: 'Olá {{nome}}, {{dias}} até {{prazo}}\n\n{{ botao }}' }, lead, url)
assert.strictEqual(m.assunto, '15/01/2030, 15:00–17:00')
assert(m.texto.startsWith(`Olá Ana <b>, 1 dia até 10/01, 18:00\n\nVer e confirmar a pré-reserva: ${url}`))
assert(m.html.includes('Ana &lt;b&gt;') && m.html.includes(`<a href="${url}"`) && !m.html.includes('{{'))
// O cliente tem de ter sempre como aceitar, mesmo que tirem o botão do modelo
assert(montarPreReserva({ assunto: 'a', corpo: 'Olá' }, lead, url).html.includes(url))
// Prazo na hora de Lisboa (verão), noutras línguas em inglês, e sem duração só a hora de início
const v = montarPreReserva({ assunto: '{{horario}} {{dias}} {{prazo}}', corpo: 'x' }, { ...lead, idioma: 'fr', bloqueio: { hora: '10:00', dias: 3, ate: '2030-07-10T18:00:00Z' } }, url)
assert.strictEqual(v.assunto, '10:00 3 days 10/07, 19:00')
assert(v.texto.includes(`Review and confirm: ${url}`))
// Assinatura de quem bloqueou as horas
assert(montarPreReserva({ assunto: 'a', corpo: 'Até breve,\n{{remetente}}' }, { ...lead, remetente: 'Ana Silva' }, url).html.includes('Até breve,<br>Equipa The Park<br>Ana Silva'))

const futuro = new Date(Date.now() + 1000_000), passado = new Date(Date.now() - 1000)
const estado = (bloqueio: object | undefined, resto = {}) => estadoPreReserva({ fase: 'slots_blocked', bloqueio, ...resto })
assert.strictEqual(estado({ ate: futuro }), 'aberta')
assert.strictEqual(estado({ ate: passado }), 'acabou')
assert.strictEqual(estado({ ate: passado, aceiteEm: passado }), 'aceite') // aceitou a tempo
assert.strictEqual(estado({ ate: futuro }, { fase: 'lost' }), 'inativa')
assert.strictEqual(estado({ ate: futuro }, { booking: 'x' }), 'inativa')
assert.strictEqual(estado(undefined), 'inativa')
assert.strictEqual(estadoPreReserva(null), 'inativa')
console.log('ok')
