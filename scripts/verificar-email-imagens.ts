// Verificação das imagens dentro dos emails (não envia nada): npx tsx scripts/verificar-email-imagens.ts
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { simpleParser } from 'mailparser'
import nodemailer from 'nodemailer'
import { imagensDentro } from '../src/lib/crm/email'

const link = (n: string) => `https://office.thepark.pt/email/${n}`
// Em vez da internet, lê as imagens da pasta public; "nao-existe.png" falha
globalThis.fetch = (async (url: string) => {
  try { return new Response(readFileSync(`public/email/${url.split('/').pop()}`)) } catch { return new Response('', { status: 404 }) }
}) as typeof fetch
console.error = () => {}

async function main() {
  const original = `<img src="${link('logo-redondo.png')}"><img src="${link('team-building.jpg')}"><img src="${link('logo-redondo.png')}"><img src="${link('nao-existe.png')}"><img src="https://outro.pt/a.png">`
  const { html, imagens } = await imagensDentro(original)
  assert.deepEqual(imagens.map(i => i.filename).sort(), ['logo-redondo.png', 'team-building.jpg']) // a repetida vai uma vez
  assert.equal(html.split('cid:logo-redondo.png@thepark.pt').length - 1, 2)
  assert(html.includes(link('nao-existe.png')) && html.includes('https://outro.pt/a.png')) // estas ficam com o link

  const { message } = await nodemailer.createTransport({ streamTransport: true, buffer: true })
    .sendMail({ from: 'a@x.pt', to: 'b@x.pt', subject: 'x', text: 'x', html, attachments: [{ filename: 'proposta.pdf', content: Buffer.from('pdf') }, ...imagens] })
  const lido = await simpleParser(message as Buffer, { skipImageLinks: true })
  for (const i of imagens) {
    const a = lido.attachments.find(x => x.cid === i.cid)
    assert(a?.related && a.contentDisposition === 'inline' && a.content.equals(i.content), i.filename)
  }
  assert.equal(lido.attachments.find(x => x.filename === 'proposta.pdf')?.contentDisposition, 'attachment') // o anexo continua a ser anexo

  assert.deepEqual(await imagensDentro('<p>sem imagens</p>'), { html: '<p>sem imagens</p>', imagens: [] })
  console.log('ok')
}
main()
