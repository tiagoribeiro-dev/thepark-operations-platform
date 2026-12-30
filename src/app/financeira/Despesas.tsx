'use client'
import { useState, type FormEvent } from 'react'
import type { DadosFinancas } from '@/app/api/crm/financas/route'
import { CATEGORIAS_DESPESA, TAXAS_IVA, variacao, type DespesaEscrita } from '@/lib/crm/financas'
import { dataPT, euros, hojeISO, paraCentimos } from '@/app/bookings/textos'
import { Cartao, Tabela, num, pct } from '@/app/crm/Graficos'
import { campo } from '@/app/crm/Periodo'
import { useTextosFinancas } from './textos'

const URL_DESPESAS = '/api/crm/financas/despesas'
const JSON_HEADERS = { 'Content-Type': 'application/json' }

export default function Despesas({ d, reler }: { d: DadosFinancas; reler: () => void }) {
  const t = useTextosFinancas()
  const { atual, antes } = d
  const [aMexer, setAMexer] = useState('') // 'nova' ou o id da despesa
  const [erro, setErro] = useState(false)
  const [mensal, setMensal] = useState(true)

  async function pedir(quem: string, url: string, init: RequestInit) {
    setAMexer(quem)
    setErro(false)
    const ok = await fetch(url, init).then(r => r.ok, () => false)
    setAMexer('')
    setErro(!ok)
    if (ok) reler()
    return ok
  }
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>
    const valorCentimos = paraCentimos(f.valor)
    if (!(valorCentimos > 0)) return setErro(true)
    const corpo = { nome: f.nome, categoria: f.categoria, valorCentimos, taxaIva: Number(f.taxaIva), mensal, dia: f.dia }
    if (await pedir('nova', URL_DESPESAS, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(corpo) })) form.reset()
  }
  const terminar = (x: DespesaEscrita) => window.confirm(t.confirmar_terminar.replace('{n}', x.nome)) && pedir(x._id, URL_DESPESAS, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ id: x._id, fim: hojeISO() }) })
  const apagar = (x: DespesaEscrita) => window.confirm(t.confirmar_apagar.replace('{n}', x.nome)) && pedir(x._id, `${URL_DESPESAS}?id=${x._id}`, { method: 'DELETE' })

  const conta: Record<string, string> = { horas: t.horas_conta.replace('{h}', num(atual.minutos / 60)), comissoes: t.comissoes_conta, anuncios: t.anuncios_conta }
  const linhas = atual.custos.map((c, i) => ({ ...c, antes: antes.custos[i].valor })).filter(c => c.valor || c.antes || conta[c.custo]).sort((a, b) => b.valor - a.valor)
  // Gastar mais não é bom nem mau por si só: aqui não se pinta
  const mudou = (agora: number, b: number) => { const v = variacao(agora, b); return v === null ? '—' : `${v > 0 ? '+' : ''}${num(v * 100)}%` }
  const rotulo = 'text-xs text-gray-600'

  return (
    <>
      <Cartao titulo={t.onde} nota={t.onde_nota}>
        <Tabela
          excel="financeira-despesas"
          cabecas={[t.c_despesa, t.c_como, t.c_valor, t.c_vendas, t.anterior, t.mudou]}
          linhas={linhas.map(c => [t.custos[c.custo], conta[c.custo] ?? t.escrita_conta, euros(c.valor), pct(atual.liquido > 0 ? c.valor / atual.liquido : null), euros(c.antes), mudou(c.valor, c.antes)])}
          total={[t.total, '', euros(atual.gasto), pct(atual.liquido > 0 ? atual.gasto / atual.liquido : null), euros(antes.gasto), mudou(atual.gasto, antes.gasto)]}
        />
      </Cartao>

      <Cartao titulo={t.juntar} nota={t.juntar_nota}>
        <form onSubmit={guardar} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className={rotulo}>{t.f_nome}<input name="nome" required maxLength={80} placeholder={t.f_nome_ex} className={`${campo} block w-full text-gray-900`} /></label>
          <label className={rotulo}>{t.f_categoria}
            <select name="categoria" className={`${campo} block w-full text-gray-900`}>{CATEGORIAS_DESPESA.map(c => <option key={c} value={c}>{t.custos[c]}</option>)}</select>
          </label>
          <label className={rotulo}>{t.f_valor}<input name="valor" required inputMode="decimal" pattern="\d+([.,]\d{1,2})?" placeholder="0,00" className={`${campo} block w-full text-gray-900`} /></label>
          <label className={rotulo}>{t.f_iva}
            <select name="taxaIva" defaultValue={23} className={`${campo} block w-full text-gray-900`}>{TAXAS_IVA.map(x => <option key={x} value={x}>{x}%</option>)}</select>
            <span className="block mt-1">{t.f_iva_nota}</span>
          </label>
          <label className={rotulo}>{t.f_vezes}
            <select value={mensal ? 'mensal' : 'uma'} onChange={e => setMensal(e.target.value === 'mensal')} className={`${campo} block w-full text-gray-900`}>
              <option value="mensal">{t.f_mensal}</option><option value="uma">{t.f_uma}</option>
            </select>
          </label>
          <label className={rotulo}>{mensal ? t.f_desde : t.f_dia}<input key={String(mensal)} type="date" name="dia" required defaultValue={mensal ? `${hojeISO().slice(0, 8)}01` : hojeISO()} className={`${campo} block w-full text-gray-900`} /></label>
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!!aMexer} className="px-4 py-2 rounded-md bg-park-600 text-white text-sm font-semibold hover:bg-park-700 disabled:opacity-60">{aMexer === 'nova' ? t.a_guardar : t.guardar}</button>
            {erro && <p role="alert" className="text-sm text-red-700">{t.erro_guardar}</p>}
          </div>
        </form>
      </Cartao>

      <Cartao titulo={t.escritas}>
        {d.despesas.length === 0 ? <p className="text-sm text-gray-600">{t.escritas_vazio}</p> : (
          <ul className="divide-y divide-gray-100">
            {d.despesas.map(x => (
              <li key={x._id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <div className="min-w-0 mr-auto">
                  <p className="font-medium text-gray-900 break-words">{x.nome}</p>
                  <p className="text-xs text-gray-600">{t.custos[x.categoria]} · {x.mensal ? t.todos_meses.replace('{d}', dataPT(x.dia)) : dataPT(x.dia)}{x.fim && ` ${t.ate.replace('{d}', dataPT(x.fim))}`}</p>
                </div>
                <span className="tabular-nums font-medium text-gray-900">{euros(x.valorCentimos)} <span className="text-xs font-normal text-gray-600">({t.f_iva} {x.taxaIva}%)</span></span>
                {x.mensal && !x.fim && x.dia <= hojeISO() && <button type="button" disabled={!!aMexer} onClick={() => terminar(x)} className="text-park-700 hover:underline disabled:opacity-50">{aMexer === x._id ? t.a_guardar : t.terminar}</button>}
                <button type="button" disabled={!!aMexer} onClick={() => apagar(x)} className="text-red-700 hover:underline disabled:opacity-50">{aMexer === x._id ? t.a_apagar : t.apagar}</button>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </>
  )
}
