'use client'
import { usePathname } from 'next/navigation'
import { QuestionMarkCircleIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { ajudaDaPagina } from '@/lib/ajuda'

/** Abre o Manual na parte que explica esta página. Num separador novo, para não se perder o que está a meio. */
export default function BotaoAjuda({ className = '' }: { className?: string }) {
  const texto = translations[useLanguage().language].ajuda
  return (
    <a href={`/manual#${ajudaDaPagina(usePathname())}`} target="_blank" rel="noopener" title={texto} aria-label={texto} className={`flex items-center gap-1.5 shrink-0 text-sm font-semibold px-3 py-2 rounded-full ${className}`}>
      <QuestionMarkCircleIcon className="h-4 w-4" />
      <span className="hidden lg:inline">{texto}</span>
    </a>
  )
}
