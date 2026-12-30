import { NextResponse } from 'next/server'
import { deOnde, registar } from '@/lib/registarSeguranca'

export const dynamic = 'force-dynamic'

// O middleware manda para aqui quem anda à procura de falhas (x-sonda = o endereço que pediu). Fica registado e a página não existe.
async function sonda(req: Request) {
  await registar('sonda', { ...deOnde(Object.fromEntries(req.headers)), texto: (req.headers.get('x-sonda') ?? '').slice(0, 100) })
  return new NextResponse(null, { status: 404 })
}
export { sonda as GET, sonda as POST }
