'use client'
import { useEffect, useState } from 'react'
import { ClipboardDocumentListIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'

type Tarefa = { _id: string; assunto: string; descricao?: string; dataLimite?: string; pediu: string; cliente: string; telefone: string; email: string }

const TXT = {
  pt: { titulo: 'Tarefas para ti', feita: 'Feita', prazo: 'Prazo: {d}', atrasada: 'em atraso', de: 'Pedido por {n}', erro: 'Não deu para marcar como feita. Tenta outra vez.' },
  en: { titulo: 'Your tasks', feita: 'Done', prazo: 'Due: {d}', atrasada: 'overdue', de: 'Requested by {n}', erro: 'Could not mark it as done. Try again.' },
}

// Tarefas do CRM dadas a esta pessoa (aparecem a qualquer trabalhador, mesmo sem acesso ao CRM)
export default function MinhasTarefas() {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const [lista, setLista] = useState<Tarefa[]>([])
  const [erro, setErro] = useState('')
  useEffect(() => {
    fetch('/api/crm/tarefas').then(r => (r.ok ? r.json() : [])).then(setLista).catch(() => {})
  }, [])
  if (lista.length === 0) return null
  const hoje = new Date().toISOString().slice(0, 10)

  const feita = async (id: string) => {
    setErro('')
    const r = await fetch('/api/crm/tarefas', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => null)
    if (!r?.ok) return setErro(t.erro)
    setLista(l => l.filter(x => x._id !== id))
  }

  return (
    <section className="mb-6 bg-white rounded-2xl shadow-lg border-2 border-park-200 p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 mb-3"><ClipboardDocumentListIcon className="h-6 w-6 text-park-600" />{t.titulo} ({lista.length})</h2>
      {erro && <p role="alert" className="text-sm text-red-700 mb-2">{erro}</p>}
      <ul className="divide-y divide-gray-100">
        {lista.map(x => {
          const atrasada = !!x.dataLimite && x.dataLimite < hoje
          return (
            <li key={x._id} className="flex items-center gap-3 py-2">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 break-words">{x.assunto}</p>
                {x.descricao && <p className="text-sm text-gray-600 whitespace-pre-wrap break-words">{x.descricao}</p>}
                <p className="text-sm text-gray-600">{[x.cliente, x.telefone, x.email].filter(Boolean).join(' · ')}</p>
                <p className={`text-xs ${atrasada ? 'text-red-700 font-semibold' : 'text-gray-500'}`}>
                  {x.dataLimite && `${t.prazo.replace('{d}', x.dataLimite.split('-').reverse().join('/'))}${atrasada ? ` (${t.atrasada})` : ''} · `}{t.de.replace('{n}', x.pediu)}
                </p>
              </div>
              <button onClick={() => feita(x._id)} className="px-4 py-2 rounded-lg bg-park-600 text-white font-semibold hover:bg-park-700">{t.feita}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
