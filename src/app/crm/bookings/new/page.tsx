'use client'
import { useRouter } from 'next/navigation'
import FormBooking, { bookingVazia, type ValoresBooking } from '../FormBooking'
import { useTextosBooking } from '../textos'

export default function NovaBooking() {
  const router = useRouter()
  const t = useTextosBooking()

  const guardar = async (v: ValoresBooking) => {
    const r = await fetch('/api/crm/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error ?? 'erro' }
    router.push(`/crm/bookings/${j._id}`)
    return {}
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5 max-w-4xl mx-auto">
      <h1 className="text-xl font-bold text-gray-900 mb-5">{t.nova}</h1>
      <FormBooking inicial={bookingVazia()} aoGuardar={guardar} aoCancelar={() => router.push('/crm/bookings')} />
    </div>
  )
}
