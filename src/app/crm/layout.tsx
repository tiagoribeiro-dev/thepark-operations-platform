'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Pesquisa from './Pesquisa'

type Chave = keyof (typeof translations)['pt']

// Separadores do CRM (como no Salesforce). Os que ainda não existem aparecem como "Em breve".
const SEPARADORES: { href: string; titulo: Chave; pronto: boolean }[] = [
  { href: '/crm', titulo: 'crm_nav_home', pronto: true },
  { href: '/crm/accounts', titulo: 'crm_nav_clients', pronto: true },
  { href: '/crm/leads', titulo: 'crm_nav_enquiries', pronto: true },
  { href: '/crm/checkin', titulo: 'crm_nav_checkin', pronto: false },
  { href: '/crm/dashboards', titulo: 'crm_nav_dashboards', pronto: false },
  { href: '/crm/reports', titulo: 'crm_nav_reports', pronto: false },
  { href: '/crm/email-templates', titulo: 'crm_nav_templates', pronto: true },
]

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { language } = useLanguage()
  const t = translations[language]

  const ativo = (href: string) => (href === '/crm' ? pathname === '/crm' : pathname.startsWith(href))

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
          <Pesquisa />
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
      <main className="p-3 sm:p-4 max-w-[1920px] mx-auto">{children}</main>
    </div>
  )
}
