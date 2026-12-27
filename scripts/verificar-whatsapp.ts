// Verifica o que o bot de WhatsApp pode mudar nas leads: npx tsx scripts/verificar-whatsapp.ts (não escreve nada)
import assert from 'node:assert/strict'
import { comResumo, limparTelefone, mesmoTelefone, mudancasDoBot } from '../src/lib/crm/whatsapp'

assert.deepEqual(['351912345678', '+351 912 345 678', '00351912345678', 912345678, '91234', '', undefined, {}].map(limparTelefone),
  ['351912345678', '351912345678', '351912345678', '912345678', '', '', '', ''])
// O mesmo cliente, escrito à mão de várias maneiras
for (const t of ['912345678', '+351 912 345 678', '912-345-678', '00351912345678 ']) assert.match(t, mesmoTelefone('351912345678'), t)
for (const t of ['912345679', '9123456780', '']) assert.doesNotMatch(t, mesmoTelefone('351912345678'), t)

assert.equal(comResumo('', 'Quer festa'), 'Conversa no WhatsApp:\nQuer festa')
assert.equal(comResumo(comResumo('Ligou ontem', 'Quer festa'), 'Quer festa para 14'), 'Ligou ontem\n\nConversa no WhatsApp:\nQuer festa para 14') // troca o resumo, não o que a equipa escreveu
assert.equal(comResumo('Ligou ontem', ''), 'Ligou ontem')

const criada = new Date('2026-12-27T10:00:00Z')
const doBot = { referenciaExterna: 'whatsapp-351912345678-1', createdAt: criada, ultimoMovimento: new Date(+criada + 20), nome: 'Ana', pessoas: 10, empresa: '' }
assert.deepEqual(mudancasDoBot(doBot, { pessoas: 14, empresa: 'X' }), { pessoas: 14, empresa: 'X' }) // o cliente mudou de ideias
assert.deepEqual(mudancasDoBot({ ...doBot, ultimoMovimento: new Date(+criada + 60000) }, { pessoas: 14, empresa: 'X' }), { empresa: 'X' }) // a equipa já lhe mexeu
assert.deepEqual(mudancasDoBot({ ...doBot, referenciaExterna: 'meta-1' }, { nome: 'Outra', empresa: 'X' }), { empresa: 'X' }) // não é dele
assert.deepEqual(mudancasDoBot(doBot, { fase: 'lost', responsavel: 'x', notas: 'y' }), {}) // nunca mexe no resto
console.log('Bot de WhatsApp: tudo certo')
process.exit()
