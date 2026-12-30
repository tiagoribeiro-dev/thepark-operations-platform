'use client'
import NextLink from 'next/link'
import { useState, type ComponentProps } from 'react'

/** Link das listas. O do Next prepara logo as páginas de todas as linhas que se veem (um pedido por linha); este só prepara a da linha onde se põe o rato ou o dedo. */
export default function Link(p: ComponentProps<typeof NextLink>) {
  const [perto, setPerto] = useState(false)
  const preparar = () => setPerto(true)
  return <NextLink {...p} prefetch={perto ? null : false} onMouseEnter={preparar} onTouchStart={preparar} onFocus={preparar} />
}
