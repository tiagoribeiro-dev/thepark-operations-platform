'use client'
import { useEffect, useState } from 'react'
import { signOut, useSession } from 'next-auth/react'
import { PrinterIcon } from '@heroicons/react/24/outline'
import { eGestor } from '@/lib/permissoes'

// O talão do Cloudware vem com uma moldura de 280px: aqui ocupa o rolo de 80 mm (72 mm de impressão)
const CSS = '<style>@page{margin:0}html,body{margin:0;background:#fff}#container-receipt{width:72mm!important;border:0!important}</style>'
const TESTE = '<meta charset="utf-8"><div id="container-receipt" style="font-family:sans-serif;text-align:center"><h2>THE PARK</h2><p>Teste da impressora</p><p>ÁÉÍÓÚ ãõç 12,50 €</p><hr><p>Se lê isto, está tudo bem.</p></div>'

async function imprimir(html: string) {
  document.querySelector('iframe')?.remove()
  const f = document.createElement('iframe')
  f.sandbox.add('allow-same-origin', 'allow-modals') // sem scripts
  f.style.cssText = 'position:fixed;left:-200vw;top:0;width:80mm;border:0'
  f.srcdoc = html + CSS
  await new Promise(pronto => { f.onload = pronto; document.body.append(f) })
  const d = f.contentDocument!
  const alto = Math.ceil((d.documentElement.scrollHeight * 25.4) / 96) + 5 // mm: uma folha só, do tamanho do talão
  d.body.insertAdjacentHTML('beforeend', `<style>@page{size:80mm ${alto}mm}</style>`)
  f.contentWindow!.print()
}

// Janela sempre aberta no computador do balcão: imprime as faturas feitas em qualquer aparelho.
export default function JanelaImpressora() {
  const eu = useSession().data?.user
  const [estado, setEstado] = useState<'' | 'ligada' | 'desligada' | 'sem_rede'>('')
  const [ultima, setUltima] = useState('')
  const [volta, setVolta] = useState(0)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let aberta = true
    const ver = async () => {
      while (aberta) {
        const r = await fetch('/api/impressora', { method: 'POST' }).catch(() => null)
        const j = await r?.json().catch(() => null)
        setEstado(r?.ok ? 'ligada' : r?.status === 401 ? 'desligada' : 'sem_rede')
        if (r?.status === 401) return
        if (j?.html) {
          await imprimir(j.html)
          setUltima(`${j.numero ?? ''} · ${new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`)
        }
        await new Promise(x => setTimeout(x, 5000))
      }
    }
    ver()
    return () => { aberta = false }
  }, [volta])

  const ligar = async () => {
    setErro('')
    const r = await fetch('/api/impressora', { method: 'PUT' }).catch(() => null)
    if (!r?.ok) return setErro('Não deu. Entre outra vez e tente de novo.')
    await signOut({ redirect: false }) // esta janela fica sempre aberta: não pode ficar com a conta de ninguém
    setVolta(v => v + 1)
  }

  const botao = 'w-full py-4 text-lg font-bold rounded-2xl bg-park-600 text-white hover:bg-park-700'
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-md border border-gray-100 p-8 text-center space-y-4">
        <PrinterIcon className={`h-16 w-16 mx-auto ${estado === 'ligada' ? 'text-park-600' : 'text-gray-300'}`} />
        <h1 role="status" className="text-2xl font-bold text-gray-900">
          {estado === 'ligada' ? 'Impressora ligada' : estado === 'desligada' ? 'Impressora por ligar' : estado === 'sem_rede' ? 'Sem ligação, a tentar outra vez' : 'A ligar...'}
        </h1>
        {estado === 'ligada' && (
          <>
            <p className="text-gray-600">Deixe esta janela aberta. As faturas imprimem-se sozinhas.</p>
            {ultima && <p className="text-sm text-gray-500">Última: {ultima}</p>}
            <button onClick={() => imprimir(TESTE)} className="text-sm font-medium text-park-700 hover:underline">Imprimir um teste</button>
          </>
        )}
        {estado === 'desligada' && (eGestor(eu?.role) ? (
          <button onClick={ligar} className={botao}>Ligar neste computador</button>
        ) : (
          <>
            <p className="text-gray-600">Um admin ou manager tem de a ligar uma vez neste computador.</p>
            <a href="/?callbackUrl=/impressora" className={`block ${botao}`}>Entrar</a>
          </>
        ))}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </div>
    </main>
  )
}
