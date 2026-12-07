'use client'
import { useState, type FormEvent } from 'react'
import { useTextosBooking } from '../textos'
import type { Produto } from './Descontos'

const campo = 'px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
const JSON_ = { 'Content-Type': 'application/json' }

/** Escrever o nome de uma categoria: para criar uma (sem "de") ou para mudar o nome a uma que já existe. */
export function NomeCategoria({ de, aoGuardar, aoCancelar }: { de?: string; aoGuardar: (nome: string) => void; aoCancelar?: () => void }) {
  const t = useTextosBooking()
  const [nome, setNome] = useState(de ?? '')
  const [erro, setErro] = useState('')
  const [aGuardar, setAGuardar] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    // Nem com o nome de uma das que vêm com a aplicação
    if (Object.values(t.categorias).some(c => c.localeCompare(nome.trim(), 'pt', { sensitivity: 'base' }) === 0)) return setErro(t.cat_existe)
    setErro('')
    setAGuardar(true)
    const r = await fetch('/api/crm/categorias', { method: de ? 'PATCH' : 'POST', headers: JSON_, body: JSON.stringify(de ? { de, para: nome } : { nome }) }).catch(() => null)
    setAGuardar(false)
    if (!r?.ok) return setErro(r?.status === 409 ? t.cat_existe : t.erro)
    setNome('')
    aoGuardar((await r.json()).nome)
  }

  return (
    <form onSubmit={guardar} className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <input required autoFocus={!!aoCancelar} value={nome} onChange={e => setNome(e.target.value)} maxLength={40} placeholder={t.cat_nome} aria-label={t.cat_nome} className={`${campo} flex-1 min-w-[10rem]`} />
        <button disabled={aGuardar || !nome.trim()} className="px-4 py-2 text-sm font-semibold bg-park-600 text-white rounded-lg hover:bg-park-700 disabled:opacity-40">{de ? t.guardar : t.cat_criar}</button>
        {aoCancelar && <button type="button" onClick={aoCancelar} className="px-4 py-2 text-sm border border-gray-300 rounded-lg bg-white">{t.cancelar}</button>}
      </div>
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
    </form>
  )
}

/** Todas as categorias, com o número de produtos. As que vêm com a aplicação não se mudam. */
export default function Categorias({ lista, nossas, aoMudar, aoAbrir }: { lista: Produto[]; nossas: string[]; aoMudar: () => void; aoAbrir: (categoria: string) => void }) {
  const t = useTextosBooking()
  const [aMudar, setAMudar] = useState('')
  const [erro, setErro] = useState('')

  const apagar = async (nome: string) => {
    setErro('')
    const r = await fetch(`/api/crm/categorias?nome=${encodeURIComponent(nome)}`, { method: 'DELETE' }).catch(() => null)
    if (!r?.ok) return setErro(r?.status === 409 ? t.cat_em_uso.replace('{n}', nome) : t.erro)
    aoMudar()
  }

  return (
    <div>
      <div className="p-4 border-b border-gray-200 bg-gray-50 space-y-2">
        <p className="font-semibold text-gray-800">{t.cat_nova}</p>
        <div className="max-w-lg"><NomeCategoria aoGuardar={aoMudar} /></div>
        <p className="text-sm text-gray-600">{t.cat_explica}</p>
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </div>
      <ul className="divide-y divide-gray-100 text-sm">
        {[...nossas, ...Object.keys(t.categorias)].map(c => {
          const n = lista.filter(p => p.categoria === c).length
          const nossa = nossas.includes(c)
          return (
            <li key={c} className="px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              {aMudar === c ? (
                <div className="flex-1 max-w-lg"><NomeCategoria de={c} aoGuardar={() => { setAMudar(''); aoMudar() }} aoCancelar={() => setAMudar('')} /></div>
              ) : (
                <>
                  <span className="font-medium text-gray-900 mr-auto">{t.categorias[c] ?? c}</span>
                  {n > 0 ? <button onClick={() => aoAbrir(c)} className="text-park-700 hover:underline">{n === 1 ? t.cat_1 : t.cat_n.replace('{n}', String(n))}</button> : <span className="text-gray-400">{t.cat_0}</span>}
                  {nossa && <button onClick={() => setAMudar(c)} className="px-3 py-1 border border-gray-200 rounded-full text-gray-700 hover:bg-gray-50">{t.cat_mudar}</button>}
                  {nossa && n === 0 && <button onClick={() => apagar(c)} className="px-3 py-1 border border-red-200 rounded-full text-red-700 hover:bg-red-50">{t.cat_apagar}</button>}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
