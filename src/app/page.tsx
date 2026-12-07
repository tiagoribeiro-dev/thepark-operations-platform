'use client'
import { useEffect, useState } from 'react'
import { signIn, signOut, useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { ArrowLeftIcon, BackspaceIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { pinValido } from '@/lib/pinValido'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import { marcarAcao, sessaoViva } from '@/app/components/SairParado'

type Pessoa = { id: string; nome: string; temPin: boolean }
type Dados = { pin: string; password?: string }

const iniciais = (nome: string) => nome.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()

// A página onde a pessoa estava antes de sair (só endereços deste site)
const destino = () => {
  const c = new URLSearchParams(window.location.search).get('callbackUrl') ?? ''
  return /^\/(?![/\\]|api\/)/.test(c) ? c : '/portal'
}

// Entrada: um quadrado com o nome de cada um; toca-se no nome e escreve-se o PIN.
export default function EntrarPage() {
  const router = useRouter()
  const { status } = useSession()
  const { language } = useLanguage()
  const t = translations[language]
  const [pessoas, setPessoas] = useState<Pessoa[] | 'erro' | null>(null)
  const [quem, setQuem] = useState<Pessoa | null>(null)
  const [erro, setErro] = useState('')
  const [aEntrar, setAEntrar] = useState(false)

  useEffect(() => {
    if (status !== 'authenticated' || aEntrar) return // ao pôr o PIN, quem decide é o entrar()
    // Só passa daqui quem acabou de pôr o PIN: se sobrou um cookie de alguém que já saiu, apaga-o
    if (sessaoViva()) router.replace(destino())
    else signOut({ redirect: false })
  }, [status, aEntrar, router])

  const ler = (): Promise<Pessoa[]> => fetch('/api/entrar', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject()))
  const carregar = () => {
    setPessoas(null)
    ler().then(setPessoas).catch(() => setPessoas('erro'))
  }
  useEffect(carregar, [])

  const escolher = (p: Pessoa | null) => {
    setQuem(p)
    setErro('')
    // Este ecrã pode estar aberto há horas: vê se entretanto a pessoa criou (ou lhe apagaram) o PIN
    if (p) ler().then(l => { setPessoas(l); setQuem(q => q && (l.find(x => x.id === q.id) ?? null)) }).catch(() => {})
  }

  const entrar = async (dados: Dados) => {
    if (!quem) return
    setErro('')
    setAEntrar(true)
    const r = await signIn('credentials', { redirect: false, id: quem.id, ...dados }).catch(() => null)
    if (r?.ok && !r.error) {
      marcarAcao()
      return router.replace(destino())
    }
    setAEntrar(false)
    setErro(
      r?.error === 'DemasiadasTentativas' ? t.login_blocked
      : r?.error === 'PinFraco' ? t.login_pin_weak
      : r?.error !== 'CredentialsSignin' ? t.login_error_generic
      : quem.temPin ? t.login_pin_wrong : t.login_password_wrong,
    )
  }

  if (status !== 'unauthenticated') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-park-50 to-park-100">
        <div className="w-10 h-10 border-4 border-park-200 border-t-park-600 rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-park-50 to-park-100 px-4 py-4 sm:py-8 font-sans">
      <div className="flex justify-end">
        <LanguageSwitcher />
      </div>

      {quem ? (
        <main className="mx-auto mt-4 w-full max-w-sm bg-white p-5 sm:p-8 rounded-2xl shadow-xl border border-gray-200">
          <button type="button" onClick={() => escolher(null)} disabled={aEntrar} className="flex items-center gap-1.5 text-sm font-semibold text-park-700 hover:underline">
            <ArrowLeftIcon className="h-4 w-4" />
            {t.login_back}
          </button>
          <div className="flex flex-col items-center mt-3 mb-5">
            <span aria-hidden className="h-16 w-16 rounded-2xl bg-park-600 text-white text-2xl font-bold flex items-center justify-center">{iniciais(quem.nome)}</span>
            <h1 className="mt-3 text-2xl font-bold text-gray-900 text-center">{quem.nome}</h1>
          </div>
          {quem.temPin
            ? <Teclado t={t} erro={erro} aEntrar={aEntrar} aoEscrever={() => setErro('')} aoVoltar={() => escolher(null)} entrar={entrar} />
            : <PrimeiraVez t={t} erro={erro} aEntrar={aEntrar} entrar={entrar} />}
        </main>
      ) : (
        <main className="mx-auto w-full max-w-5xl">
          <div className="flex flex-col items-center mb-6 sm:mb-8">
            <Image src="/the-park-logo.png" alt="The Park" width={112} height={112} priority className="h-20 w-20 sm:h-28 sm:w-28 rounded-full shadow-md mb-3" />
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 text-center">{t.login_who}</h1>
            <p className="text-gray-600 mt-1">{t.login_pick}</p>
          </div>

          {pessoas === 'erro' ? (
            <div role="alert" className="text-center">
              <p className="text-gray-700">{t.login_no_names}</p>
              <button type="button" onClick={carregar} className="mt-3 px-5 py-2.5 bg-park-600 text-white font-semibold rounded-lg hover:bg-park-700">{t.login_retry}</button>
            </div>
          ) : !pessoas ? (
            <div className="mx-auto w-10 h-10 border-4 border-park-200 border-t-park-600 rounded-full animate-spin" role="status" aria-label={t.loading} />
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {pessoas.map(p => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => escolher(p)}
                    className="group w-full aspect-[4/3] sm:aspect-square flex flex-col items-center justify-center gap-3 p-3 bg-white border-2 border-park-100 rounded-2xl shadow-sm hover:bg-park-600 hover:border-park-600 hover:shadow-xl transition focus:outline-none focus-visible:ring-4 focus-visible:ring-park-400"
                  >
                    <span aria-hidden className="h-12 w-12 sm:h-16 sm:w-16 rounded-2xl bg-park-600 group-hover:bg-white/20 text-white text-lg sm:text-2xl font-bold flex items-center justify-center transition">{iniciais(p.nome)}</span>
                    <span className="font-semibold text-gray-900 group-hover:text-white text-center leading-tight break-words max-w-full">{p.nome}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </main>
      )}
    </div>
  )
}

type T = (typeof translations)['pt'] | (typeof translations)['en']

function Teclado({ t, erro, aEntrar, aoEscrever, aoVoltar, entrar }: { t: T; erro: string; aEntrar: boolean; aoEscrever: () => void; aoVoltar: () => void; entrar: (d: Dados) => Promise<void> }) {
  const [pin, setPin] = useState('')

  const tecla = async (n: string) => {
    if (aEntrar || pin.length === 4) return
    aoEscrever()
    const novo = pin + n
    setPin(novo)
    if (novo.length < 4) return
    await entrar({ pin: novo })
    setPin('')
  }
  const apagar = () => !aEntrar && setPin(p => p.slice(0, -1))

  // Também dá com o teclado do computador
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^\d$/.test(e.key)) tecla(e.key)
      else if (e.key === 'Backspace') apagar()
      else if (e.key === 'Escape' && !aEntrar) aoVoltar()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })

  const botao = 'h-16 rounded-xl text-2xl font-semibold text-gray-900 bg-park-50 border border-park-100 hover:bg-park-100 active:bg-park-200 disabled:opacity-50 select-none touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-park-500'
  return (
    <>
      {/* O erro fica no lugar do texto: se empurrasse as teclas, o toque seguinte acertava noutra */}
      <p role="alert" className={`min-h-[2.5rem] flex items-center justify-center text-center ${erro ? 'text-sm font-semibold text-red-700' : 'text-gray-600'}`}>{erro || t.login_pin}</p>
      <div role="status" aria-label={`${pin.length} / 4`} className="flex justify-center gap-4 mt-3 mb-5">
        {[0, 1, 2, 3].map(i => <span key={i} className={`h-4 w-4 rounded-full border-2 border-park-600 ${i < pin.length ? 'bg-park-600' : ''} ${aEntrar ? 'animate-pulse' : ''}`} />)}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0'].map(n =>
          n ? <button key={n} type="button" disabled={aEntrar} onClick={() => tecla(n)} className={botao}>{n}</button> : <span key="vazio" />,
        )}
        <button type="button" disabled={aEntrar} onClick={apagar} aria-label={t.login_erase} className={`${botao} flex items-center justify-center`}>
          <BackspaceIcon className="h-7 w-7" />
        </button>
      </div>
      <details className="mt-5 text-center text-sm">
        <summary className="inline-block cursor-pointer list-none font-semibold text-park-700 hover:underline">{t.login_forgot}</summary>
        <p className="mt-2 text-gray-600">{t.login_forgot_text}</p>
      </details>
    </>
  )
}

function PrimeiraVez({ t, erro, aEntrar, entrar }: { t: T; erro: string; aEntrar: boolean; entrar: (d: Dados) => Promise<void> }) {
  const [password, setPassword] = useState('')
  const [pin, setPin] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [aviso, setAviso] = useState('')

  const enviar = (e: React.FormEvent) => {
    e.preventDefault()
    const mal = !/^\d{4}$/.test(pin) ? t.login_pin_four : !pinValido(pin) ? t.login_pin_weak : pin !== confirmar ? t.login_pin_diff : ''
    setAviso(mal)
    if (!mal) entrar({ pin, password })
  }

  const campo = 'mt-1 w-full px-4 py-3 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500'
  const campoPin = `${campo} text-center text-2xl tracking-[0.5em]`
  const soNumeros = (por: (v: string) => void) => (e: { target: { value: string } }) => por(e.target.value.replace(/\D/g, '').slice(0, 4))
  return (
    <form onSubmit={enviar} className="space-y-4">
      <p className="text-sm text-gray-700 bg-park-50 border border-park-100 rounded-lg px-3 py-2">{t.login_first}</p>
      {(aviso || erro) && <p role="alert" className="bg-red-50 border border-red-300 text-red-700 px-3 py-2 rounded-lg text-sm text-center">{aviso || erro}</p>}
      <label className="block text-sm font-semibold text-gray-700">
        {t.login_password_now}
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoFocus autoComplete="current-password" className={campo} />
        <span className="block mt-1 text-xs font-normal text-gray-600">{t.login_password_help}</span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">
          {t.login_pin_new}
          <input type="password" inputMode="numeric" value={pin} onChange={soNumeros(setPin)} required autoComplete="off" className={campoPin} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">
          {t.login_pin_confirm}
          <input type="password" inputMode="numeric" value={confirmar} onChange={soNumeros(setConfirmar)} required autoComplete="off" className={campoPin} />
        </label>
      </div>
      <button type="submit" disabled={aEntrar} className="w-full py-3 bg-park-600 text-white font-semibold rounded-lg shadow hover:bg-park-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-park-500 focus:ring-offset-2">
        {aEntrar ? t.login_loading : t.login_create_pin}
      </button>
    </form>
  )
}
