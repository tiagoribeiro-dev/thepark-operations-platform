'use client'
import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import FormBooking, { bookingVazia, type ValoresBooking } from '../FormBooking'
import { useTextosBooking } from '../textos'

export default function Pagina() {
  return (
    <Suspense>
      <NovaBooking />
    </Suspense>
  )
}

function NovaBooking() {
  const router = useRouter()
  const t = useTextosBooking()
  const params = useSearchParams()
  // Vindo do Diário: já com o dia escolhido
  const data = params.get('data') ?? ''
  const inicial = { ...bookingVazia(), ...(/^\d{4}-\d{2}-\d{2}$/.test(data) ? { data } : {}) }

  const guardar = async (v: ValoresBooking) => {
    const r = await fetch('/api/crm/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) return { erro: j.error ?? 'erro' }
    router.push(`/bookings/${j._id}`)
    return {}
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-7 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{t.nova}</h1>
      <FormBooking inicial={inicial} aoGuardar={guardar} aoCancelar={() => router.back()} />
    </div>
  )
}
