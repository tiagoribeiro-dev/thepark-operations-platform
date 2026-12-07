'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Barras, Cartao, Colunas, Numero, num, pct } from '../Graficos'
import { useTextosDados } from '../textosDados'
import { dataPT } from '../leads/textos'
import { nomeMes } from '../dashboards/PainelLeads'

type Par = { nome: string; valor: number }
type Pessoa = { chave: string; nome: string; email: string; telefone: string; nascimento: string; cidade: string; ultima: string; tipo: string; visitas: number; conta: string }
type Dados = {
  numeros: { pessoas: number; checkins: number; novas: number; voltaram: number; porReserva: number | null }
  cidades: Par[]; fontes: Par[]; idades: Par[]; trouxe: Par[]; meses: { mes: string; n: number }[]
  pessoas: Pessoa[]; total: number; pagina: number; paginas: number
}

// Quem fez check-in (o que estava na Base de Dados do portal), uma linha por pessoa e ligada à conta dela.
export default function CheckIn() {
  const t = useTextosDados()
  const { language } = useLanguage()
  const [dias, setDias] = useState('0')
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [ordem, setOrdem] = useState('')
  const [pagina, setPagina] = useState(1)
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState(false)

  // Procura enquanto se escreve
  useEffect(() => {
    const i = setTimeout(() => { setQ(texto.trim()); setPagina(1) }, 300)
    return () => clearTimeout(i)
  }, [texto])

  useEffect(() => {
    let atual = true
    fetch(`/api/crm/checkin?${new URLSearchParams({ dias, q, ordem, pagina: String(pagina) })}`)
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => { if (atual) { setD(j); setErro(false) } })
      .catch(() => atual && setErro(true))
    return () => { atual = false }
  }, [dias, q, ordem, pagina])

  const campo = 'px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-park-500'
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">{t.ci_titulo}</h1>
          <p className="text-sm text-gray-500">{t.ci_desc}</p>
        </div>
        <select value={dias} onChange={e => { setDias(e.target.value); setPagina(1) }} aria-label={t.periodo} className={campo}>
          {['0', '7', '30', '90', '365'].map(k => <option key={k} value={k}>{t.ci_periodos[k]}</option>)}
        </select>
      </div>
      {erro && <p role="alert" className="rounded-md bg-red-50 text-red-800 px-4 py-2 text-sm">{t.erro}</p>}
      {!d ? !erro && <p className="py-16 text-center text-gray-400">{t.a_carregar}</p> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            <Numero titulo={t.ci_pessoas} valor={num(d.numeros.pessoas)} />
            <Numero titulo={t.ci_checkins} valor={num(d.numeros.checkins)} />
            <Numero titulo={t.ci_novas} valor={num(d.numeros.novas)} />
            <Numero titulo={t.ci_voltaram} valor={`${num(d.numeros.voltaram)} (${pct(d.numeros.pessoas ? d.numeros.voltaram / d.numeros.pessoas : null)})`} />
            <Numero titulo={t.ci_por_reserva} valor={num(d.numeros.porReserva, 1)} />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_26rem] gap-4 items-start">
            <section className="bg-white rounded-lg border border-gray-200 min-w-0">
              <div className="p-3 flex flex-wrap gap-3 border-b border-gray-200">
                <input type="search" value={texto} onChange={e => setTexto(e.target.value)} placeholder={t.ci_procurar} aria-label={t.ci_procurar} className={`${campo} flex-1 min-w-[14rem]`} />
                <select value={ordem} onChange={e => { setOrdem(e.target.value); setPagina(1) }} aria-label={t.ci_visitas} className={campo}>
                  <option value="">{t.ci_recentes}</option>
                  <option value="visitas">{t.ci_mais_visitas}</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs text-gray-500">
                    <tr>{[t.c_nome, t.ci_contacto, t.ci_nascimento, t.ci_cidade, t.ci_ultima, t.ci_visitas].map(c => <th key={c} scope="col" className="px-4 py-2 font-medium">{c}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.pessoas.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">{t.ci_vazio}</td></tr>}
                    {d.pessoas.map(p => (
                      <tr key={p.chave} className="hover:bg-gray-50">
                        <td className="px-4 py-2 font-medium text-gray-900">{p.conta ? <Link href={`/crm/accounts/${p.conta}`} className="text-park-700 hover:underline">{p.nome}</Link> : p.nome}</td>
                        <td className="px-4 py-2 text-gray-700">{p.email}<span className="block text-gray-500">{p.telefone}</span></td>
                        <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{dataPT(p.nascimento)}</td>
                        <td className="px-4 py-2 text-gray-700">{p.cidade}</td>
                        <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{dataPT(p.ultima)}<span className="block text-gray-500">{t.ci_tipos[p.tipo] ?? p.tipo}</span></td>
                        <td className="px-4 py-2 text-gray-900 tabular-nums">{p.visitas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.paginas > 1 && (
                <div className="p-3 flex items-center justify-between text-sm border-t border-gray-200">
                  <button disabled={d.pagina <= 1} onClick={() => setPagina(d.pagina - 1)} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.ci_anterior}</button>
                  <span className="text-gray-500">{d.pagina} / {d.paginas}</span>
                  <button disabled={d.pagina >= d.paginas} onClick={() => setPagina(d.pagina + 1)} className="px-3 py-1.5 border border-gray-300 rounded-md disabled:opacity-40">{t.ci_seguinte}</button>
                </div>
              )}
            </section>
            <div className="space-y-4">
              <Cartao titulo={t.ci_fontes}><Barras percentagem dados={d.fontes.map(f => ({ ...f, nome: f.nome === 'Amigos ou família' ? t.ci_amigos : f.nome }))} /></Cartao>
              <Cartao titulo={t.ci_cidades}><Barras percentagem dados={d.cidades} /></Cartao>
              <Cartao titulo={t.ci_idades}><Barras percentagem dados={d.idades} /></Cartao>
              <Cartao titulo={t.ci_trouxe}><Barras dados={d.trouxe} /></Cartao>
              <Cartao titulo={t.ci_meses}><Colunas rotulos series={[t.ci_checkins]} dados={d.meses.map((m, i) => ({ nome: nomeMes(m.mes, i, language), valores: [m.n] }))} /></Cartao>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
