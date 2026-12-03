'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { useSession } from 'next-auth/react'
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline'
import { normalizarRole } from '@/lib/permissoes'

type Resumo = { clientes: number; novos30: number; b2b: number; marketing: number }

export default function CrmInicio() {
  const { language } = useLanguage()
  const t = translations[language]
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const { data: session } = useSession()
  const isAdmin = normalizarRole(session?.user?.role) === 'admin'

  useEffect(() => {
    fetch('/api/crm/resumo')
      .then(r => (r.ok ? r.json() : null))
      .then(setResumo)
      .catch(() => setResumo(null))
  }, [])

  const cartoes: { titulo: string; valor?: number }[] = [
    { titulo: t.crm_stat_clients, valor: resumo?.clientes },
    { titulo: t.crm_stat_new30, valor: resumo?.novos30 },
    { titulo: t.crm_stat_b2b, valor: resumo?.b2b },
    { titulo: t.crm_stat_marketing, valor: resumo?.marketing },
  ]

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="mr-auto">
            <h1 className="text-2xl font-bold text-gray-900">{t.crm_home_title}</h1>
            <p className="text-gray-500 mt-1">{t.crm_home_desc}</p>
          </div>
          {isAdmin && (
            <Link href="/crm/import" className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50">
              <ArrowUpTrayIcon className="h-4 w-4" />
              Data Import
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cartoes.map(c => (
          <Link key={c.titulo} href="/crm/accounts" className="bg-white rounded-lg border border-gray-200 p-5 hover:border-park-400">
            <p className="text-sm text-gray-500">{c.titulo}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{c.valor ?? '—'}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
