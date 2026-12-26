'use client'
import { postJSON } from './Loja'
import { dataPT, euros, useTextosBooking } from './textos'

export type CartaoVisto = { nome: string; valorCentimos: number; validade: string; codigo: string } // codigo vazio = não é para esta pessoa ver

/** Cria os códigos dos cartões presente de uma venda paga. erro = a chave em gc_erros */
export async function criarCodigos(id: string): Promise<{ cartoes: CartaoVisto[]; erro?: undefined } | { erro: string }> {
  const r = await postJSON(`/api/crm/bookings/${id}/cartoes`, {}).catch(() => null)
  const j = await r?.json().catch(() => null)
  return r?.ok && j ? j : { erro: j?.error ?? 'site' }
}

/** Os códigos para dar ao cliente */
export default function Codigos({ cartoes }: { cartoes: CartaoVisto[] }) {
  const t = useTextosBooking()
  return (
    <ul className="space-y-2">
      {cartoes.map((c, i) => (
        <li key={i} className="rounded-xl border border-park-200 bg-park-50 p-3 text-center">
          <p className="text-sm text-gray-700">{c.nome} · {euros(c.valorCentimos)}</p>
          {c.codigo ? <p className="font-mono text-lg sm:text-xl font-bold text-gray-900 select-all">{c.codigo}</p> : <p className="text-sm text-gray-500">{t.gc_escondido}</p>}
          {c.validade && <p className="text-xs text-gray-600">{t.k_cod_ate} {dataPT(c.validade)}</p>}
        </li>
      ))}
    </ul>
  )
}
