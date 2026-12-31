'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { MagnifyingGlassIcon, PrinterIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { eGestor } from '@/lib/permissoes'
import { imprimir, useImpressora } from '@/app/components/Impressora'
import { sair } from '@/app/components/SairParado'
import Voltar from '@/app/components/Voltar'
import { EscolherImpressora } from '@/app/bookings/Loja'

type Estado = { programa: boolean; ligada: boolean; lista: { ip: string; nome: string }[]; aProcurar: boolean; encontradas: string[] | null; falhou: string }

const TESTE = '<meta charset="utf-8"><div id="container-receipt" style="font-family:sans-serif;text-align:center"><h2>THE PARK</h2><p>Teste da impressora</p><p>ÁÉÍÓÚ ãõç 12,50 €</p><hr><p>Se lê isto, está tudo bem.</p></div>'
const NOMES = ['Receção', 'Bar']
const pedir = (url: string, method: string, corpo: object) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).catch(() => null)

// Ligar o computador que imprime (uma vez) e escolher as impressoras da rede
export default function PaginaImpressoras() {
  const { data, status } = useSession()
  const gestor = eGestor(data?.user?.role)
  const [tentativa, setTentativa] = useState(0)
  const browser = useImpressora(true, tentativa)
  const [e, setE] = useState<Estado | null>(null)
  const [descarregado, setDescarregado] = useState(false)
  const [testada, setTestada] = useState('')
  const [novo, setNovo] = useState('')
  const [erro, setErro] = useState('')

  const mexeu = useRef(Date.now())

  const ver = useCallback(async (parada = false) => {
    const r = await fetch(`/api/crm/impressoras${parada ? '?parada=1' : ''}`).catch(() => null)
    const j = r?.ok ? await r.json().catch(() => null) : null
    if (j) setE(j)
  }, [])
  useEffect(() => {
    if (!gestor) return
    ver()
    // Esquecida aberta gastava o limite de pedidos da Vercel: ao fim de 5 minutos sem carregar em nada, vê só de minuto a minuto
    let vista = Date.now()
    const id = setInterval(() => {
      const parada = Date.now() - mexeu.current > 5 * 60_000
      if (document.hidden || (parada && Date.now() - vista < 60_000)) return
      vista = Date.now()
      ver(parada)
    }, 3000)
    return () => clearInterval(id)
  }, [gestor, ver])

  const fazer = async (method: string, corpo: object) => {
    mexeu.current = Date.now()
    setErro('')
    const r = await pedir('/api/crm/impressoras', method, corpo)
    if (!r?.ok) setErro((await r?.json().catch(() => null))?.error ?? 'Não deu. Tente outra vez.')
    await ver()
    return !!r?.ok
  }
  const guardar = (lista: Estado['lista']) => fazer('PUT', { lista })
  const juntar = (ip: string) => guardar([...e!.lista, { ip, nome: NOMES.find(n => !e!.lista.some(x => x.nome === n)) ?? `Impressora ${e!.lista.length + 1}` }])
  const testar = async (ip: string) => {
    if (!(await fazer('POST', { ip }))) return
    setTestada(ip)
    setTimeout(() => setTestada(''), 6000)
  }

  const instalar = async () => {
    mexeu.current = Date.now()
    if (e?.ligada && !confirm('Já há um computador a imprimir. Passa a ser este?')) return
    setErro('')
    const programa = await fetch('/impressoras.ps1').then(r => (r.ok ? r.text() : '')).catch(() => '')
    const r = programa.includes('__CHAVE__') ? await pedir('/api/impressora', 'PUT', { programa: true }) : null
    const chave = r?.ok ? (await r.json()).chave : ''
    if (!chave) return setErro('Não deu. Entre outra vez e tente de novo.')
    const a = document.createElement('a')
    // Com BOM, senão o PowerShell troca os acentos
    a.href = URL.createObjectURL(new Blob(['﻿', programa.replace('__SITE__', window.location.origin).replace('__CHAVE__', chave)]))
    a.download = 'impressoras-the-park.ps1'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    setDescarregado(true)
    await ver()
  }
  const ligarBrowser = async () => {
    setErro('')
    const r = await pedir('/api/impressora', 'PUT', {})
    if (!r?.ok) return setErro('Não deu. Entre outra vez e tente de novo.')
    setTentativa(n => n + 1)
    await ver()
  }

  const botao = 'w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700 disabled:opacity-50'
  const link = 'text-sm font-medium text-park-700 hover:underline'
  const pequeno = 'px-3 py-2 text-sm font-semibold rounded-full border border-park-200 text-park-800 hover:border-park-500 disabled:opacity-50'
  const pronta = !!e?.programa && e.ligada
  const porBrowser = browser.estado === 'ligada'
  const livres = e?.encontradas?.filter(ip => !e.lista.some(x => x.ip === ip)) ?? []

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-3xl shadow-md border border-gray-100 p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <Voltar className="p-1 text-gray-400 hover:text-gray-700" />
          <h1 className="text-2xl font-bold text-gray-900 mr-auto">Impressoras</h1>
          <PrinterIcon className={`h-9 w-9 ${pronta || porBrowser ? 'text-park-600' : 'text-gray-300'}`} />
        </div>

        {porBrowser && (
          <>
            <p role="status" className="text-gray-700">Este computador imprime os talões enquanto o Office estiver aberto nele.</p>
            {browser.ultima && <p className="text-sm text-gray-500">Última: {browser.ultima}</p>}
            <button onClick={() => imprimir(TESTE)} className={link}>Imprimir um teste</button>
          </>
        )}

        {!gestor ? (
          !porBrowser && status !== 'loading' && (
            <>
              <p className="text-gray-700">Só um admin ou manager mexe nas impressoras.</p>
              <button onClick={() => sair('/impressora')} className={botao}>Entrar com outra conta</button>
            </>
          )
        ) : !e ? (
          <p role="status" className="text-gray-500">A carregar...</p>
        ) : pronta ? (
          <>
            <p role="status" className="rounded-xl bg-park-50 text-park-800 px-4 py-3 font-medium">O programa está ligado.</p>
            {e.lista.length > 0 && (
              <ul className="space-y-2">
                {e.lista.map((x, i) => (
                  <li key={x.ip} className="flex items-center gap-2 rounded-2xl border border-gray-200 p-3">
                    <div className="min-w-0 mr-auto">
                      <input
                        key={x.nome} defaultValue={x.nome} maxLength={30} aria-label={`Nome da impressora ${x.ip}`}
                        onKeyDown={ev => ev.key === 'Enter' && ev.currentTarget.blur()}
                        onBlur={ev => {
                          const nome = ev.target.value.trim()
                          if (!nome) ev.target.value = x.nome
                          else if (nome !== x.nome) guardar(e.lista.map(y => (y.ip === x.ip ? { ...y, nome } : y)))
                        }}
                        className="w-full font-bold text-gray-900 rounded-lg px-2 py-1 border border-transparent hover:border-gray-200 focus:border-park-500 focus:outline-none"
                      />
                      <p className="px-2 text-xs text-gray-500">{x.ip}{i === 0 && e.lista.length > 1 ? ' · a que sai se ninguém escolher' : ''}</p>
                    </div>
                    <button onClick={() => testar(x.ip)} disabled={testada === x.ip} className={pequeno}>{testada === x.ip ? 'Enviado' : 'Testar'}</button>
                    <button onClick={() => guardar(e.lista.filter(y => y !== x))} aria-label={`Tirar ${x.nome}`} className="p-1 text-gray-400 hover:text-red-600"><XMarkIcon className="h-5 w-5" /></button>
                  </li>
                ))}
              </ul>
            )}
            {e.lista.length > 1 && (
              <div className="rounded-2xl bg-gray-50 p-3 space-y-2">
                <p className="text-sm text-gray-600">Cada computador ou tablet escolhe onde saem os seus talões. Este fica com:</p>
                <EscolherImpressora />
              </div>
            )}
            {e.falhou && <p role="alert" className="text-sm text-red-700">A impressora {e.falhou} não respondeu. Veja se está ligada e na mesma rede deste computador.</p>}

            <button onClick={() => fazer('POST', {})} disabled={e.aProcurar} className={`${botao} flex items-center justify-center gap-2`}>
              <MagnifyingGlassIcon className="h-6 w-6" />{e.aProcurar ? 'A procurar na rede...' : 'Procurar impressoras'}
            </button>
            {e.encontradas && !livres.length && <p className="text-sm text-gray-600">{e.encontradas.length ? 'Não há mais nenhuma na rede.' : 'Não encontrei nenhuma. Veja se estão ligadas e na mesma rede do computador das impressoras.'}</p>}
            {livres.length > 0 && (
              <ul className="space-y-2">
                {livres.map(ip => (
                  <li key={ip} className="flex items-center gap-2 rounded-2xl border-2 border-dashed border-park-200 p-3">
                    <span className="mr-auto px-2 font-bold text-gray-900">{ip}</span>
                    <button onClick={() => testar(ip)} disabled={testada === ip} className={pequeno}>{testada === ip ? 'Enviado' : 'Testar'}</button>
                    <button onClick={() => juntar(ip)} className={pequeno}>Usar esta</button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={async ev => { ev.preventDefault(); if (await juntar(novo.trim())) setNovo('') }} className="flex gap-2">
              <input value={novo} onChange={ev => setNovo(ev.target.value)} placeholder="Ou escreva o IP (ex. 10.10.0.234)" aria-label="IP da impressora" inputMode="decimal" className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-200 rounded-full focus:outline-none focus:ring-2 focus:ring-park-500" />
              <button disabled={!novo.trim()} className={pequeno}>Juntar</button>
            </form>
            <button onClick={instalar} className={link}>Mudar de computador</button>
          </>
        ) : (
          <>
            {e.programa && !descarregado && <p role="status" className="rounded-xl bg-amber-50 text-amber-800 px-4 py-3">O programa está fechado. Ligue o computador das impressoras, ou descarregue-o outra vez.</p>}
            <ol className="list-decimal pl-5 space-y-2 text-gray-700">
              <li>No computador da receção (Windows, ligado à rede das impressoras), descarregue o programa.</li>
              <li>Abra a pasta das transferências, carregue com o botão direito em <b>impressoras-the-park</b> (o mais recente) e escolha <b>Executar com o PowerShell</b>. Se aparecer um aviso de segurança, escreva <b>R</b> e carregue em Enter. Quando o Windows pedir autorização, carregue em <b>Sim</b>.</li>
              <li>A janela diz «instalado» e fecha-se. A partir daí basta o computador estar ligado, mesmo sem ninguém entrar no Windows. Ele também deixa de adormecer sozinho.</li>
              <li>Volte aqui: esta página avança sozinha.</li>
            </ol>
            <button onClick={instalar} className={botao}>{descarregado ? 'Descarregar outra vez' : 'Descarregar o programa'}</button>
            {descarregado && <p role="status" className="text-sm text-gray-600">À espera que abram o programa...</p>}
            {!porBrowser && <button onClick={ligarBrowser} className={link}>Não deu? Imprimir por este browser</button>}
          </>
        )}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        <a href="/portal" className={`block text-center ${link}`}>Abrir o Office</a>
      </div>
    </main>
  )
}
