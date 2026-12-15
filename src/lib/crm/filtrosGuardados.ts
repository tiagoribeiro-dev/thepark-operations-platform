'use client'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import type { Lista } from './listasComFiltros'

// Os filtros de cada lista ficam gravados na conta da pessoa: estão lá ao voltar, noutro dia ou noutro computador.
// Só mudam quando a própria pessoa os muda ou limpa. O que se escreve na pesquisa não fica gravado.

// O que já se sabe nesta janela, para não esperar pelo servidor ao voltar a uma lista. Sair da conta recarrega a página e limpa isto.
const sabidos: Partial<Record<Lista, string>> = {}

async function pedir(vezes: number, url: string, init?: RequestInit) {
  for (let i = 1; i <= vezes; i++) {
    const r = await fetch(url, init).catch(() => null)
    if (r?.ok) return r.json()
    if (r && r.status < 500) break
    if (i < vezes) await new Promise(f => setTimeout(f, 1000 * i))
  }
  return null
}

// Um de cada vez e por ordem: com vários cliques seguidos, o que fica gravado é o último
let fila: Promise<unknown> = Promise.resolve()
const gravar = (lista: Lista, valor: string) => {
  sabidos[lista] = valor
  fila = fila.then(() => pedir(6, '/api/crm/filtros', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lista, valor }) }))
}
/** null = não se conseguiu ler */
const ler = async (lista: Lista): Promise<string | null> => {
  const r = await pedir(3, `/api/crm/filtros?lista=${lista}`)
  if (r) sabidos[lista] ??= r.valor ?? ''
  return sabidos[lista] ?? null
}

/**
 * Para as listas com os filtros no endereço. Ao abrir sem filtros nenhuns (menu, "voltar às leads"...), repõe os que a pessoa deixou.
 * Os atalhos (?atalho=1, ex. "Novas" no início) mostram os filtros do link à parte: não leem nem mudam os gravados.
 * Enquanto "pronto" for falso, a lista ainda não deve ler nada nem deixar mudar os filtros.
 */
export function useFiltrosNoEndereco(lista: Lista, chaves: readonly string[]) {
  const params = useSearchParams()
  const [falhou, setFalhou] = useState(false)
  const [, redesenhar] = useState(0)
  const soFiltros = (p: URLSearchParams) => new URLSearchParams(chaves.flatMap(k => (p.get(k) ? [[k, p.get(k)!]] : []))).toString()
  const semNada = !params.get('atalho') && !params.get('q') && !soFiltros(new URLSearchParams(params.toString()))
  const pronto = !semNada || falhou || sabidos[lista] === ''

  useEffect(() => {
    if (pronto) return
    let atual = true
    const repor = (valor: string | null) => {
      if (!atual) return
      if (valor === null) return setFalhou(true)
      if (!valor) return redesenhar(n => n + 1)
      const p = new URLSearchParams(window.location.search)
      new URLSearchParams(valor).forEach((v, k) => p.set(k, v))
      window.history.replaceState(null, '', `?${p}`)
    }
    const sabido = sabidos[lista]
    sabido === undefined ? ler(lista).then(repor) : repor(sabido)
    return () => { atual = false }
  }, [pronto, lista])

  // Quem já tinha a lista aberta com filtros antes de eles se gravarem: ficam a ser os seus
  useEffect(() => {
    const abertos = soFiltros(new URLSearchParams(window.location.search))
    if (!abertos || params.get('atalho') || sabidos[lista] !== undefined) return
    pedir(3, `/api/crm/filtros?lista=${lista}`).then(r => { if (r?.valor === null && sabidos[lista] === undefined) gravar(lista, abertos) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Chamar antes de mudar o endereço, com o endereço novo. Só grava se mudou algum filtro (pesquisar não conta). */
  const guardar = (p: URLSearchParams) => {
    const valor = soFiltros(p)
    if (!p.get('atalho') && valor !== soFiltros(new URLSearchParams(window.location.search))) gravar(lista, valor)
  }
  return { pronto, guardar }
}

/** O mesmo para as páginas que não têm os filtros no endereço: [filtros, mudar, pronto] */
export function useFiltroGuardado<T extends object>(lista: Lista, inicial: T) {
  const [valor, setValor] = useState<T>(() => (sabidos[lista] ? { ...inicial, ...JSON.parse(sabidos[lista]!) } : inicial))
  const [pronto, setPronto] = useState(sabidos[lista] !== undefined)
  useEffect(() => {
    if (pronto) return
    let atual = true
    ler(lista).then(x => {
      if (!atual) return
      if (x) setValor(v => ({ ...v, ...JSON.parse(x) }))
      setPronto(true)
    })
    return () => { atual = false }
  }, [lista, pronto])
  const mudar = (novo: Partial<T>) => {
    if (!pronto) return // senão gravava por cima dos que ainda está a ler
    const v = { ...valor, ...novo }
    setValor(v)
    gravar(lista, JSON.stringify(v))
  }
  return [valor, mudar, pronto] as const
}

/** Enquanto se leem os filtros não se pode carregar neles; só se nota se demorar */
export const A_LER_FILTROS = 'pointer-events-none opacity-60 transition-opacity delay-300'
