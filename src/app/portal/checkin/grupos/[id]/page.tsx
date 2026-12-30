'use client'
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useParams } from 'next/navigation'
import { ArrowPathIcon, MinusIcon, PlusIcon, TrashIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import Voltar from '@/app/components/Voltar'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import { useLanguage } from '@/context/LanguageContext'
import { translations } from '@/lib/translations'
import { dividir, mover, MAX_GRUPOS, MAX_LUGARES, type Grupo } from '@/lib/crm/gruposCheckin'

type Pessoa = { id: string; nome: string; email?: string; telefone?: string }
type Dados = { nome: string; dia: string; hora: string; total: number; pessoas: Pessoa[] }
type Arrasto = { id: string; x: number; y: number; alvo: string | null }

const redondo = 'h-10 w-10 flex items-center justify-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40'

/** Dividir uma reserva em grupos: arrasta-se cada pessoa com o dedo (ou toca-se na pessoa e depois no grupo). Guarda sozinho. */
export default function PaginaGrupos() {
  const { id } = useParams<{ id: string }>()
  const t = translations[useLanguage().language]
  const [dados, setDados] = useState<Dados | null>(null)
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [aCarregar, setACarregar] = useState(true)
  const [aGuardar, setAGuardar] = useState(0)
  const [erro, setErro] = useState('')
  const [escolhida, setEscolhida] = useState('')
  const [arrasto, setArrasto] = useState<Arrasto | null>(null)
  const inicio = useRef<{ id: string; x: number; y: number } | null>(null)
  const arrastou = useRef(false)
  const dedoY = useRef(0)
  const fila = useRef<Promise<unknown>>(Promise.resolve())

  const carregar = useCallback(async () => {
    setACarregar(true)
    await fila.current // não ler por cima do que ainda se está a guardar
    const j = await fetch(`/api/reservations/${id}/grupos`).then(r => (r.ok ? r.json() : null)).catch(() => null)
    setACarregar(false)
    if (!j) return setErro(t.grupos_erro_ler)
    setDados(j)
    setGrupos(j.grupos)
  }, [id, t])
  useEffect(() => { carregar() }, [carregar])

  // Perto do cimo ou do fundo do ecrã, a página anda sozinha enquanto se arrasta
  const aArrastar = !!arrasto
  useEffect(() => {
    if (!aArrastar) return
    const i = setInterval(() => {
      if (dedoY.current < 80) window.scrollBy(0, -12)
      else if (dedoY.current > window.innerHeight - 80) window.scrollBy(0, 12)
    }, 16)
    return () => clearInterval(i)
  }, [aArrastar])

  const mudar = (novos: Grupo[]) => {
    setGrupos(novos)
    setErro('')
    setAGuardar(n => n + 1)
    // Um de cada vez e pela ordem em que foram feitos
    fila.current = fila.current.then(async () => {
      const r = await fetch(`/api/reservations/${id}/grupos`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grupos: novos }),
      }).catch(() => null)
      setAGuardar(n => n - 1)
      if (!r?.ok) setErro(t.grupos_erro_guardar)
    })
  }
  const por = (pessoa: string, alvo: string) => {
    setEscolhida('')
    const para = alvo === 'sem' ? null : Number(alvo)
    const onde = grupos.findIndex(g => g.pessoas.includes(pessoa))
    if (onde !== (para ?? -1)) mudar(mover(grupos, pessoa, para))
  }

  const zona = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-zona]') as HTMLElement | null)?.dataset.zona ?? null
  const agarrar = (e: PointerEvent, pessoa: string) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    inicio.current = { id: pessoa, x: e.clientX, y: e.clientY }
    arrastou.current = false
  }
  const mexer = (e: PointerEvent) => {
    const i = inicio.current
    if (!i || !e.isPrimary) return
    if (!arrastou.current && Math.hypot(e.clientX - i.x, e.clientY - i.y) < 8) return
    arrastou.current = true
    dedoY.current = e.clientY
    setArrasto({ id: i.id, x: e.clientX, y: e.clientY, alvo: zona(e) })
  }
  const largar = (e: PointerEvent, valeu: boolean) => {
    if (!e.isPrimary) return
    const alvo = valeu && arrastou.current && inicio.current ? zona(e) : null
    if (alvo !== null) por(inicio.current!.id, alvo)
    inicio.current = null
    setArrasto(null)
  }

  const pessoa = (p: Pessoa) => (
    <li key={p.id}>
      <button
        type="button" aria-pressed={escolhida === p.id}
        onPointerDown={e => agarrar(e, p.id)} onPointerMove={mexer} onPointerUp={e => largar(e, true)} onPointerCancel={e => largar(e, false)}
        onClick={() => { if (!arrastou.current) setEscolhida(escolhida === p.id ? '' : p.id); arrastou.current = false }}
        className={`w-full touch-none select-none cursor-grab text-left bg-white rounded-xl border p-3 shadow-sm ${escolhida === p.id ? 'border-park-600 ring-2 ring-park-500' : 'border-gray-200'} ${arrasto?.id === p.id ? 'opacity-40' : ''}`}
      >
        <span className="block font-semibold text-gray-900">{p.nome || '—'}</span>
        {p.email && <span className="block text-xs text-gray-500 break-all">{p.email}</span>}
        {p.telefone && <span className="block text-xs text-gray-500">{p.telefone}</span>}
      </button>
    </li>
  )
  const moldura = (alvo: string) => `rounded-2xl border-2 p-2.5 sm:p-4 ${arrasto?.alvo === alvo ? 'border-park-600 bg-park-100' : 'border-dashed border-gray-300 bg-white/70'}`
  const porAqui = (alvo: string) => escolhida && (
    <button type="button" onClick={() => por(escolhida, alvo)} className="mt-3 w-full py-3 rounded-xl bg-park-600 text-white font-bold hover:bg-park-700">{t.grupos_por_aqui}</button>
  )

  const comGrupo = new Set(grupos.flatMap(g => g.pessoas))
  const semGrupo = dados?.pessoas.filter(p => !comGrupo.has(p.id)) ?? []
  const porId = new Map(dados?.pessoas.map(p => [p.id, p]))
  const lugares = grupos.reduce((s, g) => s + g.lugares, 0)
  const aLevar = arrasto && porId.get(arrasto.id)

  return (
    <div className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-wrap items-center gap-3 mb-6">
          <Voltar className="p-2 text-park-700" />
          <div className="mr-auto min-w-0">
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><UserGroupIcon className="h-7 w-7 text-park-600" />{t.grupos_titulo}</h1>
            {dados && <p className="text-sm text-gray-500">{[dados.nome, dados.dia.split('-').reverse().join('/'), dados.hora].filter(Boolean).join(' · ')}</p>}
          </div>
          {grupos.length > 0 && !erro && <span role="status" className="text-sm text-gray-500">{aGuardar ? t.grupos_a_guardar : t.grupos_guardado}</span>}
          <button type="button" onClick={carregar} disabled={aCarregar} className="flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            <ArrowPathIcon className={`h-4 w-4 ${aCarregar ? 'animate-spin' : ''}`} />{t.grupos_atualizar}
          </button>
          <LanguageSwitcher />
        </header>

        {erro && (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800 flex flex-wrap items-center gap-3">
            {erro}
            <button type="button" onClick={() => (dados ? mudar(grupos) : (setErro(''), carregar()))} className="font-bold underline">{t.grupos_tentar}</button>
          </p>
        )}

        {dados && grupos.length === 0 && (
          <section className="bg-white rounded-2xl shadow border border-gray-100 p-6 text-center mb-4">
            <h2 className="text-lg font-bold text-gray-900">{t.grupos_quantos.replace('{n}', String(dados.total))}</h2>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {[2, 3, 4, 5].map(n => (
                <button key={n} type="button" onClick={() => mudar(dividir(dados.total, n))} className="min-w-[96px] px-5 py-4 rounded-xl bg-park-amarelo text-park-navy font-extrabold shadow hover:brightness-95">
                  <span className="block text-2xl">{n}</span>
                  <span className="block text-xs font-semibold">{dividir(dados.total, n).map(g => g.lugares).join(' + ')}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-sm text-gray-500">{t.grupos_depois}</p>
          </section>
        )}

        {dados && (
          <div className={`grid gap-3 sm:gap-4 items-start lg:grid-cols-3 ${grupos.length ? 'grid-cols-2' : ''}`}>
            <section data-zona="sem" className={moldura('sem')}>
              <h2 className="font-bold text-gray-900 mb-3">{t.grupos_sem} ({semGrupo.length})</h2>
              {semGrupo.length ? <ul className="space-y-2">{semGrupo.map(pessoa)}</ul>
                : <p className="text-sm text-gray-500 py-3 text-center">{dados.pessoas.length ? t.grupos_todos : t.checkin_staff_no_enrolled}</p>}
              {comGrupo.has(escolhida) && porAqui('sem')}
              <p className="mt-3 text-xs text-gray-500">{t.grupos_registadas.replace('{n}', String(dados.pessoas.length)).replace('{t}', String(dados.total))}</p>
            </section>

            {grupos.length > 0 && (
              <div className="lg:col-span-2">
                <p className="text-sm text-gray-500 mb-3">{t.grupos_ajuda}</p>
                <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
                  {grupos.map((g, i) => {
                    const mais = (n: number) => mudar(grupos.map((x, j) => (j === i ? { ...x, lugares: x.lugares + n } : x)))
                    const nome = `${t.grupos_grupo} ${i + 1}`
                    return (
                      <section key={i} data-zona={i} className={moldura(String(i))}>
                        <div className="flex flex-wrap items-center gap-1 mb-3">
                          <h2 className="font-bold text-gray-900 mr-auto w-full sm:w-auto">{nome}
                            <span className={`ml-2 text-sm px-2 py-0.5 rounded-full ${g.pessoas.length > g.lugares ? 'bg-red-100 text-red-800' : 'bg-park-100 text-park-800'}`}>{g.pessoas.length} / {g.lugares}</span>
                          </h2>
                          <button type="button" onClick={() => mais(-1)} disabled={g.lugares <= 1} aria-label={`${nome}: ${t.grupos_menos}`} className={redondo}><MinusIcon className="h-5 w-5" /></button>
                          <button type="button" onClick={() => mais(1)} disabled={g.lugares >= MAX_LUGARES} aria-label={`${nome}: ${t.grupos_mais}`} className={redondo}><PlusIcon className="h-5 w-5" /></button>
                          <button type="button" onClick={() => mudar(grupos.filter((_, j) => j !== i))} aria-label={`${nome}: ${t.grupos_tirar}`} title={t.grupos_tirar} className="h-10 w-10 flex items-center justify-center rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50"><TrashIcon className="h-5 w-5" /></button>
                        </div>
                        {g.pessoas.length ? <ul className="space-y-2">{g.pessoas.map(p => porId.get(p)).filter((p): p is Pessoa => !!p).map(pessoa)}</ul>
                          : <p className="text-sm text-gray-400 py-6 text-center">{t.grupos_vazio}</p>}
                        {!g.pessoas.includes(escolhida) && porAqui(String(i))}
                      </section>
                    )
                  })}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <button type="button" disabled={grupos.length >= MAX_GRUPOS} onClick={() => mudar([...grupos, { lugares: Math.max(1, dados.total - lugares), pessoas: [] }])} className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-park-600 text-park-700 font-semibold hover:bg-park-50 disabled:opacity-50">
                    <PlusIcon className="h-5 w-5" />{t.grupos_novo}
                  </button>
                  <p className={`text-sm ${lugares === dados.total ? 'text-gray-500' : 'text-red-700 font-semibold'}`}>{t.grupos_soma.replace('{n}', String(lugares)).replace('{t}', String(dados.total))}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {arrasto && aLevar && (
        <div className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 bg-white rounded-xl border-2 border-park-600 px-4 py-3 font-semibold text-gray-900 shadow-2xl" style={{ left: arrasto.x, top: arrasto.y }}>{aLevar.nome || '—'}</div>
      )}
    </div>
  )
}
