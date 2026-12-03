'use client'
import { useRouter } from 'next/navigation'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import FormCliente, { CLIENTE_VAZIO, type ValoresCliente } from '../FormCliente'

export default function NovoCliente() {
  const router = useRouter()
  const { language } = useLanguage()
  const t = translations[language]

  const guardar = async (v: ValoresCliente) => {
    const r = await fetch('/api/crm/clientes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error }
    router.push(`/crm/clientes/${j._id}`)
    return {}
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-5">{t.crm_new_client}</h1>
      <FormCliente inicial={CLIENTE_VAZIO} aoGuardar={guardar} aoCancelar={() => router.push('/crm/clientes')} />
    </div>
  )
}
