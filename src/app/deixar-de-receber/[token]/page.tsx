import type { Metadata } from 'next'
import Image from 'next/image'
import DeixarDeReceber from './DeixarDeReceber'

export const metadata: Metadata = { title: 'The Park VR Porto', robots: { index: false, follow: false } }

// Página pública do link «deixar de receber» que vai no fim de cada email de campanha
export default function Pagina({ params }: { params: { token: string } }) {
  return (
    <main className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans flex flex-col items-center justify-center gap-5 p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-md border border-gray-100 p-6 sm:p-8 space-y-5 text-center">
        <Image src="/the-park-logo.png" alt="The Park" width={64} height={64} className="h-16 w-16 rounded-full mx-auto" />
        <DeixarDeReceber token={params.token} />
      </div>
    </main>
  )
}
