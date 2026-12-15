// Verificação das campanhas (sem base de dados e sem enviar nada): npx tsx scripts/verificar-campanhas.ts
import assert from 'node:assert'
process.env.NEXTAUTH_SECRET ||= 'teste'
import { clienteDoToken, contas, emailDaCampanha, tokenSair } from '../src/lib/crm/campanhas'

const id = '64b7f0c2a1b2c3d4e5f60718'
const tok = tokenSair(id)
assert.strictEqual(clienteDoToken(tok), id)
assert.strictEqual(clienteDoToken(tok.slice(0, -1) + (tok.endsWith('A') ? 'B' : 'A')), null) // assinatura mexida
assert.strictEqual(clienteDoToken(`64b7f0c2a1b2c3d4e5f60719.${tok.split('.')[1]}`), null) // outro cliente
assert.strictEqual(clienteDoToken('lixo'), null)

const m = emailDaCampanha({ assunto: 'Olá {{nome}}', texto: 'Olá {{nome}} {{apelido}},\nvolta!', grupo: { idioma: 'pt' } }, { cliente: id, email: 'a@b.pt', nome: 'Ana', apelido: 'Silva' }, 'https://office.thepark.pt')
assert.strictEqual(m.assunto, 'Olá Ana')
assert.ok(m.texto.startsWith('Olá Ana Silva,\nvolta!'))
assert.ok(m.texto.includes(`https://office.thepark.pt/deixar-de-receber/${tok}`))
assert.ok(m.html.includes(`/deixar-de-receber/${tok}`) && m.html.includes('Deixar de receber'))
assert.strictEqual(m.cabecalhos['List-Unsubscribe'], `<https://office.thepark.pt/api/deixar-de-receber?t=${tok}>`)
assert.ok(!/jog/i.test(m.texto + m.html))
assert.ok(emailDaCampanha({ assunto: 'x', texto: 'x', grupo: { idioma: 'en' } }, { cliente: id, email: 'a@b.pt', nome: 'Ann' }, '').html.includes('Unsubscribe'))

assert.deepStrictEqual(contas([{ enviadoEm: new Date() }, { enviadoEm: new Date(), erro: 'x' }, {}]), { total: 3, enviados: 1, erros: 1, falta: 1 })
console.log('campanhas: tudo certo')
