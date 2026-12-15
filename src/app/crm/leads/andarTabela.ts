import { useEffect, useState, type RefObject } from 'react'

/** Para uma tabela mais larga do que o ecrã: diz se ainda há colunas escondidas de cada lado, e anda quase um ecrã para lá. */
export function useAndarTabela(caixa: RefObject<HTMLDivElement>) {
  const [lados, setLados] = useState({ esquerda: false, direita: false })
  useEffect(() => {
    const el = caixa.current!
    const ver = () => {
      const esquerda = el.scrollLeft > 2, direita = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
      setLados(l => (l.esquerda === esquerda && l.direita === direita ? l : { esquerda, direita }))
    }
    const tamanho = new ResizeObserver(ver)
    tamanho.observe(el)
    tamanho.observe(el.firstElementChild!)
    el.addEventListener('scroll', ver, { passive: true })
    return () => { tamanho.disconnect(); el.removeEventListener('scroll', ver) }
  }, [caixa])
  return { ...lados, andar: (sentido: 1 | -1) => caixa.current?.scrollBy({ left: sentido * caixa.current.clientWidth * 0.7, behavior: 'smooth' }) }
}
