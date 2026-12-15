'use client'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import BotaoSair from '@/app/components/BotaoSair'
import LanguageSwitcher from '@/app/components/LanguageSwitcher'
import Voltar from '@/app/components/Voltar'
import { useTextosBooking } from '@/app/bookings/textos'
import { campo } from '@/app/crm/Periodo'
import { useTextosMarketing } from '../textos'
import { dia } from '@/lib/excel'
import BotaoExcel from '@/app/components/BotaoExcel'

type Grupo = { tipoReserva: string; de: string; ate: string; idioma: string }
type Campanha = { _id: string; nome: string; assunto: string; createdAt: string; criadoPor?: { nome?: string }; grupo?: Partial<Grupo>; total: number; enviados: number; erros: number; falta: number }
type Template = { _id: string; nome: string; assunto: string; corpo: string; uso?: string; html?: string } // os que têm html são para leads: falam da data e das pessoas

const TIPOS = ['experience', 'kids_party', 'teambuilding', 'school', 'room_rental', 'other']
const LINGUAS = ['pt', 'en', 'es', 'fr', 'nl']
const Roda = ({ claro }: { claro?: boolean }) => (
  <span className={`h-4 w-4 rounded-full border-2 animate-spin ${claro ? 'border-white/40 border-t-white' : 'border-park-200 border-t-park-700'}`} aria-hidden />
)
const botao = 'flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50'

// Marketing > Campanhas por email: escolher um grupo de clientes, escrever o email, testar e carregar em Enviar.
// O envio vai aos lotes (a página pede lote atrás de lote); se a OVH parar, continua-se mais tarde sem repetir ninguém.
export default function CampanhasPage() {
  const t = useTextosMarketing()
  const tb = useTextosBooking()
  const [lista, setLista] = useState<Campanha[] | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [grupo, setGrupo] = useState<Grupo>({ tipoReserva: '', de: '', ate: '', idioma: '' })
  const [nome, setNome] = useState('')
  const [assunto, setAssunto] = useState('')
  const [texto, setTexto] = useState('')
  const [para, setPara] = useState('')
  const [quem, setQuem] = useState<{ total: number; nomes: string[] } | null>(null)
  const [aFazer, setAFazer] = useState<'' | 'ver' | 'teste' | 'criar'>('')
  const [msg, setMsg] = useState<{ ok?: boolean; texto: string } | null>(null)
  const [envio, setEnvio] = useState<{ id: string; feitos: number; total: number } | null>(null)

  const carregar = () => fetch('/api/crm/campanhas').then(r => (r.ok ? r.json() : [])).then(setLista).catch(() => setLista([]))
  useEffect(() => {
    carregar()
    fetch('/api/crm/email-templates?ativos=1').then(r => (r.ok ? r.json() : [])).then((l: Template[]) => setTemplates(l.filter(x => !x.uso && !x.html))).catch(() => {})
  }, [])
  const mudarGrupo = (m: Partial<Grupo>) => { setGrupo(g => ({ ...g, ...m })); setQuem(null) } // a contagem antiga já não vale

  async function pedir(corpo: object) {
    const r = await fetch('/api/crm/campanhas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grupo, ...corpo }) }).catch(() => null)
    const j = (await r?.json().catch(() => ({}))) ?? {}
    return r?.ok ? j : { erro: t.cp_erro[j.error] ?? t.cp_erro.erro }
  }
  async function ver() {
    setAFazer('ver'); setMsg(null)
    const j = await pedir({ acao: 'ver' })
    setAFazer('')
    if (j.erro) setMsg({ texto: j.erro }); else setQuem(j)
  }
  async function teste() {
    setAFazer('teste'); setMsg(null)
    const j = await pedir({ acao: 'teste', para, assunto, texto })
    setAFazer('')
    setMsg(j.erro ? { texto: j.erro } : { ok: true, texto: t.cp_teste_ok })
  }
  async function criar() {
    if (!quem?.total || !confirm(t.cp_confirmar.replace('{n}', String(quem.total)))) return
    setAFazer('criar'); setMsg(null)
    const j = await pedir({ acao: 'criar', nome, assunto, texto })
    setAFazer('')
    if (j.erro) return setMsg({ texto: j.erro })
    setNome(''); setAssunto(''); setTexto(''); setQuem(null)
    await enviar(j.id, j.total)
  }
  async function enviar(id: string, total: number) {
    setEnvio({ id, feitos: 0, total }); setMsg(null)
    for (;;) {
      const r = await fetch(`/api/crm/campanhas/${id}/enviar`, { method: 'POST' }).catch(() => null)
      const j = (await r?.json().catch(() => ({}))) ?? {}
      if (!r?.ok) { setMsg({ texto: t.cp_erro[j.error] ?? t.cp_erro.erro }); break }
      setEnvio({ id, feitos: j.enviados + j.erros, total: j.total })
      if (j.erro) { setMsg({ texto: t.cp_parada.replace('{erro}', j.erro) }); break }
      if (!j.falta) { setMsg({ ok: true, texto: t.cp_fim.replace('{e}', String(j.enviados)) }); break }
    }
    setEnvio(null)
    carregar()
  }
  const resumoGrupo = (g: Partial<Grupo> = {}) =>
    [g.tipoReserva ? tb.tipos[g.tipoReserva] : t.cp_todos, g.de || g.ate ? `${g.de || '…'} – ${g.ate || '…'}` : '', g.idioma ? t.linguas[g.idioma] : ''].filter(Boolean).join(' · ')
  const ocupado = !!aFazer || !!envio

  return (
    <div className="min-h-screen bg-gray-100 font-sans">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-park-700 via-park-600 to-park-500 text-white shadow-md">
        <div className="max-w-5xl mx-auto flex items-center gap-1.5 sm:gap-3 px-3 sm:px-4 py-3">
          <Voltar className="p-1 text-white/80 hover:text-white" />
          <Link href="/portal" title="Portal" className="shrink-0">
            <Image src="/the-park-logo.png" alt="The Park" width={36} height={36} className="h-9 w-9 rounded-full ring-2 ring-white/40" />
          </Link>
          <p className="mr-auto text-lg font-bold tracking-tight">{t.cp_titulo}</p>
          <BotaoSair className="border border-white/60 hover:bg-white/10" />
          <LanguageSwitcher />
        </div>
      </header>

      <main className="p-3 sm:p-4 max-w-5xl mx-auto space-y-4">
        <section className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">{t.cp_nova}</h1>
            <p className="text-sm text-gray-500">{t.cp_nota}</p>
          </div>
          <label className="block text-xs text-gray-500">{t.cp_nome}
            <input value={nome} onChange={e => setNome(e.target.value)} maxLength={120} className={`${campo} block w-full text-gray-900`} />
          </label>

          <fieldset className="rounded-md border border-gray-200 p-3 space-y-3">
            <legend className="px-1 text-sm font-semibold text-gray-700">{t.cp_grupo}</legend>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-gray-500">{t.cp_tipo}
                <select value={grupo.tipoReserva} onChange={e => mudarGrupo({ tipoReserva: e.target.value })} className={`${campo} block text-gray-900`}>
                  <option value="">{t.cp_todos}</option>
                  {TIPOS.map(x => <option key={x} value={x}>{tb.tipos[x]}</option>)}
                </select>
              </label>
              <label className="text-xs text-gray-500">{t.cp_de}
                <input type="date" value={grupo.de} max={grupo.ate || undefined} onChange={e => mudarGrupo({ de: e.target.value })} className={`${campo} block text-gray-900`} />
              </label>
              <label className="text-xs text-gray-500">{t.cp_ate}
                <input type="date" value={grupo.ate} min={grupo.de || undefined} onChange={e => mudarGrupo({ ate: e.target.value })} className={`${campo} block text-gray-900`} />
              </label>
              <label className="text-xs text-gray-500">{t.cp_lingua}
                <select value={grupo.idioma} onChange={e => mudarGrupo({ idioma: e.target.value })} className={`${campo} block text-gray-900`}>
                  <option value="">{t.cp_todas}</option>
                  {LINGUAS.map(x => <option key={x} value={x}>{t.linguas[x]}</option>)}
                </select>
              </label>
              <button onClick={ver} disabled={ocupado} className={`${botao} border border-park-600 text-park-700 hover:bg-park-50`}>
                {aFazer === 'ver' && <Roda />}{aFazer === 'ver' ? t.cp_a_ver : t.cp_ver}
              </button>
            </div>
            {quem && (
              <div className="text-sm">
                <p className={`font-semibold ${quem.total ? 'text-gray-900' : 'text-amber-700'}`}>{quem.total ? t.cp_recebem.replace('{n}', String(quem.total)) : t.cp_erro.ninguem}</p>
                {quem.total > 0 && <p className="text-gray-500">{quem.nomes.join(', ')}{quem.total > quem.nomes.length ? ` ${t.cp_e_mais.replace('{n}', String(quem.total - quem.nomes.length))}` : ''}</p>}
              </div>
            )}
          </fieldset>

          {templates.length > 0 && (
            <label className="block text-xs text-gray-500">{t.cp_template}
              <select value="" onChange={e => { const x = templates.find(y => y._id === e.target.value); if (x) { setAssunto(x.assunto); setTexto(x.corpo) } }} className={`${campo} block text-gray-900`}>
                <option value="">—</option>
                {templates.map(x => <option key={x._id} value={x._id}>{x.nome}</option>)}
              </select>
            </label>
          )}
          <label className="block text-xs text-gray-500">{t.cp_assunto}
            <input value={assunto} onChange={e => setAssunto(e.target.value)} maxLength={300} className={`${campo} block w-full text-gray-900`} />
          </label>
          <label className="block text-xs text-gray-500">{t.cp_texto}
            <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={10} maxLength={20000} className={`${campo} block w-full text-gray-900`} />
            <span className="mt-1 block">{t.cp_campos}</span>
          </label>

          <div className="flex flex-wrap items-end gap-3 border-t border-gray-100 pt-4">
            <label className="text-xs text-gray-500">{t.cp_teste_para}
              <input type="email" value={para} onChange={e => setPara(e.target.value)} className={`${campo} block w-64 max-w-full text-gray-900`} />
            </label>
            <button onClick={teste} disabled={ocupado || !para || !assunto || !texto} className={`${botao} border border-gray-300 text-gray-700 hover:bg-gray-50`}>
              {aFazer === 'teste' && <Roda />}{aFazer === 'teste' ? t.cp_a_testar : t.cp_teste}
            </button>
            <button onClick={criar} disabled={ocupado || !quem?.total || !nome.trim() || !assunto.trim() || !texto.trim()} className={`${botao} ml-auto bg-park-600 text-white hover:bg-park-700`}>
              {aFazer === 'criar' && <Roda claro />}{aFazer === 'criar' ? t.cp_a_criar : quem?.total ? t.cp_enviar.replace('{n}', String(quem.total)) : t.cp_enviar_curto}
            </button>
          </div>
          {envio && (
            <p className="flex items-center gap-2 text-sm font-semibold text-park-700"><Roda />{t.cp_a_enviar.replace('{e}', String(envio.feitos)).replace('{t}', String(envio.total))}</p>
          )}
          {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`} role="status">{msg.texto}</p>}
        </section>

        <section className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-gray-900">{t.cp_lista}</h2>
            {lista && <BotaoExcel nome={t.cp_lista} tabela={() => [t.cp_xl, ...lista.map(c => [dia(c.createdAt), c.nome, c.assunto, resumoGrupo(c.grupo), c.criadoPor?.nome, c.total, c.enviados, c.erros])]} />}
          </div>
          {lista === null ? <div className="mx-auto my-6 h-8 w-8 rounded-full border-4 border-park-200 border-t-park-600 animate-spin" />
            : !lista.length ? <p className="py-6 text-center text-gray-400">{t.cp_vazia}</p>
            : (
              <ul className="divide-y divide-gray-100">
                {lista.map(c => (
                  <li key={c._id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <div className="mr-auto min-w-0">
                      <p className="font-semibold text-gray-900">{c.nome}</p>
                      <p className="text-sm text-gray-600 truncate">{c.assunto}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(c.createdAt).toLocaleDateString('pt-PT')} · {t.cp_por.replace('{u}', c.criadoPor?.nome || '—')} · {resumoGrupo(c.grupo)}
                      </p>
                    </div>
                    <p className="text-sm text-gray-700">
                      {t.cp_enviados.replace('{e}', String(c.enviados)).replace('{t}', String(c.total))}
                      {c.erros > 0 && <span className="text-amber-700"> · {t.cp_erros.replace('{n}', String(c.erros))}</span>}
                    </p>
                    {c.falta > 0 && (
                      <button onClick={() => enviar(c._id, c.total)} disabled={ocupado} className={`${botao} bg-park-600 text-white hover:bg-park-700`}>
                        {envio?.id === c._id && <Roda claro />}{t.cp_continuar}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
        </section>
      </main>
    </div>
  )
}
