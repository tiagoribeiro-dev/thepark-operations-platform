// Uma lead pode estar com várias pessoas: "responsavel" é a primeira e "outrosResponsaveis" as outras (partilhado entre o browser e o servidor).
export type Pessoa = { id: string; nome: string }
type ComResponsaveis = { responsavel?: { id?: string; nome?: string } | null; outrosResponsaveis?: { id?: string; nome?: string }[] | null }

export const responsaveisDe = (l: ComResponsaveis) => [l.responsavel, ...(l.outrosResponsaveis ?? [])].filter((r): r is Pessoa => !!r?.nome)
export const nomesResponsaveis = (l: ComResponsaveis) => responsaveisDe(l).map(r => r.nome).join(', ')
/** Pesquisa das leads que estão com esta pessoa, sozinha ou com outras */
export const leadsDe = (valor: string, campo: 'id' | 'nome' = 'id') => ({ $or: [{ [`responsavel.${campo}`]: valor }, { [`outrosResponsaveis.${campo}`]: valor }] })
