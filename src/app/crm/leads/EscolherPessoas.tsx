'use client'
import type { Funcionario } from './EnviarLead'
import { useTextosEnquiry } from './textos'

/** A quem vai a lead: uma ou várias pessoas, ou então "todos" ou "ninguem", que não se juntam com mais ninguém. */
export default function EscolherPessoas({ equipa, escolhidos, aoEscolher, comTirar, desligado = false }: { equipa: Funcionario[]; escolhidos: string[]; aoEscolher: (ids: string[]) => void; comTirar: boolean; desligado?: boolean }) {
  const t = useTextosEnquiry()
  const opcao = (id: string, nome: string, cor: string) => (
    <label key={id} className={`flex items-center gap-2.5 px-4 py-2 text-sm cursor-pointer hover:bg-park-50 ${cor}`}>
      <input type="checkbox" checked={escolhidos.includes(id)} disabled={desligado} className="h-4 w-4 shrink-0 accent-park-600"
        onChange={e => aoEscolher(!e.target.checked ? escolhidos.filter(x => x !== id) : ['todos', 'ninguem'].includes(id) ? [id] : [...escolhidos.filter(x => !['todos', 'ninguem'].includes(x)), id])} />
      {nome}
    </label>
  )
  return (
    <div role="group" aria-label={t.ev_para} className="divide-y divide-gray-100">
      {opcao('todos', t.todos_func, 'font-semibold text-park-700')}
      <div>{equipa.filter(f => f.crm).map(f => opcao(f.id, f.name, 'text-gray-800'))}</div>
      {comTirar && opcao('ninguem', t.tirar_envio, 'font-semibold text-red-700')}
    </div>
  )
}

/** O que se envia ao servidor */
export const paraEnviar = (escolhidos: string[]) => (['todos', 'ninguem'].includes(escolhidos[0]) ? escolhidos[0] : escolhidos)
