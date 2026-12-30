'use client'
import Link from '@/app/components/LinkLista'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowPathIcon, PhoneIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useLanguage } from '@/context/LanguageContext'
import { hojeISO, somarDias } from '@/app/bookings/textos'
import { useTextosEnquiry, dataPT } from './leads/textos'
import Painel from './Painel'

type Lead = {
  _id: string; nome: string; telefone: string; tipoEvento?: string; data: string; dataLimite?: string; motivoPerda?: string
  chamadas?: { n: number; resultado: string; quando: string; quem: string }
}

const MOTIVOS = ['price', 'competitor', 'date_unavailable', 'event_cancelled', 'other']

const TXT = {
  pt: {
    titulo: 'Leads por ligar', nota: 'Perdidas, com a data por vir', vazio: 'Está tudo em dia.', ligar_a: 'Ligar a {n}',
    marcou: 'Marcou', nao_atendeu: 'Não atendeu', depois: 'Ligar depois', nao_quer: 'Não quer', remover: 'Remover', cancelar: 'Cancelar',
    que_dia: 'Ligar outra vez a', guardar: 'Guardar', porque: 'Porquê?', a_guardar: 'A guardar...', a_abrir: 'A abrir...', a_remover: 'A remover...',
    chamadas: '{n} chamadas', volta: 'ligar a {d}',
    f_volta: '{n}: ligar outra vez a {d}.', f_saiu: '{n} saiu das leads por ligar.', anular: 'Anular', a_anular: 'A anular...', erro: 'Não foi possível. Tente outra vez.',
  },
  en: {
    titulo: 'Leads to call', nota: 'Lost, date still to come', vazio: 'All up to date.', ligar_a: 'Call {n}',
    marcou: 'Booked', nao_atendeu: 'No answer', depois: 'Call later', nao_quer: 'Not interested', remover: 'Remove', cancelar: 'Cancel',
    que_dia: 'Call again on', guardar: 'Save', porque: 'Why?', a_guardar: 'Saving...', a_abrir: 'Opening...', a_remover: 'Removing...',
    chamadas: '{n} calls', volta: 'call on {d}',
    f_volta: '{n}: call again on {d}.', f_saiu: '{n} is off the leads to call.', anular: 'Undo', a_anular: 'Undoing...', erro: 'That did not work. Try again.',
  },
}

const enviar = async (url: string, method: string, corpo: object) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  if (!r.ok) throw new Error(String(r.status))
}

/** Quadrado do Início: pedidos perdidos com a data ainda por vir. Cada resposta fica na lead (chamada, motivo ou dia de voltar a ligar);
 *  "Remover" só a tira daqui e a lead fica igual. */
export default function LeadsPorLigar() {
  const { language } = useLanguage()
  const tt = TXT[language === 'en' ? 'en' : 'pt']
  const t = useTextosEnquiry()
  const router = useRouter()
  const [lista, setLista] = useState<Lead[] | null>(null)
  const [erro, setErro] = useState(false)
  const [aberta, setAberta] = useState<{ id: string; que: 'depois' | 'nao' } | null>(null) // a linha onde se escolhe o dia ou o motivo
  const [dia, setDia] = useState('')
  const [aFazer, setAFazer] = useState('') // "id:botão" que está a trabalhar
  const [feito, setFeito] = useState<{ texto: string; anular: () => Promise<void> } | null>(null)

  const ler = () => fetch('/api/crm/ligar').then(r => (r.ok ? r.json() : Promise.reject())).then(setLista)
  useEffect(() => { ler().catch(() => setErro(true)) }, [])

  const fazer = async (chave: string, trabalho: () => Promise<unknown>) => {
    setAFazer(chave); setErro(false)
    try { await trabalho() } catch { setErro(true) } finally { setAFazer('') }
  }
  const mudarLead = (l: Lead, corpo: object) => enviar(`/api/crm/enquiries/${l._id}`, 'PATCH', corpo)
  const chamada = (l: Lead, resultado: string) => enviar(`/api/crm/enquiries/${l._id}/atividades`, 'POST', { tipo: 'call', assunto: tt.titulo, resultado })

  const responder = (l: Lead, botao: string, resultado: string, mudanca: { dataLimite: string } | { motivoPerda: string }, texto: string) =>
    fazer(`${l._id}:${botao}`, async () => {
      await mudarLead(l, mudanca)
      await chamada(l, resultado)
      setAberta(null)
      setFeito({ texto: texto.replace('{n}', l.nome), anular: () => mudarLead(l, { dataLimite: l.dataLimite ?? '', motivoPerda: l.motivoPerda ?? '' }) })
      await ler()
    })
  const ligarA = (l: Lead, d: string, botao: string, resultado: string) => responder(l, botao, resultado, { dataLimite: d }, tt.f_volta.replace('{d}', dataPT(d)))
  const marcou = (l: Lead) => fazer(`${l._id}:marcou`, async () => { await chamada(l, 'answered'); router.push(`/bookings/new?lead=${l._id}`) })
  const remover = (l: Lead) => fazer(`${l._id}:remover`, async () => {
    await enviar('/api/crm/ligar', 'POST', { id: l._id, remover: true })
    setFeito({ texto: tt.f_saiu.replace('{n}', l.nome), anular: () => enviar('/api/crm/ligar', 'POST', { id: l._id, remover: false }) })
    await ler()
  })

  const daqui14 = somarDias(hojeISO(), 14)
  const base = 'inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium disabled:opacity-60'
  const branco = `${base} border-gray-300 bg-white text-gray-700 hover:bg-gray-50`
  const verde = `${base} border-park-600 bg-park-600 text-white hover:bg-park-700`
  const roda = <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" aria-hidden />

  const linha = (l: Lead) => {
    const aqui = aFazer.startsWith(l._id) ? aFazer.slice(l._id.length + 1) : ''
    const abrir = (que: 'depois' | 'nao') => {
      setAberta(aberta?.id === l._id && aberta.que === que ? null : { id: l._id, que })
      setDia([somarDias(hojeISO(), 3), l.data].sort()[0])
    }
    const espera = (l.dataLimite ?? '') > hojeISO()
    return (
      <div key={l._id} className="space-y-2 py-2.5">
        <div className="flex items-center gap-2">
          <Link href={`/crm/leads/${l._id}`} className="min-w-0 flex-1 rounded-md px-2 py-1 -mx-2 hover:bg-gray-50">
            <span className="block truncate text-sm font-medium text-gray-900">{l.nome}</span>
            <span className="block truncate text-xs text-gray-500">
              <span className={l.data <= daqui14 ? 'font-semibold text-red-700' : ''}>{dataPT(l.data)}</span>{l.tipoEvento ? ` · ${t.tiposEvento[l.tipoEvento]}` : ''}
            </span>
            {(espera || l.chamadas) && (
              <span className="block truncate text-xs text-gray-500">
                {espera && <b className="font-semibold text-amber-800">{tt.volta.replace('{d}', dataPT(l.dataLimite))}</b>}
                {espera && l.chamadas ? ' · ' : ''}
                {l.chamadas && `${t.resultados[l.chamadas.resultado] ?? ''} (${l.chamadas.quem}, ${new Date(l.chamadas.quando).toLocaleDateString('pt-PT')})${l.chamadas.n > 1 ? ` · ${tt.chamadas.replace('{n}', String(l.chamadas.n))}` : ''}`}
              </span>
            )}
          </Link>
          <a href={`tel:${l.telefone.replace(/[^\d+]/g, '').replace(/^351(?=\d{9}$)/, '+351')}`} aria-label={tt.ligar_a.replace('{n}', l.nome)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-md bg-park-50 px-2.5 text-sm font-semibold text-park-800 hover:bg-park-100">
            <PhoneIcon className="h-4 w-4" aria-hidden />{l.telefone}
          </a>
        </div>
        <div role="group" aria-label={l.nome} className="flex flex-wrap gap-1.5">
          <button onClick={() => marcou(l)} disabled={!!aFazer} className={verde}>{aqui === 'marcou' && roda}{aqui === 'marcou' ? tt.a_abrir : tt.marcou}</button>
          <button onClick={() => ligarA(l, somarDias(hojeISO(), 1), 'nao_atendeu', 'no_answer')} disabled={!!aFazer} className={branco}>{aqui === 'nao_atendeu' && roda}{aqui === 'nao_atendeu' ? tt.a_guardar : tt.nao_atendeu}</button>
          <button onClick={() => abrir('depois')} disabled={!!aFazer} aria-expanded={aberta?.id === l._id && aberta.que === 'depois'} className={branco}>{tt.depois}</button>
          <button onClick={() => abrir('nao')} disabled={!!aFazer} aria-expanded={aberta?.id === l._id && aberta.que === 'nao'} className={branco}>{tt.nao_quer}</button>
          <button onClick={() => remover(l)} disabled={!!aFazer} className={`${branco} ml-auto`}>{aqui === 'remover' ? roda : <XMarkIcon className="h-3.5 w-3.5" aria-hidden />}{aqui === 'remover' ? tt.a_remover : tt.remover}</button>
        </div>
        {aberta?.id === l._id && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-gray-50 p-2">
            {aberta.que === 'depois' ? (
              <>
                <label className="flex items-center gap-2 text-xs text-gray-700">{tt.que_dia}
                  <input type="date" value={dia} min={somarDias(hojeISO(), 1)} max={l.data} onChange={e => setDia(e.target.value)} className="min-h-[36px] rounded-md border border-gray-300 px-2 text-sm" />
                </label>
                <button onClick={() => ligarA(l, dia, 'depois', 'call_back')} disabled={!!aFazer || dia <= hojeISO() || dia > l.data} className={verde}>{aqui === 'depois' && roda}{aqui === 'depois' ? tt.a_guardar : tt.guardar}</button>
              </>
            ) : (
              <>
                <span className="text-xs text-gray-700">{tt.porque}</span>
                {MOTIVOS.map(m => (
                  <button key={m} onClick={() => responder(l, m, 'answered', { motivoPerda: m }, tt.f_saiu)} disabled={!!aFazer} className={branco}>{aqui === m && roda}{aqui === m ? tt.a_guardar : t.motivos[m]}</button>
                ))}
              </>
            )}
            <button onClick={() => setAberta(null)} disabled={!!aFazer} className="min-h-[36px] px-2 text-xs text-gray-600 hover:underline">{tt.cancelar}</button>
          </div>
        )}
      </div>
    )
  }

  return (
    <Painel icone={PhoneIcon} titulo={tt.titulo} n={lista?.length} vazio={lista ? tt.vazio : ''} extra={<span className="text-right text-xs font-normal text-gray-500">{tt.nota}</span>} aviso={
      <div aria-live="polite">
        {erro && <p className="mb-2 text-sm text-red-700">{tt.erro}</p>}
        {feito && (
          <p className="mb-2 flex items-center gap-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900">
            <span className="mr-auto">{feito.texto}</span>
            <button onClick={() => fazer('anular', async () => { await feito.anular(); setFeito(null); await ler() })} disabled={!!aFazer} className="font-semibold underline disabled:opacity-60">{aFazer === 'anular' ? tt.a_anular : tt.anular}</button>
          </p>
        )}
      </div>
    }>
      {(lista ?? []).map(linha)}
    </Painel>
  )
}
