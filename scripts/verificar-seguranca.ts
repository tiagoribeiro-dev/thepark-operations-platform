// Verificação da página Segurança: npx tsx scripts/verificar-seguranca.ts (não liga à base de dados)
import assert from 'node:assert'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { comoEsta, eSonda, nomeAparelho, operadora, textoDoErro, versaoAparelho } from '../src/lib/seguranca'

// Quem procura falhas é apanhado; as páginas do Office nunca
for (const p of ['/.env', '/.git/config', '/wp-login.php', '/api/.env', '/wp-admin/setup-config.php', '/phpmyadmin/', '/backup.sql', '/config.yml', '/index.php/x']) assert(eSonda(p), p)
const paginas = readdirSync('src/app', { recursive: true }).map(f => String(f).replace(/\\/g, '/')).filter(f => /(page\.tsx|route\.ts)$/.test(f)).map(f => '/' + f.replace(/\/?(page\.tsx|route\.ts)$/, ''))
const ficheiros = readdirSync('public', { recursive: true }).map(f => String(f).replace(/\\/g, '/')).filter(f => statSync(`public/${f}`).isFile()).map(f => '/' + f)
assert(paginas.length > 100 && ficheiros.length > 3)
for (const p of [...paginas, ...ficheiros, '/', '/.well-known/security.txt', '/pre-reserva/a.phpx-1']) assert(!eSonda(p), p)

// Erros: sem dados de clientes nem chaves, e os iguais ficam juntos
const e = textoDoErro(['Erro ao enviar:', new Error('550 ana.silva+1@exemplo.pt recusado, tel. +351 912 345 678, chave EAAB12345678901234567890')])
assert.equal(e, 'Erro ao enviar: 550 (email) recusado, tel. (número), chave (código)')
assert.equal(textoDoErro(['Erro na 6b216c7c602abcf35c54ea5a']), textoDoErro(['Erro na 690a1242125872f133a61bbe']))
assert.equal(textoDoErro(['mongodb+srv://ana:segredo@servidor/x']), 'mongodb+srv://servidor/x')
assert.equal(textoDoErro(['[next-auth][error][JWT_SESSION_ERROR]', { message: 'exp' }]), null)
assert.equal(textoDoErro([]), null)
assert.equal(textoDoErro(['x'.repeat(900)])!.length, 300)

assert.equal(nomeAparelho('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0'), 'Windows · Edge')
assert.equal(nomeAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/18.0 Mobile Safari/604'), 'iPhone · Safari')
assert.equal(nomeAparelho('curl/8.1'), 'Programa automático')
assert.equal(nomeAparelho(undefined), 'Desconhecido')

// O mesmo com as versões e o modelo
const chrome = (s: string, resto = '') => `Mozilla/5.0 (${s}) AppleWebKit/537.36 (KHTML, like Gecko) ${resto}Chrome/143.0.0.0 Safari/537.36`
assert.equal(versaoAparelho(chrome('Windows NT 10.0; Win64; x64'), '"15.0.0"', '""'), 'Windows 11 · Chrome 143')
assert.equal(versaoAparelho(chrome('Windows NT 10.0; Win64; x64'), '"10.0.0"') + ' Edge', 'Windows 10 · Chrome 143 Edge')
assert.equal(versaoAparelho(chrome('Windows NT 10.0; Win64; x64') + ' Edg/143.0'), 'Windows · Edge 143')
assert.equal(versaoAparelho(chrome('Linux; Android 10; K'), '"16.0.0"', '"Pixel 8"'), 'Android 16 · Pixel 8 · Chrome 143')
assert.equal(versaoAparelho(chrome('Linux; Android 10; K', 'SamsungBrowser/28.0 ')), 'Android · Samsung Internet 28') // o "10" é sempre o mesmo, não é a versão
assert.equal(versaoAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/26.1 Mobile Safari/604'), 'iPhone · Safari 26.1')
assert.equal(versaoAparelho(undefined), 'Desconhecido')
assert.deepEqual([operadora(3243), operadora(undefined)], ['MEO', ''])
assert(operadora(9009).includes('9009'))

assert(!comoEsta({}).alerta && !comoEsta({ falhou: 3, sonda: 40, entrou: 90 }).alerta)
for (const n of [{ bloqueado: 1 }, { falhou: 15 }, { erro: 1 }]) assert(comoEsta(n).alerta)

// A página e a API são só da conta que trata do Office
assert(/exigirDono\(\)\s*\n\s*if \(erro\) return erro/.test(readFileSync('src/app/api/seguranca/route.ts', 'utf8')))
assert(/\/seguranca.*token\?\.id !== DONO/.test(readFileSync('src/middleware.ts', 'utf8')))
assert(existsSync('src/instrumentation.ts') && /instrumentationHook: true/.test(readFileSync('next.config.mjs', 'utf8')))
console.log('ok')
