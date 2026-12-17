import ImagemEmail from '@/models/crm/ImagemEmail'
import { ligarBD } from '@/lib/ligarBD'

export const dynamic = 'force-dynamic'

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' }

// GET /email/<id>.png -> imagem de um modelo de email. É pública, porque o cliente a vê no email. As de public/email vêm primeiro.
export async function GET(_req: Request, { params }: { params: { ficheiro: string } }) {
  const id = params.ficheiro.match(/^([0-9a-f]{24})\.(?:png|jpg|gif)$/)?.[1]
  if (!id) return new Response('', { status: 404 })
  try {
    await ligarBD()
    const imagem = await ImagemEmail.findById(id)
    if (!imagem) return new Response('', { status: 404 })
    return new Response(new Uint8Array(imagem.dados), { headers: { 'Content-Type': MIME[imagem.tipo], 'Cache-Control': 'public, max-age=31536000, immutable' } })
  } catch (e) {
    console.error('Erro ao ler a imagem do email:', e)
    return new Response('', { status: 500 })
  }
}
