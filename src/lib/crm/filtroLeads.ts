/** Um filtro da lista das leads, como vai no endereço: "new,lost" = igual a uma destas; "!new,lost" = diferente destas. */
export const lerFiltro = (texto: string | null) => ({ diferente: !!texto?.startsWith('!'), valores: (texto ?? '').replace(/^!/, '').split(',').filter(Boolean) })
export const escreverFiltro = (diferente: boolean, valores: string[]) => (diferente ? '!' : '') + valores.join(',')
