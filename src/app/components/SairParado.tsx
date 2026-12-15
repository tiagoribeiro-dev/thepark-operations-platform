'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { normalizarRole } from '@/lib/permissoes'

// Em desenvolvimento não sai sozinho
const PARADO_MS = process.env.NODE_ENV === 'production' ? 5 * 60_000 : Infinity
const AVISO_MS = 10_000
// Quando alguém mexeu pela última vez. Fica no localStorage para valer em todos os separadores do browser (0 = saiu)
const CHAVE = 'ultima-acao'

// Só os hosts saem por estarem parados. Fica guardado para se saber logo ao abrir a página, antes de a sessão chegar
const SEM_TEMPO = 'sem-tempo'
const paradoMs = () => (localStorage.getItem(SEM_TEMPO) ? Infinity : PARADO_MS)

const ultimaAcao = () => Number(localStorage.getItem(CHAVE))
export const marcarAcao = () => localStorage.setItem(CHAVE, String(Date.now()))
/** Alguém entrou com o PIN neste aparelho e ainda está a mexer nele? Sem isto não se vê nenhuma página, mesmo com o cookie válido. */
export const sessaoViva = () => ultimaAcao() > 0 && Date.now() - ultimaAcao() < paradoMs()

const ePublica = (caminho: string) => caminho === '/' || caminho.startsWith('/checkin') || caminho.startsWith('/pre-reserva/') || caminho.startsWith('/reserva/') || caminho.startsWith('/inquerito/') || caminho.startsWith('/deixar-de-receber/') || caminho === '/impressora'
// Nas listas que gravam os filtros vai sem eles: quem entrar a seguir fica com os seus, e não com os de quem saiu
const COM_FILTROS = ['/crm/leads', '/crm/accounts', '/bookings/list']
const estaPagina = () => window.location.pathname + (COM_FILTROS.includes(window.location.pathname) ? '' : window.location.search) + window.location.hash

let renovar: AbortController | null = null
let aSair = false

/** Sai da conta e mostra os nomes. Quem entrar a seguir volta à página `voltarA`. */
export async function sair(voltarA = '') {
  if (aSair) return
  aSair = true
  localStorage.setItem(CHAVE, '0')
  localStorage.removeItem(SEM_TEMPO)
  // O browser guarda a página para o "voltar atrás": fica guardada em branco
  document.body.style.visibility = 'hidden'
  // Um pedido a meio que renovasse o cookie depois de sair voltava a pôr a pessoa lá dentro
  renovar?.abort()
  await Promise.race([signOut({ redirect: false }), new Promise(r => setTimeout(r, 5000))]).catch(() => {})
  window.location.replace(voltarA ? `/?callbackUrl=${encodeURIComponent(voltarA)}` : '/')
}

/** Os hosts saem da conta ao fim de 5 minutos sem ninguém mexer. Os admins, managers e marketing só saem no botão. */
export default function SairParado() {
  const { status, data } = useSession()
  const role = data?.user?.role
  const publica = ePublica(usePathname())
  const { language } = useLanguage()
  const [faltam, setFaltam] = useState(0) // segundos até sair (0 = ainda não se avisa)

  // "Voltar atrás" depois de sair: o browser mostra a página como estava; obriga-a a passar outra vez pelo servidor
  useEffect(() => {
    const voltou = (e: PageTransitionEvent) => { if (e.persisted && !ePublica(window.location.pathname)) window.location.reload() }
    window.addEventListener('pageshow', voltou)
    return () => window.removeEventListener('pageshow', voltou)
  }, [])

  // Página aberta sem sessão (só se o servidor o confirmar: uma falha da internet não tira ninguém do que está a fazer)
  useEffect(() => {
    if (publica || status !== 'unauthenticated') return
    fetch('/api/auth/session').then(r => (r.ok ? r.json() : null)).then(s => { if (s && !s.user) sair(estaPagina()) }).catch(() => {})
  }, [publica, status])

  useEffect(() => {
    if (!role) return
    if (normalizarRole(role) === 'host') localStorage.removeItem(SEM_TEMPO)
    else localStorage.setItem(SEM_TEMPO, '1')
  }, [role])

  useEffect(() => {
    if (publica) return
    let renovada = Date.now()

    const ver = () => {
      if (!sessaoViva()) sair(estaPagina())
      const resto = paradoMs() - (Date.now() - ultimaAcao())
      setFaltam(resto <= AVISO_MS ? Math.max(1, Math.ceil(resto / 1000)) : 0)
    }
    const mexeu = () => {
      if (aSair) return
      if (!sessaoViva()) return ver() // ex. o telemóvel esteve bloqueado: já passou o tempo
      marcarAcao()
      setFaltam(0)
      if (Date.now() - renovada < 60_000) return
      renovada = Date.now()
      renovar = new AbortController()
      fetch('/api/auth/session', { signal: renovar.signal }).catch(() => {}) // renova o cookie da sessão
    }

    ver()
    const acoes = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'touchmove', 'input'] as const
    acoes.forEach(a => window.addEventListener(a, mexeu, { passive: true }))
    window.addEventListener('storage', ver)
    document.addEventListener('visibilitychange', ver)
    const id = setInterval(ver, 1000)
    return () => {
      acoes.forEach(a => window.removeEventListener(a, mexeu))
      window.removeEventListener('storage', ver)
      document.removeEventListener('visibilitychange', ver)
      clearInterval(id)
    }
  }, [publica])

  if (publica || !faltam) return null
  return (
    <div role="alert" className="fixed inset-x-0 bottom-4 z-[100] flex justify-center px-4 pointer-events-none print:hidden">
      <p className="bg-gray-900 text-white font-semibold px-5 py-3 rounded-full shadow-xl">{translations[language].login_leaving.replace('{n}', String(faltam))}</p>
    </div>
  )
}
