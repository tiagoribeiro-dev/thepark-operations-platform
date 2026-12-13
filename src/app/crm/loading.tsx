'use client'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'

// Aparece logo ao clicar num link, enquanto a página seguinte chega do servidor
export default function ACarregar() {
  const { language } = useLanguage()
  return (
    <div role="status" className="flex flex-col items-center justify-center py-16 text-sm text-gray-500">
      <div className="w-8 h-8 border-4 border-park-200 border-t-park-600 rounded-full animate-spin mb-3" />
      {translations[language].crm_loading}
    </div>
  )
}
