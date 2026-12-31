// Verificação das impressoras: npx tsx scripts/verificar-impressoras.ts (não liga à internet nem imprime)
import assert from 'node:assert'
import { centrarTalao, espera, ipDaRede, talaoTeste, talaoTexto } from '../src/lib/crm/impressao'
assert(['10.10.0.234', '192.168.1.50', '172.16.0.9', '172.31.0.9'].every(ipDaRede))
assert(!['8.8.8.8', '172.32.0.1', '10.10.0', '10.10.0.999', '127.0.0.1', '10.evil.com', '', undefined, 5].some(ipDaRede))
const t = Buffer.from(talaoTeste('Receção', '10.10.0.234'), 'base64')
assert(t.subarray(0, 2).equals(Buffer.from([0x1b, 0x40])) && t.subarray(-2).equals(Buffer.from([0x1b, 0x6d])) && t.includes('Rececao\n10.10.0.234'))
// Talão ao centro: margem só no que está à esquerda, sem ler as imagens por dentro (aqui a imagem tem um "alinhar" falso)
const b64 = (s: string) => Buffer.from(s, 'latin1').toString('base64')
const talao = (letras: number) => `\x1b@\x1ba1\x1dv0\x00\x03\x00\x01\x00\x1ba0\x1ba0${'-'.repeat(letras)}\n\x1ba1Fim`
assert.strictEqual(centrarTalao(b64(talao(40))), b64(`\x1b@\x1ba1\x1dL\x00\x00\x1dv0\x00\x03\x00\x01\x00\x1ba0\x1ba0\x1dL\x30\x00${'-'.repeat(40)}\n\x1ba1\x1dL\x00\x00Fim`))
// Com 48 letras por linha (ou sem traços para medir) sai tal e qual: com margem, as linhas partiam
for (const n of [48, 0]) assert.strictEqual(centrarTalao(b64(talao(n))), b64(talao(n)))
assert.strictEqual(talaoTexto('PONTO', ['a', 'b']), b64('\x1b@\x1ba1\x1b!0PONTO\n\x1b!\0The Park Porto\n\n\x1ba0a\nb\n\x1bJ\xfe\x1bm'))
// Depressa só enquanto se vende: a 3 segundos o dia todo eram 830 mil pedidos por mês (a Vercel inclui 1 milhão)
const ha = (min: number) => new Date(Date.now() - min * 60_000)
assert.deepStrictEqual([espera(ha(0), 15), espera(ha(4), 15), espera(ha(6), 15), espera(undefined, 15)], [3, 3, 10, 10])
// De madrugada quase não pergunta, a não ser que alguém esteja a vender
assert.deepStrictEqual([0, 1, 7, 8, 23].map(h => espera(undefined, h)), [10, 60, 60, 10, 10])
assert.strictEqual(espera(ha(1), 3), 3)
assert([3, 10, 60].includes(espera())) // a hora de Lisboa lê-se bem
console.log('ok')
