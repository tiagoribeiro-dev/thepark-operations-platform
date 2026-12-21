// npx tsx scripts/verificar-try-out.ts
import assert from 'assert'
import { emailTryOut } from '../src/lib/crm/emailTryOut'

const b = { _id: '1', numero: 'BKN-1', data: '2026-12-28', hora: '15:00', pessoas: 6, nomeCliente: 'TESTE Silva', linhas: [] }
const pt = emailTryOut(b)
assert.equal(pt.assunto, 'Reserva confirmada no The Park: 28/12/2026, 15:00')
for (const s of ['Olá TESTE,', 'Dia: 28/12/2026', 'Hora: 15:00', 'Pessoas: 6', 'BKN-1']) assert(pt.texto.includes(s), s)
assert(emailTryOut(b, 'en').texto.startsWith('Hi TESTE,'))
console.log('ok')
