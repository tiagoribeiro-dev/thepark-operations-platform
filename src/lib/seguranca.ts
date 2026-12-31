// Regras da página Segurança. Usado pelo browser, pelo servidor e pelo middleware: não importar aqui nada só de servidor.

/** A conta que trata do Office, a única que vê a página Segurança. O id já é público (ver api/entrar); não abre nada sem o PIN. */
export const DONO = '690796cc791cf9c14c4e68eb'

export type TipoSeguranca =
  | 'falhou' // PIN ou password errados
  | 'bloqueado' // tentativas a mais
  | 'sonda' // à procura de falhas (/.env, /wp-login.php...)
  | 'entrou_novo' // entrou num aparelho onde nunca tinha entrado
  | 'entrou'
  | 'conta' // mexeram nas contas da equipa
  | 'erro'
  | 'gasto' // aviso de gastos da Vercel

export type LinhaSeguranca = {
  _id: string
  tipo: TipoSeguranca
  nome?: string
  ip?: string
  sitio?: string
  aparelho?: string
  detalhe?: string // o aparelho com as versões e o modelo
  lingua?: string
  asn?: number // a rede da operadora de internet
  loja?: boolean // veio da internet da loja (vazio = não se sabe)
  texto?: string
  vezes: number
  primeiro: string
  ultimo: string
}

/** Endereços que o Office não tem e que só pede quem anda à procura de falhas. */
export const eSonda = (pathname: string) =>
  /^\/(\.(?!well-known\/)|wp-|wordpress|phpmyadmin|cgi-bin)|\.(php\d?|env|git|sql|bak|aspx?|jsp|cgi|ini|ya?ml)(\/|$)/i.test(pathname)

/** "iPhone", "Windows · Chrome"...: chega para reconhecer o aparelho e não guarda o resto. */
export function nomeAparelho(ua: string | undefined): string {
  if (!ua) return 'Desconhecido'
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  const browser = /Edg\w*\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''
  return [sistema, browser].filter(Boolean).join(' · ') || 'Programa automático'
}

/** "Windows 11 · Chrome 143", "Android 16 · Pixel 8 · Chrome 143"... O Chrome só diz a versão do sistema e o modelo porque o
 *  next.config.mjs lhos pede (Accept-CH). O iPhone nunca diz o modelo, e a versão dele é a do Safari. */
export function versaoAparelho(ua = '', versao = '', modelo = ''): string {
  const n = parseInt(versao.replace(/"/g, ''), 10) || 0
  const sistema = nomeAparelho(ua).split(' · ')[0]
  const comVersao = sistema === 'Windows' ? (n >= 13 ? 'Windows 11' : n ? 'Windows 10' : sistema) : sistema === 'Android' || sistema === 'Mac' ? `${sistema} ${n || ''}`.trim() : sistema
  const b = [/(Edg)\w*\/(\d+)/, /(OPR)\/(\d+)/, /(SamsungBrowser)\/(\d+)/, /(Firefox|FxiOS)\/(\d+)/, /(Chrome|CriOS)\/(\d+)/, /(Version)\/(\d+(?:\.\d+)?)/].map(r => ua.match(r)).find(Boolean)
  const nomes: Record<string, string> = { Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' }
  return [comVersao, modelo.replace(/"/g, '').trim(), b && `${nomes[b[1]] ?? b[1]} ${b[2]}`].filter(Boolean).join(' · ').slice(0, 120)
}

// Os números das redes das operadoras portuguesas (registo público do RIPE)
const OPERADORAS: Record<number, string> = {
  3243: 'MEO', 8657: 'MEO', 15525: 'MEO (empresas)', 42863: 'MEO (telemóvel)', 1897: 'NOS', 2860: 'NOS', 12542: 'NOS', 24698: 'NOS',
  15457: 'NOS Madeira', 42580: 'NOS Açores', 12353: 'Vodafone', 13156: 'NOWO', 5626: 'ONI', 9186: 'ONI', 12926: 'AR Telecom',
}
export const operadora = (asn?: number) => (asn ? OPERADORAS[asn] ?? `Não é uma operadora portuguesa conhecida (rede ${asn}). Pode ser uma empresa, outro país ou uma VPN.` : '')

/** O texto de um erro sem dados de clientes nem chaves. Os iguais ficam juntos. null = não interessa. */
export function textoDoErro(partes: unknown[]): string | null {
  const texto = partes
    .map(p => (p instanceof Error ? p.message : typeof p === 'string' ? p : typeof (p as any)?.message === 'string' ? (p as any).message : ''))
    .join(' ')
    .replace(/\/\/[^\s/@]+@/g, '//')
    .replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, '(email)')
    .replace(/[\w-]{20,}/g, m => (/\d/.test(m) ? '(código)' : m))
    .replace(/\+?\d[\d ]{7,}\d/g, '(número)')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  // Sessões que acabaram: é normal, acontece a toda a gente
  return !texto || texto.includes('JWT_SESSION_ERROR') ? null : texto
}

/** A frase de cima, a partir do que se passou nas últimas 24 horas. */
export function comoEsta(n: Partial<Record<TipoSeguranca, number>>): { alerta: boolean; texto: string } {
  if (n.bloqueado) return { alerta: true, texto: 'Alguém falhou o PIN vezes a mais e ficou bloqueado. Vê em baixo quem foi e de onde.' }
  if ((n.falhou ?? 0) >= 15) return { alerta: true, texto: 'Houve mais PINs errados do que o normal. Vê em baixo de onde vieram.' }
  if (n.erro) return { alerta: true, texto: 'Ninguém entrou à força, mas o Office deu erros. Vê em baixo quais foram.' }
  return { alerta: false, texto: 'Tudo calmo nas últimas 24 horas.' }
}
