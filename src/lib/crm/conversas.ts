// Emails mostrados em conversas, como no Outlook (usado no browser).

/** O assunto sem os "Re:" e "Fwd:" que se vão juntando à frente. */
export const assuntoBase = (assunto: string) => assunto.replace(/^(\s*(re|res|fw|fwd|enc)\s*(\[\d+\])?\s*:)+/i, '').trim()

/** Junta os emails em conversas: a resposta vai para junto do email a que responde; senão, vai pelo assunto.
 *  Os emails de cada conversa ficam do mais recente para o mais antigo. */
export function emConversas<T extends { messageId?: string; inReplyTo?: string; assunto: string; data: string | Date }>(emails: T[]): T[][] {
  const conversas: T[][] = []
  for (const e of [...emails].sort((a, b) => +new Date(a.data) - +new Date(b.data))) {
    const assunto = assuntoBase(e.assunto).toLowerCase()
    const dela =
      conversas.find(c => e.inReplyTo && c.some(x => x.messageId === e.inReplyTo)) ??
      conversas.find(c => c.some(x => assuntoBase(x.assunto).toLowerCase() === assunto))
    if (dela) dela.unshift(e)
    else conversas.push([e])
  }
  return conversas
}

// Onde começa o email antigo que vem por baixo de uma resposta
const CITACOES = [
  /^(Em|On|No dia) [^\n]{0,150}\d[^\n]{0,150}(\n[^\n]{0,150})?\b(escreveu|wrote)\s*:[ \t]*$/m, // Gmail (às vezes em duas linhas)
  /^[^\n]{0,150}\S@\S[^\n]{0,150}\b(escreveu|wrote)\b[^\n]{0,80}:[ \t]*$/m, // iPhone: "Nome <email> escreveu no dia ...:"
  /^[ \t]*-{2,} ?(Original Message|Mensagem original)/im,
  /^[ \t]*\*?(De|From)\s?:[^\n]+\n+([^\n]+\n+)?[ \t]*\*?(Enviad[ao]|Sent|Data|Date)( em)?\s?:/m, // Outlook
]

/** Só o que a pessoa escreveu, sem os emails antigos citados por baixo. */
export function semCitacao(original: string): string {
  const texto = original.replace(/\r\n/g, '\n').trim()
  const cortes = CITACOES.map(r => texto.search(r)).filter(i => i > 0)
  const novo = texto.slice(0, cortes.length ? Math.min(...cortes) : undefined)
    .split('\n').filter(l => !l.startsWith('>')).join('\n')
    .trim().replace(/\n\s*_{5,}$/, '').trim()
  return novo || texto
}
