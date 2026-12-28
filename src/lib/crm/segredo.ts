import { timingSafeEqual } from 'crypto'

/** Compara a chave recebida com a esperada sem revelar nada pelo tempo de resposta. */
export function chaveCerta(recebida: string | null, esperada: string | undefined): boolean {
  if (!recebida || !esperada) return false
  const a = Buffer.from(recebida)
  const b = Buffer.from(esperada)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** O pedido vem das tarefas automáticas da Vercel (vercel.json, "schedules"), que trazem a CRON_SECRET. Sem ela configurada não corre nenhuma. */
export const doAgendador = (req: Request) =>
  chaveCerta(req.headers.get('authorization'), process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`)
