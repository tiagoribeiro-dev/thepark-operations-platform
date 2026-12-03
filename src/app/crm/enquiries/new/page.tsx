'use client'
import { useRouter } from 'next/navigation'
import FormEnquiry, { ENQUIRY_VAZIA, type ValoresEnquiry } from '../FormEnquiry'
import { useTextosEnquiry } from '../textos'

export default function NovaEnquiry() {
  const router = useRouter()
  const t = useTextosEnquiry()

  const guardar = async (v: ValoresEnquiry) => {
    const r = await fetch('/api/crm/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error ?? 'erro' }
    router.push(`/crm/enquiries/${j._id}`)
    return {}
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 max-w-4xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-5">{t.nova}</h1>
      <FormEnquiry inicial={ENQUIRY_VAZIA} aoGuardar={guardar} aoCancelar={() => router.push('/crm/enquiries')} />
    </div>
  )
}
