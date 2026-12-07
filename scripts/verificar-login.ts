// Verificação do login por PIN: npx tsx scripts/verificar-login.ts (não liga à base de dados)
import assert from 'node:assert'
process.env.NEXTAUTH_SECRET = 'teste'
import { cifrarPin, decifrarPin, juntarAoAparelho, quemEntrouAqui } from '../src/lib/pin'
import { pinValido } from '../src/lib/pinValido'
import { bookingsSoGestores } from '../src/lib/permissoes'

// PIN: 4 números e sem os óbvios
for (const p of ['2580', '1357', '0099', '9012']) assert(pinValido(p), p)
for (const p of ['1234', '4321', '0000', '9999', '6789', '123', '12345', '12a4', '', undefined, 2580]) assert(!pinValido(p), String(p))

// Cifra: só se lê com o id da mesma pessoa, e nunca fica à vista
const c = cifrarPin('2580', 'ana')
assert(!c.includes('2580') && c !== cifrarPin('2580', 'ana'))
assert.equal(decifrarPin(c, 'ana'), '2580')
assert.equal(decifrarPin(c, 'rui'), null)
for (const x of [undefined, null, '', 'lixo', 1]) assert.equal(decifrarPin(x, 'ana'), null)
process.env.NEXTAUTH_SECRET = 'outro'
assert.equal(decifrarPin(c, 'ana'), null)

// Aparelho: só conta se a assinatura for nossa
const cookie = juntarAoAparelho(juntarAoAparelho(undefined, 'ana'), 'rui')
assert.deepEqual(quemEntrouAqui(cookie), ['rui', 'ana'])
assert.deepEqual(quemEntrouAqui(juntarAoAparelho(cookie, 'ana')), ['ana', 'rui'])
for (const x of [undefined, '', 'ana', cookie.replace('ana', 'eva'), cookie.slice(0, -1)]) assert.deepEqual(quemEntrouAqui(x), [])

assert(bookingsSoGestores('/bookings/products') && !bookingsSoGestores('/bookings') && !bookingsSoGestores('/bookings/productsx'))
console.log('ok')
