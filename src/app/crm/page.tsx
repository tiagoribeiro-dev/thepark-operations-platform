'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'

type Resumo = { clientes: number; novos30: number; b2b: number; marketing: number }

export default function CrmInicio() {
  const { language } = useLanguage()
  const t = translations[language]
  const [resumo, setResumo] = useState<Resumo | null>(null)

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
        <h1 className="text-2xl font-bold text-gray-900">{t.crm_home_title}</h1>
        <p className="text-gray-500 mt-1">{t.crm_home_desc}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cartoes.map(c => (
          <Link key={c.titulo} href="/crm/clientes" className="bg-white rounded-lg border border-gray-200 p-5 hover:border-park-400">
            <p className="text-sm text-gray-500">{c.titulo}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{c.valor ?? '—'}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
