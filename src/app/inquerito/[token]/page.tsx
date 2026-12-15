import type { Metadata } from 'next'
import Image from 'next/image'
import Inquerito from './Inquerito'

export const metadata: Metadata = { title: 'The Park VR Porto', robots: { index: false, follow: false } }

// Página pública do inquérito de satisfação (link no email que vai 1 hora depois da visita)
export default function PaginaInquerito({ params, searchParams }: { params: { token: string }; searchParams: { nota?: string } }) {
  const nota = Number(searchParams.nota)
  return (
    <main className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans flex flex-col items-center justify-center gap-5 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-md border border-gray-100 p-6 sm:p-8 space-y-5">
        <Image src="/the-park-logo.png" alt="The Park" width={64} height={64} className="h-16 w-16 rounded-full mx-auto" />
        <Inquerito token={params.token} notaDoLink={Number.isInteger(nota) && nota >= 1 && nota <= 5 ? nota : null} />
      </div>
    </main>
  )
}
