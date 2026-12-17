'use client'
import { useState, type RefObject } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { paginaHtml } from '@/lib/crm/templates'
import { porLargura } from './email-templates/ficheiros'

const LARGURAS = [80, 150, 300, 600]
const TXT = {
  pt: { tamanho: 'Tamanho da imagem:', tirar: 'Tirar a imagem' },
  en: { tamanho: 'Image size:', tirar: 'Remove image' },
}

/** Um email com imagens e cores, tal como o cliente o recebe: clica-se no texto e escreve-se por cima, ou numa imagem para lhe mudar o tamanho.
 *  O `html` só conta ao abrir; para mostrar outro email, muda-se a `key`. aoMudar recebe o HTML e a versão só com texto. */
export default function EmailHtml({ html, titulo, aoMudar, moldura }: {
  html: string; titulo: string; aoMudar: (html: string, texto: string) => void; moldura?: RefObject<HTMLIFrameElement>
}) {
  const { language } = useLanguage()
  const t = TXT[language === 'en' ? 'en' : 'pt']
  const [pagina] = useState(() => paginaHtml(html))
  const [imagem, setImagem] = useState<HTMLImageElement | null>(null)
  const mexer = (como: (img: HTMLImageElement) => void) => {
    const d = imagem?.ownerDocument
    if (!imagem || !d) return
    como(imagem)
    d.dispatchEvent(new Event('input')) // para guardar a mudança
  }

  const abrir = (f: HTMLIFrameElement) => {
    const d = f.contentDocument
    if (!d) return
    const avisar = () => aoMudar(
      Array.from(d.head.querySelectorAll('style'), s => s.outerHTML).join('') + d.body.innerHTML,
      d.body.innerText.replace(/\s*\n\s*\n\s*/g, '\n\n').trim(),
    )
    d.documentElement.style.zoom = String(Math.min(1, d.documentElement.clientWidth / d.documentElement.scrollWidth)) // cabe todo no painel; não vai no email
    d.body.contentEditable = 'true'
    d.addEventListener('input', avisar)
    d.addEventListener('click', e => {
      const alvo = e.target as HTMLElement
      setImagem(alvo.tagName === 'IMG' ? alvo as HTMLImageElement : null)
    })
    // Só entra texto: o que se copia do Word ou de outro site trazia letras e imagens que estragavam o email
    d.addEventListener('paste', e => { e.preventDefault(); d.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '') })
    d.addEventListener('drop', e => e.preventDefault())
    avisar()
  }

  // Sem allow-scripts: nada do que venha no email consegue correr aqui
  return (
    <div>
      {imagem?.isConnected && (
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5 text-xs text-gray-700">
          <span>{t.tamanho}</span>
          {LARGURAS.map(n => <button key={n} type="button" onClick={() => mexer(i => porLargura(i, n))} className="px-2.5 py-1 rounded-full bg-gray-100 hover:bg-park-100">{n} px</button>)}
          <button type="button" onClick={() => { mexer(i => i.remove()); setImagem(null) }} className="px-2.5 py-1 rounded-full text-red-700 hover:bg-red-50">{t.tirar}</button>
        </div>
      )}
      <iframe ref={moldura} title={titulo} srcDoc={pagina} sandbox="allow-same-origin" onLoad={e => abrir(e.currentTarget)} className="block w-full h-[60vh] resize-y border border-gray-300 rounded-md bg-white" />
    </div>
  )
}
