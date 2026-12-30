'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { crmSoGestores, eGestor } from '@/lib/permissoes'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Voltar from '@/app/components/Voltar'
import BotaoSair from '@/app/components/BotaoSair'
import BotaoAjuda from '@/app/components/BotaoAjuda'
import Pesquisa from './Pesquisa'
import { MUDOU } from './leads/AvisoLeads'

type Chave = keyof (typeof translations)['pt']

// Separadores do CRM (como no Salesforce).
const SEPARADORES: { href: string; titulo: Chave }[] = [
  { href: '/crm', titulo: 'crm_nav_home' },
  { href: '/crm/accounts', titulo: 'crm_nav_clients' },
  { href: '/crm/empresas', titulo: 'crm_nav_companies' },
  { href: '/crm/leads', titulo: 'crm_nav_enquiries' },
  { href: '/crm/checkin', titulo: 'crm_nav_checkin' },
  { href: '/crm/dashboards', titulo: 'crm_nav_dashboards' },
  { href: '/crm/reports', titulo: 'crm_nav_reports' },
  { href: '/crm/email-templates', titulo: 'crm_nav_templates' },
]

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { language } = useLanguage()
  const t = translations[language]
  const gestor = eGestor(useSession().data?.user?.role)

  // Quantas leads novas chegaram a esta pessoa (volta a ver de minuto a minuto, se a página estiver à vista)
  const [novas, setNovas] = useState(0)
  useEffect(() => {
    const ler = () => { fetch('/api/crm/avisos').then(r => (r.ok ? r.json() : [])).then(l => setNovas(l.length)).catch(() => {}) }
    ler()
    const seVista = () => { if (!document.hidden) ler() }
    const id = setInterval(seVista, 60_000)
    window.addEventListener(MUDOU, ler)
    document.addEventListener('visibilitychange', seVista)
    return () => { clearInterval(id); window.removeEventListener(MUDOU, ler); document.removeEventListener('visibilitychange', seVista) }
  }, [])

  const ativo = (href: string) => (href === '/crm' ? pathname === '/crm' : pathname.startsWith(href))

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      {/* Barra de cima: logótipo, pesquisa global, idioma */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200 print:hidden">
        <div className="flex items-center gap-3 px-4 py-2">
          <Voltar className="p-1 text-gray-500 hover:text-park-700" />
          <Link href="/portal" className="shrink-0" title={t.crm_back_portal}>
            <Image src="/the-park-logo.png" alt="The Park" width={32} height={32} className="h-8 w-8 rounded-full" />
          </Link>
          <span className="font-bold text-gray-800 shrink-0 hidden sm:inline">CRM</span>
          {gestor ? <Pesquisa /> : <span className="flex-1" />}
          <BotaoAjuda className="border border-gray-300 text-gray-700 hover:bg-gray-50" />
          <BotaoSair className="border border-gray-300 text-gray-700 hover:bg-gray-50" />
          <LanguageSwitcher />
        </div>
        {/* Separadores */}
        <nav className="flex gap-1 px-4 overflow-x-auto border-t-4 border-park-600">
          {SEPARADORES.filter(s => gestor || !crmSoGestores(s.href)).map(s => (
            <Link
              key={s.href}
              href={s.href}
              className={`px-3 py-2 text-sm whitespace-nowrap border-b-2 ${
                ativo(s.href) ? 'border-park-600 text-park-700 font-semibold' : 'border-transparent text-gray-700 hover:text-park-700'
              }`}
            >
              {t[s.titulo]}
              {s.href === '/crm/leads' && novas > 0 && <span aria-label={t.crm_new_leads.replace('{n}', String(novas))} className="ml-1.5 inline-block min-w-[1.25rem] px-1 text-center text-xs font-bold text-white bg-red-600 rounded-full">{novas}</span>}
            </Link>
          ))}
        </nav>
      </header>
      <main className="p-3 sm:p-4 max-w-[1920px] mx-auto">{children}</main>
    </div>
  )
}
