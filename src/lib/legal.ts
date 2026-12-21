// Páginas legais do site (termos, privacidade) em blocos de texto, para as mostrar dentro do check-in.
// Só texto: os links e os estilos saem, para a pessoa não sair da página do QR code.
export type BlocoLegal = { tipo: 'h' | 'p' | 'li'; texto: string }

const NOMES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decodificar = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (t, e: string) =>
    e[0] !== '#' ? NOMES[e.toLowerCase()] ?? t : String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))))

export function blocosLegais(html: string): BlocoLegal[] {
  const limpo = html.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '')
  const blocos: BlocoLegal[] = []
  for (const [, tag, dentro] of Array.from(limpo.matchAll(/<(h[1-4]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi))) {
    const texto = decodificar(dentro.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
      .replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()
    if (texto) blocos.push({ tipo: tag[0].toLowerCase() === 'h' ? 'h' : (tag.toLowerCase() as 'p' | 'li'), texto })
  }
  return blocos
}
