import type { ComponentType } from 'react'

/** Caixinha com um ícone, um nome e um número. */
export default function Caixa({ nome, valor, icone: Icone }: { nome: string; valor: string; icone: ComponentType<{ className?: string }> }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex items-center gap-3">
      <span className="h-11 w-11 shrink-0 rounded-xl flex items-center justify-center text-park-600 bg-park-100">
        <Icone className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{nome}</p>
        <p className="text-xl font-bold text-gray-900">{valor}</p>
      </div>
    </div>
  )
}
