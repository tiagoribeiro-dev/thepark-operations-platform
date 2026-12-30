'use client'
import Link from '@/app/components/LinkLista'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ArrowPathIcon, CameraIcon, ExclamationTriangleIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { eGestor } from '@/lib/permissoes'
import { useTextosBooking, hojeISO } from './textos'

type Reserva = { id: string; numero: string; nome: string }
type Ocorrencia = {
  _id: string; texto: string; fotoTipo?: string; createdAt: string
  reserva?: Reserva; criadoPor?: { nome?: string }; resolvida?: { por?: { nome?: string }; em?: string }
}

/** A foto vai reduzida (no máximo 1600 px, JPEG): as do telemóvel têm vários MB. Se o browser não a ler, vai como está e o servidor diz se serve. */
async function reduzir(f: File): Promise<Blob> {
  const img = await createImageBitmap(f).catch(() => null)
  if (!img) return f
  const k = Math.min(1, 1600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(b => r(b ?? f), 'image/jpeg', 0.8))
}

// Botão pequeno com o número das que estão por resolver; abre o registo e a lista.
// Sem `reserva`: no topo das Reservas (todas). Com `reserva`: na página de uma reserva (já ligada a ela).
export default function Ocorrencias({ reserva }: { reserva?: Reserva }) {
  const t = useTextosBooking()
  const { language } = useLanguage()
  const local = language === 'en' ? 'en-GB' : 'pt-PT'
  const gestor = eGestor(useSession().data?.user?.role)
  const pathname = usePathname()
  const caixa = useRef<HTMLDivElement>(null)
  const [aberto, setAberto] = useState(false)
  const [resolvidas, setResolvidas] = useState(false)
  const [lista, setLista] = useState<Ocorrencia[]>([])
  const [nAbertas, setNAbertas] = useState(0)
  const [hoje, setHoje] = useState<{ _id: string; numero: string; hora: string; nomeCliente: string }[]>([])
  const [texto, setTexto] = useState('')
  const [reservaId, setReservaId] = useState('')
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [aGuardar, setAGuardar] = useState(false)
  const [aMudar, setAMudar] = useState('')
  const [erro, setErro] = useState('')
  const rid = reserva?.id ?? '' // o objeto muda a cada render da página da reserva; o id não

  const carregar = useCallback(async () => {
    const q = rid ? `?reserva=${rid}` : resolvidas ? '?resolvidas=1' : ''
    const r = await fetch(`/api/crm/ocorrencias${q}`).catch(() => null)
    if (!r?.ok) return
    const j = await r.json()
    setLista(j.ocorrencias)
    setNAbertas(rid ? j.ocorrencias.filter((o: Ocorrencia) => !o.resolvida?.em).length : j.abertas)
  }, [rid, resolvidas])
  // O número fica sempre à vista e atualiza ao mudar de página e ao voltar ao separador
  useEffect(() => { carregar() }, [carregar, pathname])
  useEffect(() => {
    window.addEventListener('focus', carregar)
    return () => window.removeEventListener('focus', carregar)
  }, [carregar])
  useEffect(() => {
    if (!aberto || rid) return
    const d = hojeISO()
    fetch(`/api/crm/bookings?${new URLSearchParams({ de: d, ate: d, todas: '1' })}`).then(r => (r.ok ? r.json() : { bookings: [] })).then(j => setHoje(j.bookings ?? [])).catch(() => {})
  }, [aberto, rid])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url) }, [foto])

  const escolherFoto = async (f?: File) => {
    if (!f) return
    const blob = await reduzir(f)
    setFoto({ blob, url: URL.createObjectURL(blob) })
  }

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!texto.trim()) return
    setAGuardar(true)
    setErro('')
    const corpo = new FormData()
    corpo.append('texto', texto.trim())
    corpo.append('reservaId', reserva?.id ?? reservaId)
    if (foto) corpo.append('foto', foto.blob, 'foto.jpg')
    const r = await fetch('/api/crm/ocorrencias', { method: 'POST', body: corpo }).catch(() => null)
    setAGuardar(false)
    if (!r?.ok) return setErro(r && [400, 413].includes(r.status) && foto && (await r.json().catch(() => ({})))?.error?.startsWith('foto') ? t.oc_foto_erro : t.oc_erro)
    setTexto('')
    setReservaId('')
    setFoto(null)
    if (resolvidas) setResolvidas(false)
    else await carregar()
  }

  const mudar = async (o: Ocorrencia) => {
    setAMudar(o._id)
    await fetch(`/api/crm/ocorrencias/${o._id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resolvida: !o.resolvida?.em }) }).catch(() => null)
    await carregar()
    setAMudar('')
  }

  const apagar = async (o: Ocorrencia) => {
    if (!confirm(t.oc_confirmar_apagar)) return
    setAMudar(o._id)
    await fetch(`/api/crm/ocorrencias/${o._id}`, { method: 'DELETE' }).catch(() => null)
    await carregar()
    setAMudar('')
  }

  const quando = (d: string) => new Date(d).toLocaleString(local, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const campo = 'w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500'
  const botao = reserva
    ? `flex items-center gap-1 px-3 py-1.5 text-sm rounded-full border ${nAbertas ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-gray-200 hover:bg-gray-50'}`
    : 'flex items-center gap-1.5 border border-white/60 text-sm px-3 py-2 rounded-full hover:bg-white/10'
  const vazio = reserva ? t.oc_nenhuma_reserva : resolvidas ? t.oc_nenhuma_resolvida : t.oc_nenhuma

  return (
    <div ref={caixa} className="relative">
      <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto} aria-label={`${t.oc_titulo}: ${nAbertas} ${t.oc_abertas.toLowerCase()}`} title={t.oc_titulo} className={botao}>
        <ExclamationTriangleIcon className="h-4 w-4" />
        <span className={reserva ? '' : 'hidden lg:inline'}>{reserva ? t.oc_nova : t.oc_titulo}</span>
        {nAbertas > 0 && <span className="min-w-[1.25rem] px-1 rounded-full bg-amber-400 text-gray-900 text-xs font-bold leading-5 text-center">{nAbertas}</span>}
      </button>

      {aberto && (
        <div role="dialog" aria-label={t.oc_titulo} className="fixed inset-x-3 top-16 z-50 sm:left-auto sm:w-[26rem] lg:absolute lg:right-0 lg:top-full lg:mt-2 max-h-[80vh] overflow-auto rounded-xl bg-white text-gray-900 shadow-xl border border-gray-200 p-3 space-y-3 text-left">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{reserva ? `${t.oc_titulo} · ${reserva.numero}` : t.oc_titulo}</p>
            <button type="button" onClick={() => setAberto(false)} aria-label={t.oc_fechar} className="p-1 rounded text-gray-400 hover:text-gray-700"><XMarkIcon className="h-5 w-5" /></button>
          </div>

          <form onSubmit={guardar} className="space-y-2">
            <textarea value={texto} onChange={e => setTexto(e.target.value)} required maxLength={2000} rows={3} placeholder={t.oc_placeholder} aria-label={t.oc_nova} className={campo} />
            {!reserva && (
              <select value={reservaId} onChange={e => setReservaId(e.target.value)} aria-label={t.oc_reserva} className={campo}>
                <option value="">{t.oc_reserva}: {t.oc_sem_reserva}</option>
                {hoje.map(b => <option key={b._id} value={b._id}>{b.hora} · {b.numero} · {b.nomeCliente}</option>)}
              </select>
            )}
            <div className="flex items-center gap-2">
              {foto ? (
                <span className="flex items-center gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={foto.url} alt={t.oc_foto_alt} className="h-10 w-10 rounded object-cover" />
                  <button type="button" onClick={() => setFoto(null)} aria-label={t.oc_tirar_foto} className="p-1 text-gray-400 hover:text-red-700"><XMarkIcon className="h-4 w-4" /></button>
                </span>
              ) : (
                <label className="flex items-center gap-1.5 px-3 py-1.5 text-sm border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50 focus-within:ring-2 focus-within:ring-park-500">
                  <CameraIcon className="h-4 w-4" />{t.oc_foto}
                  <input type="file" accept="image/*" className="sr-only" onChange={e => { escolherFoto(e.target.files?.[0]); e.target.value = '' }} />
                </label>
              )}
              <button type="submit" disabled={aGuardar || !texto.trim()} className="ml-auto flex items-center gap-1.5 px-4 py-1.5 text-sm bg-park-600 text-white rounded-md hover:bg-park-700 disabled:opacity-50">
                {aGuardar && <ArrowPathIcon className="h-4 w-4 animate-spin" />}{aGuardar ? t.oc_a_guardar : t.oc_guardar}
              </button>
            </div>
            {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
          </form>

          <div className="border-t border-gray-100 pt-2">
            <div className="flex items-center justify-between text-sm">
              <p className="font-semibold text-gray-700">{reserva ? '' : resolvidas ? t.oc_resolvidas : `${t.oc_abertas} (${nAbertas})`}</p>
              {!reserva && <button type="button" onClick={() => setResolvidas(r => !r)} className="text-park-700 hover:underline">{resolvidas ? t.oc_ver_abertas : t.oc_ver_resolvidas}</button>}
            </div>
            <ul className="divide-y divide-gray-100">
              {lista.map(o => (
                <li key={o._id} className="flex gap-2 py-2">
                  {o.fotoTipo && (
                    <a href={`/api/crm/ocorrencias/${o._id}/foto`} target="_blank" rel="noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/crm/ocorrencias/${o._id}/foto`} alt={t.oc_foto_alt} loading="lazy" className="h-12 w-12 rounded object-cover" />
                    </a>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm whitespace-pre-wrap break-words ${o.resolvida?.em ? 'text-gray-500' : ''}`}>{o.texto}</p>
                    <p className="text-xs text-gray-500">
                      {o.criadoPor?.nome} · {quando(o.createdAt)}
                      {!reserva && o.reserva?.id && <> · <Link href={`/bookings/${o.reserva.id}`} className="text-park-700 hover:underline">{o.reserva.numero} {o.reserva.nome}</Link></>}
                    </p>
                    {o.resolvida?.em && <p className="text-xs text-green-700">{t.oc_resolvida_por.replace('{nome}', o.resolvida.por?.nome ?? '').replace('{quando}', quando(o.resolvida.em))}</p>}
                  </div>
                  <div className="flex shrink-0 items-start gap-1">
                    <button type="button" onClick={() => mudar(o)} disabled={aMudar === o._id} className="flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-gray-300 hover:bg-gray-50 disabled:opacity-50">
                      {aMudar === o._id && <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />}{o.resolvida?.em ? t.oc_reabrir : t.oc_resolver}
                    </button>
                    {gestor && <button type="button" onClick={() => apagar(o)} disabled={aMudar === o._id} aria-label={t.oc_apagar} title={t.oc_apagar} className="p-1 text-gray-300 hover:text-red-600 disabled:opacity-50"><TrashIcon className="h-4 w-4" /></button>}
                  </div>
                </li>
              ))}
              {!lista.length && <li className="py-3 text-sm text-gray-500">{vazio}</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
