'use client'
import { useEffect, useState } from 'react'
import { StarIcon } from '@heroicons/react/24/solid'

const GOOGLE = 'https://search.google.com/local/writereview?placeid=ChIJidI6ZjlvJA0RwaooVciB1lk'
const TEXTOS = {
  pt: {
    titulo: (n: string) => `Obrigado pela visita${n ? `, ${n}` : ''}!`, pergunta: 'Que nota dás à tua experiência?', nota: (n: number) => `Nota ${n} de 5`,
    comentario: 'Queres contar-nos mais? (opcional)', enviar: 'Enviar', aEnviar: 'A enviar...', escolhe: 'Escolhe uma nota de 1 a 5.',
    obrigado: 'Obrigado pela tua resposta!', mau: 'Lamentamos que não tenha corrido como esperavas. Vamos ver o que aconteceu.',
    google: 'A tua opinião no Google ajuda outras pessoas a conhecer-nos.', botaoGoogle: 'Deixar uma avaliação no Google', mudar: 'Mudar a resposta',
    naoEncontrado: 'Não encontrámos este inquérito. Confirma o link do email.', erro: 'Não foi possível enviar. Tenta outra vez.',
  },
  en: {
    titulo: (n: string) => `Thank you for visiting${n ? `, ${n}` : ''}!`, pergunta: 'How would you rate your experience?', nota: (n: number) => `${n} out of 5`,
    comentario: 'Anything else you would like to tell us? (optional)', enviar: 'Send', aEnviar: 'Sending...', escolhe: 'Choose a rating from 1 to 5.',
    obrigado: 'Thank you for your answer!', mau: 'We are sorry it was not what you expected. We will look into what happened.',
    google: 'Your review on Google helps other people find us.', botaoGoogle: 'Leave a review on Google', mudar: 'Change my answer',
    naoEncontrado: 'We could not find this survey. Please check the link in the email.', erro: 'Could not send. Please try again.',
  },
}

// A nota só se guarda ao carregar em Enviar (os filtros de email abrem os links sozinhos)
export default function Inquerito({ token, notaDoLink }: { token: string; notaDoLink: number | null }) {
  const [dados, setDados] = useState<{ nome: string; idioma: string } | null | 'nao'>(null)
  const [nota, setNota] = useState<number | null>(notaDoLink)
  const [comentario, setComentario] = useState('')
  const [estado, setEstado] = useState<'' | 'a_enviar' | 'enviado' | 'erro'>('')
  useEffect(() => {
    fetch(`/api/inquerito?token=${encodeURIComponent(token)}`).then(r => (r.ok ? r.json() : null)).then(j => {
      if (!j) return setDados('nao')
      setDados(j)
      if (j.nota && !notaDoLink) setNota(j.nota)
      if (j.comentario) setComentario(j.comentario)
    }).catch(() => setDados('nao'))
  }, [token, notaDoLink])

  const t = dados && dados !== 'nao' && dados.idioma !== 'pt' ? TEXTOS.en : TEXTOS.pt
  if (dados === null) return <div className="mx-auto h-8 w-8 rounded-full border-4 border-park-200 border-t-park-600 animate-spin" aria-label="..." />
  if (dados === 'nao') return <p className="text-center text-gray-700">{t.naoEncontrado}</p>

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nota) return
    setEstado('a_enviar')
    const r = await fetch('/api/inquerito', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, nota, comentario }) }).catch(() => null)
    setEstado(r?.ok ? 'enviado' : 'erro')
  }

  if (estado === 'enviado') return (
    <div className="text-center space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">{t.obrigado}</h1>
      {nota! <= 3 && <p className="text-gray-700">{t.mau}</p>}
      <p className="text-gray-600">{t.google}</p>
      <a href={GOOGLE} target="_blank" rel="noopener" className="block w-full py-3 rounded-2xl font-semibold bg-park-600 text-white hover:bg-park-700">{t.botaoGoogle}</a>
      <button type="button" onClick={() => setEstado('')} className="text-sm text-gray-500 underline">{t.mudar}</button>
    </div>
  )

  return (
    <form onSubmit={enviar} className="space-y-5">
      <div className="text-center space-y-1">
        <h1 className="text-2xl font-bold text-gray-900">{t.titulo(dados.nome)}</h1>
        <p className="text-gray-600">{t.pergunta}</p>
      </div>
      <div className="flex justify-center gap-1" role="radiogroup" aria-label={t.pergunta}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" role="radio" aria-checked={nota === n} aria-label={t.nota(n)} onClick={() => setNota(n)} className="p-1 rounded-lg focus:outline-none focus:ring-2 focus:ring-park-500">
            <StarIcon className={`h-11 w-11 ${nota && n <= nota ? 'text-amber-400' : 'text-gray-200'}`} />
          </button>
        ))}
      </div>
      <label className="block space-y-1">
        <span className="text-sm text-gray-700">{t.comentario}</span>
        <textarea value={comentario} onChange={e => setComentario(e.target.value)} maxLength={1000} rows={3} className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-park-500" />
      </label>
      {estado === 'erro' && <p className="text-sm text-rose-600">{t.erro}</p>}
      <button type="submit" disabled={!nota || estado === 'a_enviar'} className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold bg-park-600 text-white hover:bg-park-700 disabled:opacity-50">
        {estado === 'a_enviar' ? <><span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden />{t.aEnviar}</> : t.enviar}
      </button>
      {!nota && <p className="text-center text-xs text-gray-500">{t.escolhe}</p>}
    </form>
  )
}
