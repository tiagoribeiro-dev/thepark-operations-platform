'use client'
import { useState } from 'react'

// Em português e em inglês ao mesmo tempo: o link não diz a língua da pessoa
export default function DeixarDeReceber({ token }: { token: string }) {
  const [estado, setEstado] = useState<'' | 'a_tratar' | 'feito' | 'link' | 'erro'>('')
  async function sair() {
    setEstado('a_tratar')
    const r = await fetch(`/api/deixar-de-receber?t=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => null)
    setEstado(r?.ok ? 'feito' : r?.status === 404 ? 'link' : 'erro')
  }
  if (estado === 'feito') return (
    <div className="space-y-2">
      <p className="text-lg font-bold text-gray-900">Pronto, já não vai receber as nossas novidades por email.</p>
      <p className="text-sm text-gray-500">Done, you will no longer get our news by email.</p>
    </div>
  )
  if (estado === 'link') return (
    <div className="space-y-2">
      <p className="text-lg font-bold text-gray-900">Este link não é válido.</p>
      <p className="text-sm text-gray-500">This link is not valid.</p>
    </div>
  )
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-lg font-bold text-gray-900">Deixar de receber as novidades da The Park VR Porto por email?</p>
        <p className="text-sm text-gray-500">Stop getting news from The Park VR Porto by email?</p>
      </div>
      <button onClick={sair} disabled={estado === 'a_tratar'} className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold bg-park-600 text-white hover:bg-park-700 disabled:opacity-50">
        {estado === 'a_tratar' && <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />}
        {estado === 'a_tratar' ? 'A tratar... / One moment...' : 'Deixar de receber / Unsubscribe'}
      </button>
      {estado === 'erro' && <p className="text-sm text-red-600">Não foi possível agora. Tente outra vez. / It did not work. Please try again.</p>}
    </div>
  )
}
