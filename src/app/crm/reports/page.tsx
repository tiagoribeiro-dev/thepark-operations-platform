'use client'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useLanguage } from '@/context/LanguageContext'
import { normalizarRole } from '@/lib/permissoes'
import type { Bloco, Relatorio } from '@/lib/crm/relatorios'
import { euros } from '@/app/bookings/textos'
import { Barras, Cartao, Colunas, Numero, Tabela, num } from '../Graficos'
import { useTextosDados } from '../textosDados'

type Guardado = Relatorio & { _id: string; pedido: string; createdAt: string }
type Resumo = Pick<Guardado, '_id' | 'titulo' | 'pedido' | 'createdAt'>

const FORMATOS = { numero: (n: number) => num(n, 1), euros: (n: number) => euros(Math.round(n * 100)), percentagem: (n: number) => `${num(n, 1)}%` }

function Peca({ b }: { b: Bloco }) {
  if (b.tipo === 'numeros') {
    return <div className="lg:col-span-2 grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">{b.itens.map((x, i) => <Numero key={i} titulo={x.titulo} valor={x.valor} nota={x.nota || undefined} />)}</div>
  }
  if (b.tipo === 'texto') {
    return <Cartao titulo={b.titulo} className="lg:col-span-2"><p className="max-w-prose whitespace-pre-line text-gray-700">{b.texto}</p></Cartao>
  }
  if (b.tipo === 'tabela') return <Cartao titulo={b.titulo} className="lg:col-span-2"><Tabela excel={b.titulo} cabecas={b.cabecas} linhas={b.linhas} /></Cartao>
  const formato = FORMATOS[b.unidade]
  const series = b.series.slice(0, 2)
  const dados = b.dados.map(d => ({ nome: d.nome, valores: d.valores.slice(0, 2) }))
  return (
    <Cartao titulo={b.titulo}>
      {dados.some(d => d.valores.some(v => v < 0))
        ? <Tabela excel={b.titulo} cabecas={['', ...series]} linhas={dados.map(d => [d.nome, ...d.valores.map(formato)])} />
        : b.forma === 'colunas'
          ? <Colunas series={series} dados={dados} formato={formato} />
          : <Barras dados={dados.map(d => ({ nome: d.nome, valor: d.valores[0] ?? 0 }))} formato={formato} />}
    </Cartao>
  )
}

// A pessoa escreve o que quer saber e a IA faz o relatório.
export default function Relatorios() {
  const t = useTextosDados()
  const { language } = useLanguage()
  const admin = normalizarRole(useSession().data?.user?.role) === 'admin'
  const [ligada, setLigada] = useState(true)
  const [lista, setLista] = useState<Resumo[]>([])
  const [pedido, setPedido] = useState('')
  const [aberto, setAberto] = useState<Guardado | null>(null)
  const [aFazer, setAFazer] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    fetch('/api/crm/relatorios').then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => { setLigada(j.ligada); setLista(j.relatorios) }).catch(() => setErro('carregar'))
  }, [])

  const abrir = async (id: string) => {
    const r = await fetch(`/api/crm/relatorios?id=${id}`).catch(() => null)
    if (!r?.ok) return setErro('carregar')
    setErro('')
    setAberto(await r.json())
  }
  const fazer = async (e: React.FormEvent) => {
    e.preventDefault()
    setAFazer(true)
    setErro('')
    try {
      const r = await fetch('/api/crm/relatorios', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedido, lingua: language }) })
      const j = await r.json()
      if (!r.ok) return setErro(j.error)
      setAberto(j)
      setLista(l => [j, ...l])
      setPedido('')
    } catch {
      setErro('falhou')
    } finally {
      setAFazer(false)
    }
  }
  const quando = (d: string) => new Date(d).toLocaleString(language === 'en' ? 'en-GB' : 'pt-PT', { dateStyle: 'short', timeStyle: 'short' })

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem] gap-4 items-start">
      <div className="space-y-4 min-w-0">
        <form onSubmit={fazer} className="bg-white rounded-lg border border-gray-200 p-4 space-y-3 print:hidden">
          <div>
            <h1 className="text-xl font-bold text-gray-900">{t.ia_titulo}</h1>
            <p className="text-sm text-gray-500">{t.ia_desc}</p>
          </div>
          {!ligada && <p className="rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2 text-sm">{t.ia_erros.desligada}</p>}
          <textarea value={pedido} onChange={e => setPedido(e.target.value)} rows={3} maxLength={2000} placeholder={t.ia_exemplo} aria-label={t.ia_titulo} disabled={aFazer}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-park-500 disabled:bg-gray-50" />
          <div className="flex flex-wrap items-center gap-2">
            {(admin ? t.ia_sugestoes_admin : t.ia_sugestoes).map(s => (
              <button key={s} type="button" onClick={() => setPedido(s)} disabled={aFazer} className="px-3 py-1 text-sm text-left rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40">{s}</button>
            ))}
            <button type="submit" disabled={!ligada || aFazer || pedido.trim().length < 5} className="ml-auto px-5 py-2 rounded-md bg-park-600 text-white font-medium hover:bg-park-700 disabled:opacity-40">{t.ia_fazer}</button>
          </div>
          <div aria-live="polite">
            {aFazer && <p className="rounded-md bg-park-50 text-park-800 px-4 py-2 text-sm animate-pulse">{t.ia_a_fazer}</p>}
            {erro && <p role="alert" className="rounded-md bg-red-50 text-red-800 px-4 py-2 text-sm">{t.ia_erros[erro] ?? t.ia_erros.falhou}</p>}
          </div>
        </form>

        {aberto && (
          <article className="space-y-4 [print-color-adjust:exact]">
            <header className="bg-white rounded-lg border border-gray-200 p-4 space-y-2">
              <div className="flex flex-wrap items-start gap-3">
                <h2 className="text-2xl font-bold text-gray-900 mr-auto">{aberto.titulo}</h2>
                <button type="button" onClick={() => window.print()} className="px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 print:hidden">{t.ia_imprimir}</button>
              </div>
              <p className="max-w-prose whitespace-pre-line text-lg text-gray-800">{aberto.resumo}</p>
              <p className="text-xs text-gray-500">{quando(aberto.createdAt)} · {t.ia_pedido}: {aberto.pedido}</p>
              <p className="text-xs text-gray-500">{t.ia_aviso}</p>
            </header>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:break-inside-avoid">{aberto.blocos.map((b, i) => <Peca key={i} b={b} />)}</div>
          </article>
        )}
      </div>

      <aside className="bg-white rounded-lg border border-gray-200 p-4 print:hidden">
        <h2 className="font-semibold text-gray-900">{t.ia_meus}</h2>
        {lista.length === 0 ? <p className="mt-2 text-sm text-gray-400">{t.ia_nenhum}</p> : (
          <ul className="mt-2 divide-y divide-gray-100">
            {lista.map(r => (
              <li key={r._id}>
                <button type="button" onClick={() => abrir(r._id)} title={r.pedido} aria-current={aberto?._id === r._id} className={`w-full py-2 px-2 text-left text-sm rounded hover:bg-gray-50 ${aberto?._id === r._id ? 'bg-park-50' : ''}`}>
                  <span className="block text-gray-900">{r.titulo}</span>
                  <span className="text-xs text-gray-500">{quando(r.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  )
}
