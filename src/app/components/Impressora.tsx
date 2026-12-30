'use client'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// Imprimir os talões no computador do balcão (o que foi ligado em /impressora). Qualquer página do Office aberta nele
// serve: os talões feitos aí saem logo e os feitos noutros aparelhos em poucos segundos.

const VER_JA = 'ver-impressora'
const AQUI = 'imprime-aqui' // este browser é o que imprime: os outros escusam de perguntar
const esperar = (ms: number) => new Promise(x => setTimeout(x, ms))

/** Acabou de sair uma fatura: se for este o computador que imprime, imprime já. */
export const imprimirJa = () => window.dispatchEvent(new Event(VER_JA))

// O talão do Cloudware vem com uma moldura de 280px: aqui ocupa o rolo de 80 mm (72 mm de impressão)
const CSS = '<style>@page{margin:0}html,body{margin:0;background:#fff}#container-receipt{width:72mm!important;margin:0 auto!important;border:0!important}</style>'

export async function imprimir(html: string) {
  document.getElementById('talao')?.remove()
  const f = document.createElement('iframe')
  f.id = 'talao'
  f.sandbox.add('allow-same-origin', 'allow-modals') // sem scripts
  f.style.cssText = 'position:fixed;left:-200vw;top:0;width:80mm;border:0'
  f.srcdoc = html + CSS
  await new Promise(pronto => { f.onload = pronto; document.body.append(f) })
  const d = f.contentDocument!
  // Uma folha só, do tamanho do talão (em mm). Nunca mais larga do que alta: o Windows virava-a de lado
  const alto = Math.max(100, Math.ceil((d.documentElement.scrollHeight * 25.4) / 96) + 5)
  d.body.insertAdjacentHTML('beforeend', `<style>@page{size:80mm ${alto}mm}</style>`)
  f.contentWindow!.print()
}

/** Vai buscar talões à fila e imprime-os. Se este não for o computador do balcão, pergunta uma vez e para. */
export function useImpressora(ativa: boolean, tentativa = 0) {
  const [estado, setEstado] = useState<'' | 'ligada' | 'desligada' | 'sem_rede'>('')
  const [ultima, setUltima] = useState('')

  useEffect(() => {
    if (!ativa) return
    let aberta = true
    let pedido = false
    let acordar = () => {}
    const verJa = () => { pedido = true; acordar() }
    window.addEventListener(VER_JA, verJa)

    const ver = async () => {
      while (aberta) {
        pedido = false
        const r = await fetch('/api/impressora', { method: 'POST', signal: AbortSignal.timeout(40_000) }).catch(() => null)
        const j = await r?.json().catch(() => null)
        setEstado(r?.ok ? 'ligada' : r?.status === 401 ? 'desligada' : 'sem_rede')
        if (r?.ok) localStorage.setItem(AQUI, '1')
        if (r?.status === 401) return localStorage.removeItem(AQUI)
        if (j?.html) {
          await imprimir(j.html).catch(e => console.error('Erro ao imprimir:', e))
          setUltima(`${j.numero ?? ''} · ${new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`)
          await esperar(2000) // pode haver mais, mas um de cada vez
        } else if (!pedido) await Promise.race([esperar(5000), new Promise<void>(x => { acordar = x })])
      }
    }
    ver()
    return () => {
      aberta = false
      window.removeEventListener(VER_JA, verJa)
    }
  }, [ativa, tentativa])

  return { estado, ultima }
}

/** Em todas as páginas menos nas dos clientes (e na própria /impressora, que já o faz). */
export default function Impressora() {
  const caminho = usePathname()
  useImpressora(typeof window !== 'undefined' && !!localStorage.getItem(AQUI) && !/^\/(checkin|pre-reserva|reserva\/|impressora)/.test(caminho))
  return null
}
