'use client'
import { useSession } from 'next-auth/react'
import { ArrowsRightLeftIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { estaPagina, sair } from './SairParado'

/** Quem está a usar; ao carregar, volta aos nomes para entrar outra pessoa (que continua nesta página). */
export default function TrocarPessoa({ className = '' }: { className?: string }) {
  const { data } = useSession()
  const { language } = useLanguage()
  const texto = translations[language].login_switch
  return (
    <button type="button" onClick={() => sair(estaPagina())} title={texto} aria-label={`${texto} (${data?.user?.name ?? ''})`} className={`flex items-center gap-1.5 shrink-0 text-sm font-semibold px-3 py-2 rounded-full ${className}`}>
      <ArrowsRightLeftIcon className="h-4 w-4" />
      <span className="hidden md:inline max-w-[8rem] truncate">{data?.user?.name?.split(' ')[0]}</span>
    </button>
  )
}
