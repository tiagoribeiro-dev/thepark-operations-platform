'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { MagnifyingGlassIcon, ArrowLeftIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'

type Chave = keyof (typeof translations)['pt']

// Separadores do CRM (como no Salesforce). Os que ainda não existem aparecem como "Em breve".
const SEPARADORES: { href: string; titulo: Chave; pronto: boolean }[] = [
  { href: '/crm', titulo: 'crm_nav_home', pronto: true },
  { href: '/crm/accounts', titulo: 'crm_nav_clients', pronto: true },
  { href: '/crm/enquiries', titulo: 'crm_nav_enquiries', pronto: true },
  { href: '/crm/bookings', titulo: 'crm_nav_bookings', pronto: false },
  { href: '/crm/promotional-codes', titulo: 'crm_nav_promos', pronto: false },
  { href: '/crm/waivers', titulo: 'crm_nav_waivers', pronto: false },
  { href: '/crm/reports', titulo: 'crm_nav_reports', pronto: false },
  { href: '/crm/dashboards', titulo: 'crm_nav_dashboards', pronto: false },
  { href: '/crm/email-templates', titulo: 'crm_nav_templates', pronto: true },
]

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { language } = useLanguage()
  const t = translations[language]
  const [pesquisa, setPesquisa] = useState('')

  const ativo = (href: string) => (href === '/crm' ? pathname === '/crm' : pathname.startsWith(href))

  const pesquisar = (e: FormEvent) => {
    e.preventDefault()
    const q = pesquisa.trim()
    router.push(q ? `/crm/accounts?q=${encodeURIComponent(q)}` : '/crm/accounts')
  }

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      {/* Barra de cima: logótipo, pesquisa global, idioma */}
      <header className="bg-white border-b border-gray-200">
        <div className="flex items-center gap-3 px-4 py-2">
          <Link href="/portal" className="flex items-center gap-2 shrink-0 text-gray-500 hover:text-park-700" title={t.crm_back_portal}>
            <ArrowLeftIcon className="h-4 w-4" />
            <Image src="/the-park-logo.png" alt="The Park" width={32} height={32} className="h-8 w-8 rounded-full" />
          </Link>
          <span className="font-bold text-gray-800 shrink-0 hidden sm:inline">CRM</span>
          <form onSubmit={pesquisar} className="flex-1 max-w-xl mx-auto">
            <label className="relative block">
              <MagnifyingGlassIcon className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={pesquisa}
                onChange={e => setPesquisa(e.target.value)}
                placeholder={t.crm_search_placeholder}
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500 focus:border-park-500"
              />
            </label>
          </form>
          <LanguageSwitcher />
        </div>
        {/* Separadores */}
        <nav className="flex gap-1 px-4 overflow-x-auto border-t-4 border-park-600">
          {SEPARADORES.map(s =>
            s.pronto ? (
              <Link
                key={s.href}
                href={s.href}
                className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 ${
                  ativo(s.href) ? 'border-park-600 text-park-700 font-semibold' : 'border-transparent text-gray-700 hover:text-park-700'
                }`}
              >
                {t[s.titulo]}
              </Link>
            ) : (
              <span key={s.href} className="px-3 py-2 text-sm whitespace-nowrap text-gray-400 cursor-not-allowed" title={t.crm_soon}>
                {t[s.titulo]}
              </span>
            ),
          )}
        </nav>
      </header>
      <main className="p-4 sm:p-6 max-w-7xl mx-auto">{children}</main>
    </div>
  )
}
