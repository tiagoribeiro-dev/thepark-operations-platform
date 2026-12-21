import { NextResponse } from 'next/server'
import { blocosLegais } from '@/lib/legal'

// GET /api/checkin/legal?p=termos|privacidade -> o texto da página do site, para abrir dentro do check-in (público).
// Lê sempre do site, por isso mostra a versão em vigor; guarda 1 hora para não pedir ao site a cada pessoa.
const PAGINAS = { termos: 'termos-e-condicoes', privacidade: 'politica-de-privacidade' } as const

export async function GET(req: Request) {
  const slug = PAGINAS[new URL(req.url).searchParams.get('p') as keyof typeof PAGINAS]
  if (!slug) return NextResponse.json({ error: 'nao_encontrado' }, { status: 404 })
  try {
    const r = await fetch(`https://thepark.pt/?rest_route=/wp/v2/pages&slug=${slug}&_fields=content`, { next: { revalidate: 3600 } })
    const [pagina] = r.ok ? await r.json() : []
    const blocos = blocosLegais(pagina?.content?.rendered ?? '')
    if (!blocos.length) throw new Error(`Página ${slug} vazia (${r.status})`)
    return NextResponse.json({ blocos })
  } catch (e) {
    console.error('Erro ao ler a página legal do site:', e)
    return NextResponse.json({ error: 'Erro' }, { status: 502 })
  }
}
