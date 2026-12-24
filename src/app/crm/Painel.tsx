import Link from 'next/link'
import type { ComponentType, ReactNode, SVGProps } from 'react'

// Quadrado do Início do CRM: título com o número e uma lista com scroll
export default function Painel({ icone: Icone, titulo, n, vazio, ver, extra, aviso, children }: {
  icone: ComponentType<SVGProps<SVGSVGElement>>; titulo: string; n?: number; aviso?: ReactNode; vazio: string; ver?: [string, string]; extra?: ReactNode; children: ReactNode[]
}) {
  return (
    <section className="bg-white rounded-lg border border-gray-200 p-4">
      <h2 className="flex items-center gap-2 font-semibold text-gray-800 mb-2">
        <Icone className="h-5 w-5 text-park-600" />
        <span className="mr-auto">{titulo} ({n ?? '…'})</span>
        {extra}
        {ver && !!n && <Link href={ver[0]} className="text-xs font-normal text-park-700 hover:underline">{ver[1]}</Link>}
      </h2>
      {aviso}
      {children.length === 0 ? <p className="text-sm text-gray-400">{vazio}</p> : <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto overflow-x-hidden px-2 -mx-2">{children}</div>}
    </section>
  )
}
