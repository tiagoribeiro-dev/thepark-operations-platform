'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { CalculatorIcon, CalendarDaysIcon, ClockIcon, ListBulletIcon, CubeIcon, PlusIcon, ShoppingCartIcon, TagIcon, BanknotesIcon, GiftIcon, PrinterIcon, LockClosedIcon } from '@heroicons/react/24/outline'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Voltar from '@/app/components/Voltar'
import BotaoSair from '@/app/components/BotaoSair'
import BotaoAjuda from '@/app/components/BotaoAjuda'
import { bookingsSoGestores, eGestor } from '@/lib/permissoes'
import { useTextosBooking } from './textos'
import Ocorrencias from './Ocorrencias'

// Bookings: área própria (fora do CRM), para a receção trabalhar o dia-a-dia.
export default function BookingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const t = useTextosBooking()
  const gestor = eGestor(useSession().data?.user?.role)
  const separadores = [
    { href: '/bookings', nome: t.hoje, icone: ClockIcon, ativo: pathname === '/bookings' },
    { href: '/bookings/calendar', nome: t.nav_diario, icone: CalendarDaysIcon, ativo: pathname.startsWith('/bookings/calendar') },
    { href: '/bookings/list', nome: t.nav_lista, icone: ListBulletIcon, ativo: pathname.startsWith('/bookings/list') },
    { href: '/bookings/caixa', nome: t.cx_titulo, icone: CalculatorIcon, ativo: pathname.startsWith('/bookings/caixa') },
    { href: '/bookings/slots', nome: t.s_titulo, icone: LockClosedIcon, ativo: pathname.startsWith('/bookings/slots') },
    { href: '/bookings/products', nome: t.p_titulo, icone: CubeIcon, ativo: pathname.startsWith('/bookings/products') },
    { href: '/bookings/codes', nome: t.k_cod_titulo, icone: TagIcon, ativo: pathname.startsWith('/bookings/codes') },
    { href: '/bookings/gift-cards', nome: t.gc_titulo, icone: GiftIcon, ativo: /^\/bookings\/(gift-cards|vouchers)/.test(pathname) },
    { href: '/bookings/commissions', nome: t.k_comissoes, icone: BanknotesIcon, ativo: pathname.startsWith('/bookings/commissions') },
    { href: '/impressora', nome: t.imp_titulo, icone: PrinterIcon, ativo: false },
  ].filter(s => gestor || !(bookingsSoGestores(s.href) || s.href === '/impressora'))

  return (
    <div className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md">
        <div className="max-w-[1800px] mx-auto px-4 sm:px-6">
          <div className="flex items-center gap-1 sm:gap-2 lg:gap-3 py-3">
            <Voltar className="p-1 text-white/80 hover:text-white" />
            <Link href="/portal" title="Portal" className="shrink-0">
              <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
            </Link>
            <div className="mr-auto leading-tight whitespace-nowrap">
              <p className="text-lg font-bold tracking-tight hidden md:block">{t.titulo}</p>
              <p className="text-xs text-white/70 hidden md:block">The Park Porto</p>
            </div>
            <Ocorrencias />
            <Link href="/bookings/sell" className="flex items-center gap-1.5 border border-white/60 font-semibold text-sm px-3 sm:px-4 py-2 rounded-full hover:bg-white/10" title={t.v_titulo}>
              <ShoppingCartIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.v_titulo}</span>
            </Link>
            <Link
              href="/bookings/new"
              title={t.nova}
              className="flex items-center gap-1.5 bg-white text-park-700 font-semibold text-sm px-3 sm:px-4 py-2 rounded-full shadow whitespace-nowrap hover:bg-park-50"
            >
              <PlusIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.nova}</span>
            </Link>
            <BotaoAjuda className="border border-white/60 hover:bg-white/10" />
            <BotaoSair className="border border-white/60 hover:bg-white/10" />
            <div className="hidden sm:block"><LanguageSwitcher /></div>{/* no telemóvel não cabe: muda-se no portal */}
          </div>
          <nav className="flex gap-1 -mb-px overflow-x-auto">
            {separadores.map(s => (
              <Link
                key={s.href}
                href={s.href}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-t-xl whitespace-nowrap transition ${
                  s.ativo ? 'bg-park-50 text-park-800 font-semibold' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                <s.icone className="h-4 w-4" />
                {s.nome}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-[1800px] mx-auto p-4 sm:p-6">{children}</main>
    </div>
  )
}
