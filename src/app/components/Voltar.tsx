'use client'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'

/** Seta que volta uma página atrás (ou ao portal, se a página foi aberta sozinha). */
export default function Voltar({ className = '' }: { className?: string }) {
  const router = useRouter()
  const { language } = useLanguage()
  return (
    <button type="button" onClick={() => (window.history.length > 1 ? router.back() : router.push('/portal'))} aria-label={language === 'en' ? 'Back' : 'Voltar'} className={className}>
      <ArrowLeftIcon className="h-5 w-5" />
    </button>
  )
}
