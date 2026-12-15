'use client'
import { useState, type RefObject } from 'react'
import { paginaHtml } from '@/lib/crm/templates'

/** Um email com imagens e cores, tal como o cliente o recebe: clica-se no texto e escreve-se por cima.
 *  O `html` só conta ao abrir; para mostrar outro email, muda-se a `key`. aoMudar recebe o HTML e a versão só com texto. */
export default function EmailHtml({ html, titulo, aoMudar, moldura }: {
  html: string; titulo: string; aoMudar: (html: string, texto: string) => void; moldura?: RefObject<HTMLIFrameElement>
}) {
  const [pagina] = useState(() => paginaHtml(html))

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
    // Só entra texto: o que se copia do Word ou de outro site trazia letras e imagens que estragavam o email
    d.addEventListener('paste', e => { e.preventDefault(); d.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '') })
    d.addEventListener('drop', e => e.preventDefault())
    avisar()
  }

  // Sem allow-scripts: nada do que venha no email consegue correr aqui
  return <iframe ref={moldura} title={titulo} srcDoc={pagina} sandbox="allow-same-origin" onLoad={e => abrir(e.currentTarget)} className="block w-full h-[60vh] resize-y border border-gray-300 rounded-md bg-white" />
}
