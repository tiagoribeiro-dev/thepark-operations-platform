'use client'
import { useState, type ReactNode } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { num } from '@/app/crm/Graficos'
import { useTextosMarketing } from './textos'

/** O que se passou, numa frase: é a primeira coisa que se lê em cada separador */
export function Frase({ titulo, texto, children }: { titulo?: string; texto: string; children?: ReactNode }) {
  return (
    <section className="rounded-lg bg-gradient-to-br from-park-800 to-park-600 text-white p-5">
      {titulo && <h1 className="mb-1 text-sm font-semibold text-white/90">{titulo}</h1>}
      <p className="max-w-4xl text-xl sm:text-2xl font-bold leading-snug">{texto}</p>
      {children && <div className="mt-2 text-sm text-white/90">{children}</div>}
    </section>
  )
}

/** Um cartão que começa fechado: está lá tudo, mas só abre quem quiser consultar */
export function Fechado({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <details className="min-w-0 bg-white rounded-lg border border-gray-200 [&[open]>summary>svg]:rotate-180">
      <summary className="flex items-center gap-3 p-4 cursor-pointer list-none rounded-lg hover:bg-park-50 [&::-webkit-details-marker]:hidden">
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold text-gray-900">{titulo}</h2>
          {nota && <p className="text-xs text-gray-500">{nota}</p>}
        </div>
        <ChevronDownIcon className="h-5 w-5 shrink-0 text-park-700" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  )
}

/** Mostra as 10 primeiras linhas. As outras só ficam escondidas, para o Excel levar sempre a lista toda. */
export function Dez({ n, children }: { n: number; children: ReactNode }) {
  const t = useTextosMarketing()
  const [todas, setTodas] = useState(false)
  return (
    <>
      <div className={todas ? '' : '[&_tbody_tr:nth-child(n+11)]:hidden'}>{children}</div>
      {n > 10 && (
        <button type="button" onClick={() => setTodas(!todas)} aria-expanded={todas} className="mt-3 rounded-md border border-park-600 px-3 py-1.5 text-sm font-semibold text-park-700 hover:bg-park-50">
          {todas ? t.ver_menos : t.ver_todas.replace('{n}', num(n))}
        </button>
      )}
    </>
  )
}
