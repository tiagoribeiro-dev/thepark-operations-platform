'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTextosBooking } from './textos'

/** Troca entre os cartões presente e os vouchers de compensação. Só aparece com as regras novas ligadas (página Códigos). */
export default function CartoesOuVouchers() {
  const t = useTextosBooking()
  const aqui = usePathname()
  const [ligado, setLigado] = useState(false)
  useEffect(() => { fetch('/api/crm/codigos/opcoes').then(r => (r.ok ? r.json() : null)).then(o => setLigado(!!o?.vouchers)).catch(() => {}) }, [])
  if (!ligado) return null
  return (
    <nav className="flex flex-wrap gap-2">
      {[['/bookings/gift-cards', t.gc_titulo], ['/bookings/vouchers', t.r_vouchers]].map(([href, nome]) => (
        <Link key={href} href={href} aria-current={aqui === href ? 'page' : undefined} className={`px-4 py-1.5 text-sm font-semibold rounded-full border ${aqui === href ? 'bg-park-600 border-park-600 text-white' : 'bg-white border-park-200 text-park-800 hover:border-park-500'}`}>{nome}</Link>
      ))}
    </nav>
  )
}
