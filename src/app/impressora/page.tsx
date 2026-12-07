'use client'
import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { PrinterIcon } from '@heroicons/react/24/outline'
import { eGestor } from '@/lib/permissoes'
import { imprimir, useImpressora } from '@/app/components/Impressora'
import { sair } from '@/app/components/SairParado'

const TESTE = '<meta charset="utf-8"><div id="container-receipt" style="font-family:sans-serif;text-align:center"><h2>THE PARK</h2><p>Teste da impressora</p><p>ÁÉÍÓÚ ãõç 12,50 €</p><hr><p>Se lê isto, está tudo bem.</p></div>'

// Escolher o computador do balcão que imprime as faturas (liga-se uma vez e fica ligado)
export default function PaginaImpressora() {
  const eu = useSession().data?.user
  const [tentativa, setTentativa] = useState(0)
  const { estado, ultima } = useImpressora(true, tentativa)
  const [erro, setErro] = useState('')

  const ligar = async () => {
    setErro('')
    const r = await fetch('/api/impressora', { method: 'PUT' }).catch(() => null)
    if (!r?.ok) return setErro('Não deu. Entre outra vez e tente de novo.')
    setTentativa(n => n + 1)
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
            <p className="text-gray-600">Os talões saem sozinhos enquanto o Office estiver aberto neste computador.</p>
            {ultima && <p className="text-sm text-gray-500">Última: {ultima}</p>}
            <a href="/portal" className={`block ${botao}`}>Abrir o Office</a>
            <button onClick={() => imprimir(TESTE)} className="text-sm font-medium text-park-700 hover:underline">Imprimir um teste</button>
          </>
        )}
        {estado === 'desligada' && (eGestor(eu?.role) ? (
          <button onClick={ligar} className={botao}>Ligar neste computador</button>
        ) : (
          <>
            <p className="text-gray-600">Um admin ou manager tem de a ligar uma vez neste computador.</p>
            <button onClick={() => sair('/impressora')} className={botao}>Entrar com outra conta</button>
          </>
        ))}
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
      </div>
    </main>
  )
}
