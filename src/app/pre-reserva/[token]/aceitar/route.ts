import { ligarBD } from '@/lib/ligarBD'
import { aceitarPreReserva, origemDoSite } from '@/lib/crm/preReserva'

export const dynamic = 'force-dynamic'

// POST -> o cliente carregou em "Aceito" na página da pré-reserva. Volta à página, que passa a dizer que está aceite.
// (Nunca por GET: os antivírus dos emails abrem os links sozinhos e aceitavam por ele.)
export async function POST(req: Request, { params }: { params: { token: string } }) {
  await ligarBD()
  await aceitarPreReserva(params.token, origemDoSite(req))
  return new Response(null, { status: 303, headers: { Location: `/pre-reserva/${encodeURIComponent(params.token)}` } })
}
