'use client'
import { useSession } from 'next-auth/react'
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { sair } from './SairParado'

/** Sai da conta e volta ao ecrã dos nomes. */
export default function BotaoSair({ className = '' }: { className?: string }) {
  const { data } = useSession()
  const { language } = useLanguage()
  const texto = translations[language].logout
  return (
    <button type="button" onClick={() => sair()} title={`${texto} (${data?.user?.name ?? ''})`} aria-label={texto} className={`flex items-center gap-1.5 shrink-0 text-sm font-semibold px-3 py-2 rounded-full ${className}`}>
      <ArrowRightOnRectangleIcon className="h-4 w-4" />
      <span className="hidden md:inline">{texto}</span>
    </button>
  )
}
