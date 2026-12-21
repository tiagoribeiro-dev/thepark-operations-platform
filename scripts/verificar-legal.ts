// npx tsx scripts/verificar-legal.ts — termos e privacidade do site mostrados dentro do check-in (só texto, sem links para fora)
import assert from 'node:assert/strict'
import { blocosLegais } from '../src/lib/legal'

const html = `<style>.tp-legal-page h1{color:#20203f}</style><article class="tp-legal-page">
<h1>Termos e Condições</h1><p class="tp-legal-date">Versão de 1&nbsp;dez</p>
<h2>1. Identificação &amp; contactos</h2>
<p>Contactos: <a href="mailto:porto@thepark.pt">porto@thepark.pt</a> e <strong>+351 922 219 649</strong>.<br>Das 10h &#224;s 20h &#8211; todos os dias.</p>
<ul><li>Livro de <a href="https://www.livroreclamacoes.pt">Reclamações</a></li><li>  </li></ul>
<script>alert(1)</script></article>`

assert.deepEqual(blocosLegais(html), [
  { tipo: 'h', texto: 'Termos e Condições' },
  { tipo: 'p', texto: 'Versão de 1 dez' },
  { tipo: 'h', texto: '1. Identificação & contactos' },
  { tipo: 'p', texto: 'Contactos: porto@thepark.pt e +351 922 219 649.\nDas 10h às 20h – todos os dias.' },
  { tipo: 'li', texto: 'Livro de Reclamações' },
])
assert.deepEqual(blocosLegais(''), [])
console.log('ok')
