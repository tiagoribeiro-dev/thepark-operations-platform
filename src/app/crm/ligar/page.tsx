'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowPathIcon, PhoneIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { euros, hojeISO, somarDias } from '@/app/bookings/textos'
import { useTextosEnquiry, dataPT } from '../leads/textos'

type Lead = {
  _id: string; nome: string; apelido?: string; empresa?: string; telefone: string; tipoEvento?: string; dataPretendida: string; pessoas?: number
  dataLimite?: string; motivoPerda?: string; chamadas?: { n: number; resultado: string; quando: string; quem: string }
}
type Lista = { agora: Lead[]; depois: Lead[]; marcaram: { n: number; centimos: number } }
type Resposta = 'answered' | 'no_answer' | 'call_back'

const MOTIVOS = ['price', 'competitor', 'date_unavailable', 'event_cancelled', 'other']

const TXT = {
  pt: {
    titulo: 'Lista para ligar', explica: 'Pediram preço, não marcaram e a data ainda está por vir. Primeiro as datas mais próximas.',
    c_agora: 'Para ligar hoje', c_depois: 'Ligar noutro dia', c_marcaram: 'Perdidas que marcaram',
    falta: 'falta 1 dia', faltam: 'faltam {n} dias', pessoas: '{n} pessoas', ligar_a: 'Ligar a {n}',
    marcou: 'Marcou', nao_atendeu: 'Não atendeu', depois: 'Ligar depois', nao_quer: 'Não quer', cancelar: 'Cancelar',
    que_dia: 'Ligar outra vez a', guardar: 'Guardar', porque: 'Porquê?', a_guardar: 'A guardar...', a_abrir: 'A abrir...',
    chamada: '1 chamada', chamadas: '{n} chamadas', ultima: 'última a {d}: {r}', volta: 'Volta à lista a {d}',
    f_volta: '{n}: volta à lista a {d}.', f_saiu: '{n} saiu da lista ({m}).', anular: 'Anular', a_anular: 'A anular...',
    vazio: 'Não há ninguém para ligar hoje.', erro: 'Não foi possível. Tente outra vez.', a_carregar: 'A carregar...',
  },
  en: {
    titulo: 'Call list', explica: 'They asked for a price, did not book, and their date is still to come. Closest dates first.',
    c_agora: 'To call today', c_depois: 'Call another day', c_marcaram: 'Lost leads that booked',
    falta: '1 day left', faltam: '{n} days left', pessoas: '{n} people', ligar_a: 'Call {n}',
    marcou: 'Booked', nao_atendeu: 'No answer', depois: 'Call later', nao_quer: 'Not interested', cancelar: 'Cancel',
    que_dia: 'Call again on', guardar: 'Save', porque: 'Why?', a_guardar: 'Saving...', a_abrir: 'Opening...',
    chamada: '1 call', chamadas: '{n} calls', ultima: 'last on {d}: {r}', volta: 'Back on the list on {d}',
    f_volta: '{n}: back on the list on {d}.', f_saiu: '{n} left the list ({m}).', anular: 'Undo', a_anular: 'Undoing...',
    vazio: 'Nobody to call today.', erro: 'That did not work. Try again.', a_carregar: 'Loading...',
  },
}

const enviar = async (url: string, method: string, corpo: object) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  if (!r.ok) throw new Error(String(r.status))
}
const diasAte = (d: string) => Math.round((Date.parse(d) - Date.parse(hojeISO())) / 86_400_000)

export default function ListaParaLigar() {
  const { language } = useLanguage()
  const tt = TXT[language === 'en' ? 'en' : 'pt']
  const t = useTextosEnquiry()
  const router = useRouter()
  const [lista, setLista] = useState<Lista | null>(null)
  const [erro, setErro] = useState('')
  const [aberta, setAberta] = useState<{ id: string; que: 'depois' | 'nao' } | null>(null) // a linha onde se escolhe o dia ou o motivo
  const [dia, setDia] = useState('')
  const [aFazer, setAFazer] = useState('') // "id:botão" que está a trabalhar
  const [feito, setFeito] = useState<{ texto: string; lead: Lead } | null>(null)

  const ler = async () => {
    const r = await fetch('/api/crm/ligar')
    if (!r.ok) throw new Error()
    setLista(await r.json())
  }
  useEffect(() => { ler().catch(() => setErro(tt.erro)) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const nome = (l: Lead) => [l.nome, l.apelido].filter(Boolean).join(' ')

  const fazer = async (chave: string, trabalho: () => Promise<void>) => {
    setAFazer(chave); setErro('')
    try { await trabalho() } catch { setErro(tt.erro) } finally { setAFazer('') }
  }
  /** Fica na lead o que mudou (motivo ou dia de voltar a ligar) e a chamada; depois a lista lê-se outra vez */
  const responder = (l: Lead, botao: string, resultado: Resposta, mudanca: { dataLimite: string } | { motivoPerda: string }, texto: string) =>
    fazer(`${l._id}:${botao}`, async () => {
      await enviar(`/api/crm/enquiries/${l._id}`, 'PATCH', mudanca)
      await enviar(`/api/crm/enquiries/${l._id}/atividades`, 'POST', { tipo: 'call', assunto: tt.titulo, resultado })
      setAberta(null)
      setFeito({ texto, lead: l })
      await ler()
    })
  const marcou = (l: Lead) => fazer(`${l._id}:marcou`, async () => {
    await enviar(`/api/crm/enquiries/${l._id}/atividades`, 'POST', { tipo: 'call', assunto: tt.titulo, resultado: 'answered' })
    router.push(`/bookings/new?lead=${l._id}`)
  })
  const ligarA = (l: Lead, d: string, botao: string, resultado: Resposta) =>
    responder(l, botao, resultado, { dataLimite: d }, tt.f_volta.replace('{n}', nome(l)).replace('{d}', dataPT(d)))
  const anular = (l: Lead) => fazer('anular', async () => {
    await enviar(`/api/crm/enquiries/${l._id}`, 'PATCH', { dataLimite: l.dataLimite ?? '', motivoPerda: l.motivoPerda ?? '' })
    setFeito(null)
    await ler()
  })

  const botao = 'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 text-sm font-medium rounded-md border disabled:opacity-60'
  const branco = `${botao} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`
  const roda = <ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden />

  const linha = (l: Lead) => {
    const faltam = diasAte(l.dataPretendida)
    const aqui = aFazer.startsWith(l._id) ? aFazer.slice(l._id.length + 1) : ''
    const abrir = (que: 'depois' | 'nao') => {
      setAberta(aberta?.id === l._id && aberta.que === que ? null : { id: l._id, que })
      setDia([somarDias(hojeISO(), 3), l.dataPretendida].sort()[0])
    }
    return (
      <li key={l._id} className="p-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="w-28 shrink-0">
            <p className="font-semibold text-gray-900">{dataPT(l.dataPretendida)}</p>
            <p className={`text-xs ${faltam <= 14 ? 'font-semibold text-red-700' : 'text-gray-500'}`}>{faltam === 1 ? tt.falta : tt.faltam.replace('{n}', String(faltam))}</p>
          </div>
          <div className="min-w-[12rem] flex-1">
            <Link href={`/crm/leads/${l._id}`} className="font-semibold text-gray-900 hover:text-park-700 hover:underline">{nome(l)}</Link>
            <p className="text-sm text-gray-600">
              {[/\(Legacy Account\)/i.test(l.empresa ?? '') ? '' : l.empresa, t.tiposEvento[l.tipoEvento ?? ''], l.pessoas ? tt.pessoas.replace('{n}', String(l.pessoas)) : ''].filter(Boolean).join(' · ')}
            </p>
            {l.chamadas && (
              <p className="text-xs text-gray-500">
                {l.chamadas.n === 1 ? tt.chamada : tt.chamadas.replace('{n}', String(l.chamadas.n))}, {tt.ultima.replace('{d}', new Date(l.chamadas.quando).toLocaleDateString('pt-PT')).replace('{r}', (t.resultados[l.chamadas.resultado] ?? '').toLowerCase())} ({l.chamadas.quem})
              </p>
            )}
            {(l.dataLimite ?? '') > hojeISO() && <p className="text-xs font-semibold text-amber-800">{tt.volta.replace('{d}', dataPT(l.dataLimite))}</p>}
          </div>
          <a href={`tel:${l.telefone.replace(/[^\d+]/g, '').replace(/^351(?=\d{9}$)/, '+351')}`} aria-label={tt.ligar_a.replace('{n}', nome(l))} className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-md bg-park-50 text-park-800 font-semibold hover:bg-park-100 whitespace-nowrap">
            <PhoneIcon className="h-5 w-5" aria-hidden />{l.telefone}
          </a>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => marcou(l)} disabled={!!aFazer} className={`${botao} border-park-600 bg-park-600 text-white hover:bg-park-700`}>{aqui === 'marcou' && roda}{aqui === 'marcou' ? tt.a_abrir : tt.marcou}</button>
            <button onClick={() => ligarA(l, somarDias(hojeISO(), 1), 'nao_atendeu', 'no_answer')} disabled={!!aFazer} className={branco}>{aqui === 'nao_atendeu' && roda}{aqui === 'nao_atendeu' ? tt.a_guardar : tt.nao_atendeu}</button>
            <button onClick={() => abrir('depois')} disabled={!!aFazer} aria-expanded={aberta?.id === l._id && aberta.que === 'depois'} className={branco}>{tt.depois}</button>
            <button onClick={() => abrir('nao')} disabled={!!aFazer} aria-expanded={aberta?.id === l._id && aberta.que === 'nao'} className={branco}>{tt.nao_quer}</button>
          </div>
        </div>
        {aberta?.id === l._id && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-gray-50 p-3">
            {aberta.que === 'depois' ? (
              <>
                <label className="flex items-center gap-2 text-sm text-gray-700">{tt.que_dia}
                  <input type="date" value={dia} min={somarDias(hojeISO(), 1)} max={l.dataPretendida} onChange={e => setDia(e.target.value)} className="min-h-[40px] px-3 text-sm border border-gray-300 rounded-md" />
                </label>
                <button onClick={() => ligarA(l, dia, 'depois', 'call_back')} disabled={!!aFazer || dia <= hojeISO() || dia > l.dataPretendida} className={`${botao} border-park-600 bg-park-600 text-white hover:bg-park-700`}>{aqui === 'depois' && roda}{aqui === 'depois' ? tt.a_guardar : tt.guardar}</button>
              </>
            ) : (
              <>
                <span className="text-sm text-gray-700">{tt.porque}</span>
                {MOTIVOS.map(m => (
                  <button key={m} onClick={() => responder(l, m, 'answered', { motivoPerda: m }, tt.f_saiu.replace('{n}', nome(l)).replace('{m}', t.motivos[m].toLowerCase()))} disabled={!!aFazer} className={branco}>{aqui === m && roda}{aqui === m ? tt.a_guardar : t.motivos[m]}</button>
                ))}
              </>
            )}
            <button onClick={() => setAberta(null)} disabled={!!aFazer} className="min-h-[40px] px-2 text-sm text-gray-600 hover:underline">{tt.cancelar}</button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{tt.titulo}</h1>
        <p className="text-sm text-gray-600">{tt.explica}</p>
      </div>

      <div className="grid gap-2 sm:gap-3 grid-cols-3">
        {[
          [tt.c_agora, lista?.agora.length],
          [tt.c_depois, lista?.depois.length],
          [tt.c_marcaram, lista && (lista.marcaram.n ? `${lista.marcaram.n} · ${euros(lista.marcaram.centimos)}` : 0)],
        ].map(([titulo, valor]) => (
          <div key={titulo} className="bg-white rounded-lg border border-gray-200 p-3 sm:p-4">
            <p className="text-xs sm:text-sm text-gray-500">{titulo}</p>
            <p className="text-xl sm:text-3xl font-bold text-gray-900">{valor ?? '—'}</p>
          </div>
        ))}
      </div>

      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      <div aria-live="polite">
        {feito && (
          <p className="flex flex-wrap items-center gap-3 rounded-md bg-green-50 border border-green-200 px-4 py-2 text-sm text-green-900">
            {feito.texto}
            <button onClick={() => anular(feito.lead)} disabled={!!aFazer} className="font-semibold underline disabled:opacity-60">{aFazer === 'anular' ? tt.a_anular : tt.anular}</button>
          </p>
        )}
      </div>

      {!lista && !erro && <p className="text-sm text-gray-500">{tt.a_carregar}</p>}
      {lista && (
        <>
          <section className="bg-white rounded-lg border border-gray-200">
            <h2 className="px-4 py-3 font-semibold text-gray-800 border-b border-gray-100">{tt.c_agora} ({lista.agora.length})</h2>
            {lista.agora.length ? <ul className="divide-y divide-gray-100">{lista.agora.map(linha)}</ul> : <p className="p-4 text-sm text-gray-500">{tt.vazio}</p>}
          </section>
          {lista.depois.length > 0 && (
            <section className="bg-white rounded-lg border border-gray-200">
              <h2 className="px-4 py-3 font-semibold text-gray-800 border-b border-gray-100">{tt.c_depois} ({lista.depois.length})</h2>
              <ul className="divide-y divide-gray-100">{lista.depois.map(linha)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
