'use client'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Diario from '../Diario'

function Calendario() {
  return <Diario diaPedido={useSearchParams().get('dia') ?? ''} />
}

export default function Pagina() {
  return (
    <Suspense>
      <Calendario />
    </Suspense>
  )
}
