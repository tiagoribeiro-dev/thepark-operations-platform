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
