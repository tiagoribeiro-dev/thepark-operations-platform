'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'

// Em desenvolvimento não sai sozinho
const PARADO_MS = process.env.NODE_ENV === 'production' ? 15 * 60 * 1000 : Infinity
// Fica no localStorage para valer em todos os separadores do browser (0 = saiu)
const CHAVE = 'ultima-acao'

/** Sai e mostra os nomes. Quem entrar a seguir volta à página `voltarA`. */
export async function sair(voltarA = '') {
  localStorage.setItem(CHAVE, '0')
  await signOut({ redirect: false }).catch(() => {})
  window.location.assign(voltarA ? `/?callbackUrl=${encodeURIComponent(voltarA)}` : '/')
}
export const estaPagina = () => window.location.pathname + window.location.search + window.location.hash

/** Ao fim de 15 minutos sem ninguém mexer, volta ao ecrã dos nomes. */
export default function SairParado() {
  const { status } = useSession()
  const pathname = usePathname()
  const publica = pathname === '/' || pathname.startsWith('/checkin') || pathname.startsWith('/pre-reserva/')
  const vigiar = status === 'authenticated' && !publica

  useEffect(() => {
    if (!vigiar) return
    localStorage.setItem(CHAVE, String(Date.now()))
    let renovada = Date.now()
    let saiu = false

    const ver = () => {
      const ultima = Number(localStorage.getItem(CHAVE))
      if (saiu || (ultima && Date.now() - ultima < PARADO_MS)) return saiu
      saiu = true
      sair(estaPagina())
      return true
    }
    const mexeu = () => {
      if (ver()) return // ex. o telemóvel esteve bloqueado: já passou o tempo
      const agora = Date.now()
      localStorage.setItem(CHAVE, String(agora))
      if (agora - renovada < 60_000) return
      renovada = agora
      fetch('/api/auth/session').catch(() => {}) // renova o cookie da sessão
    }

    const acoes = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const
    acoes.forEach(a => window.addEventListener(a, mexeu, { passive: true }))
    window.addEventListener('storage', ver)
    document.addEventListener('visibilitychange', ver)
    const id = setInterval(ver, 15_000)
    return () => {
      acoes.forEach(a => window.removeEventListener(a, mexeu))
      window.removeEventListener('storage', ver)
      document.removeEventListener('visibilitychange', ver)
      clearInterval(id)
    }
  }, [vigiar])

  return null
}
