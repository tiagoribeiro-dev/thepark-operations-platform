// Verificação das impressoras: npx tsx scripts/verificar-impressoras.ts (não liga à internet nem imprime)
import assert from 'node:assert'
import { centrarTalao, ipDaRede, talaoTeste } from '../src/lib/crm/impressao'
assert(['10.10.0.234', '192.168.1.50', '172.16.0.9', '172.31.0.9'].every(ipDaRede))
assert(!['8.8.8.8', '172.32.0.1', '10.10.0', '10.10.0.999', '127.0.0.1', '10.evil.com', '', undefined, 5].some(ipDaRede))
const t = Buffer.from(talaoTeste('Receção', '10.10.0.234'), 'base64')
assert(t.subarray(0, 2).equals(Buffer.from([0x1b, 0x40])) && t.subarray(-2).equals(Buffer.from([0x1b, 0x6d])) && t.includes('Rececao\n10.10.0.234'))
// Talão ao centro: margem só no que está à esquerda, sem ler as imagens por dentro (aqui a imagem tem um "alinhar" falso)
const b64 = (s: string) => Buffer.from(s, 'latin1').toString('base64')
const cru = '\x1b@\x1ba1\x1dv0\x00\x03\x00\x01\x00\x1ba0\x1ba0Total\n\x1ba1Fim'
assert.strictEqual(centrarTalao(b64(cru)), b64('\x1b@\x1ba1\x1dL\x00\x00\x1dv0\x00\x03\x00\x01\x00\x1ba0\x1ba0\x1dL\x30\x00Total\n\x1ba1\x1dL\x00\x00Fim'))
console.log('ok')
