'use client'
import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'
import { useSession } from 'next-auth/react'
import { ArrowLeftIcon, ArrowRightIcon, ExclamationTriangleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import Voltar from '@/app/components/Voltar'
import BotaoSair from '@/app/components/BotaoSair'
import { podeVer } from '@/lib/permissoes'
import { CAPITULOS, procurar, type Tema } from './capitulos'
import MEDIDAS from './imagens.json'

// **Nome do botão** fica a negrito
const texto = (s: string) => s.split('**').map((x, i) => (i % 2 ? <b key={i} className="font-semibold text-gray-900">{x}</b> : x))

// Manual do Office para a equipa. O capítulo aberto fica no endereço (#vender ou #vender-fatura): serve o "voltar" e os botões Ajuda.
export default function Manual() {
  const { data, status } = useSession()
  const role = data?.user?.role
  const permissoes = data?.user?.permissions
  const [aberto, setAberto] = useState('')
  const [busca, setBusca] = useState('')
  const [regrasNovas, setRegrasNovas] = useState(false)

  useEffect(() => { fetch('/api/crm/codigos/opcoes').then(r => (r.ok ? r.json() : null)).then(o => setRegrasNovas(!!o?.vouchers)).catch(() => {}) }, [])
  useEffect(() => {
    const ler = () => { setAberto(window.location.hash.slice(1)); setBusca('') }
    ler()
    window.addEventListener('hashchange', ler)
    return () => window.removeEventListener('hashchange', ler)
  }, [])

  // Cada pessoa só vê o que pode abrir no Office
  const capitulos = useMemo(
    () => CAPITULOS
      .map(c => ({ ...c, temas: c.temas.filter(t => { const q = t.precisa ?? c.precisa; return !q || podeVer(role, permissoes, q) }).map(t => (regrasNovas ? { ...t, ...t.novo } : t)) }))
      .filter(c => c.temas.length),
    [role, permissoes, regrasNovas],
  )
  const n = capitulos.findIndex(c => c.id === aberto || c.temas.some(t => t.id === aberto))
  const cap = capitulos[n]
  const achados = useMemo(() => procurar(capitulos, busca), [capitulos, busca])
  const aProcurar = !!busca.trim()

  const pronto = status === 'authenticated'
  useEffect(() => {
    if (!pronto || aProcurar) return
    if (cap && aberto !== cap.id) document.getElementById(aberto)?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pronto, aberto, cap?.id, aProcurar]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!pronto) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-park-50 via-white to-park-100">
        <div className="w-10 h-10 border-4 border-park-200 border-t-park-600 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-park-50 via-white to-park-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-2 sm:gap-3">
          <Voltar className="p-1 text-white/80 hover:text-white" />
          <Link href="/portal" title="Portal" className="shrink-0">
            <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
          </Link>
          <a href="#" onClick={() => setBusca('')} className="text-lg font-bold tracking-tight hidden sm:block">Manual</a>
          <label className="flex-1 max-w-xl mx-auto flex items-center gap-2 bg-white text-gray-800 rounded-full px-4 py-2 focus-within:ring-2 focus-within:ring-park-200">
            <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-gray-500" />
            <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Procurar: fatura, cancelar..." aria-label="Procurar no manual" className="w-full min-w-0 bg-transparent focus:outline-none" />
          </label>
          <BotaoSair className="border border-white/60 hover:bg-white/10" />
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6">
        {aProcurar ? (
          <section className="max-w-3xl mx-auto space-y-3">
            <h1 className="text-xl font-bold text-gray-900">{achados.length ? `Encontrado para "${busca.trim()}"` : `Nada encontrado para "${busca.trim()}"`}</h1>
            {!achados.length && <p className="text-gray-600">Experimente outra palavra, ou veja os <a href="#" onClick={() => setBusca('')} className="font-semibold text-park-700 underline">capítulos todos</a>.</p>}
            {achados.map(({ capitulo, tema }) => (
              <a key={tema.id} href={`#${tema.id}`} onClick={() => setBusca('')} className="flex items-center gap-3 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:border-park-400">
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-gray-900">{tema.titulo}</span>
                  <span className="block text-sm text-gray-500">{capitulo.titulo}</span>
                </span>
                <ArrowRightIcon className="h-5 w-5 shrink-0 text-park-600" />
              </a>
            ))}
          </section>
        ) : !cap ? (
          <>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Manual do Office</h1>
            <p className="text-gray-600 mt-1 mb-6">Escolha um capítulo ou escreva em cima o que procura. As pessoas e os valores das imagens são inventados.</p>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {capitulos.map((c, i) => (
                <li key={c.id} className="bg-white rounded-2xl border-2 border-park-600 shadow-sm p-5">
                  <a href={`#${c.id}`} className="flex items-center gap-3 group">
                    <span className="h-10 w-10 shrink-0 rounded-xl bg-park-600 text-white font-bold flex items-center justify-center">{i + 1}</span>
                    <span className="text-lg font-bold text-gray-900 group-hover:text-park-700">{c.titulo}</span>
                  </a>
                  <ul className="mt-3 text-sm">
                    {c.temas.map(t => <li key={t.id}><a href={`#${t.id}`} className="block py-1.5 text-gray-600 hover:text-park-700 hover:underline">{t.titulo}</a></li>)}
                  </ul>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] gap-8 items-start">
            <nav aria-label="Capítulos" className="hidden lg:block sticky top-24 text-sm space-y-1">
              {capitulos.map((c, i) => (
                <div key={c.id}>
                  <a href={`#${c.id}`} aria-current={c === cap ? 'page' : undefined} className={`block px-3 py-2 rounded-lg ${c === cap ? 'bg-park-600 text-white font-semibold' : 'text-gray-700 hover:bg-park-100'}`}>{i + 1}. {c.titulo}</a>
                  {c === cap && <ul className="my-1 ml-3 border-l-2 border-park-200">{c.temas.map(t => <li key={t.id}><a href={`#${t.id}`} className={`block pl-3 py-1 ${aberto === t.id ? 'text-park-800 font-semibold' : 'text-gray-600 hover:text-park-700'}`}>{t.titulo}</a></li>)}</ul>}
                </div>
              ))}
            </nav>
            <div className="space-y-5 min-w-0">
              <div>
                <a href="#" className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-park-700 hover:underline"><ArrowLeftIcon className="h-4 w-4" />Todos os capítulos</a>
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mt-1">{n + 1}. {cap.titulo}</h1>
                <ul className="lg:hidden flex flex-wrap gap-2 mt-3">
                  {cap.temas.map(t => <li key={t.id}><a href={`#${t.id}`} className="block px-3 py-2 text-sm rounded-full bg-white border border-park-200 text-park-800">{t.titulo}</a></li>)}
                </ul>
              </div>
              {cap.temas.map(t => <Parte key={t.id} tema={t} />)}
              <div className="flex justify-between gap-3">
                {[n - 1, n + 1].map((i, lado) => capitulos[i]
                  ? <a key={lado} href={`#${capitulos[i].id}`} className="flex items-center gap-2 px-4 py-3 rounded-xl bg-white border border-park-200 text-park-800 font-semibold hover:border-park-500">{!lado && <ArrowLeftIcon className="h-4 w-4 shrink-0" />}{capitulos[i].titulo}{!!lado && <ArrowRightIcon className="h-4 w-4 shrink-0" />}</a>
                  : <span key={lado} />)}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function Parte({ tema }: { tema: Tema }) {
  return (
    <section id={tema.id} className="scroll-mt-20 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 space-y-4 text-gray-700">
      <h2 className="text-xl font-bold text-gray-900">{tema.titulo}</h2>
      {tema.intro && <p>{texto(tema.intro)}</p>}
      {tema.passos && (
        <ol className="space-y-2.5">
          {tema.passos.map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="h-7 w-7 shrink-0 rounded-full bg-red-600 text-white text-sm font-bold flex items-center justify-center">{i + 1}</span>
              <span className="pt-0.5">{texto(p)}</span>
            </li>
          ))}
        </ol>
      )}
      {tema.imagens?.map(([nome, legenda]) => {
        const [w, h] = (MEDIDAS as unknown as Record<string, [number, number]>)[nome]
        return (
          <figure key={nome}>
            {/* Carregar na imagem abre-a grande (no telemóvel dá para aproximar) */}
            <a href={`/manual/${nome}.webp`} target="_blank" rel="noopener" className="block mx-auto" style={{ maxWidth: w / 1.5 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/manual/${nome}.webp`} alt={legenda} width={w} height={h} loading="lazy" className="w-full h-auto rounded-xl border border-gray-200 shadow-sm" />
            </a>
            <figcaption className="text-sm text-gray-500 mt-2 text-center">{legenda}</figcaption>
          </figure>
        )
      })}
      {tema.tabela && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-600 border-b border-gray-200">{tema.tabela[0].map((c, i) => <th key={i} className="py-2 pr-4 font-semibold">{c}</th>)}</tr></thead>
            <tbody>{tema.tabela.slice(1).map((l, i) => <tr key={i} className="border-b border-gray-100 align-top">{l.map((c, j) => <td key={j} className="py-2 pr-4">{texto(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      {tema.pontos && <ul className="space-y-2 list-disc pl-5 marker:text-park-600">{tema.pontos.map((p, i) => <li key={i}>{texto(p)}</li>)}</ul>}
      {tema.avisos?.map((a, i) => (
        <p key={i} className="flex gap-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3"><ExclamationTriangleIcon className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" /><span>{texto(a)}</span></p>
      ))}
    </section>
  )
}
