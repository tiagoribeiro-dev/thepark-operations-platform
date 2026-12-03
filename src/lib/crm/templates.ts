// Campos que se podem usar nos templates de email (partilhado entre o browser e o servidor).

export const CAMPOS_TEMPLATE: { campo: string; descricao: string }[] = [
  { campo: 'nome', descricao: 'Nome do cliente' },
  { campo: 'apelido', descricao: 'Apelido' },
  { campo: 'numero', descricao: 'Nº da Enquiry (ENQ-…)' },
  { campo: 'data', descricao: 'Play Date (dd/mm/aaaa)' },
  { campo: 'hora', descricao: 'Preferred Experience Time' },
  { campo: 'pessoas', descricao: 'Nº de pessoas' },
  { campo: 'empresa', descricao: 'Empresa' },
  { campo: 'pacote', descricao: 'Package' },
  { campo: 'responsavel', descricao: 'Owner (quem trata do pedido)' },
]

type DadosEnquiry = {
  nome?: string; apelido?: string; numero?: string; dataPretendida?: string; horaPretendida?: string
  pessoas?: number; empresa?: string; pacote?: string; responsavel?: { nome?: string }
}

/** Troca {{campo}} pelos dados da Enquiry. Campos desconhecidos ficam como estão. */
export function preencherTemplate(texto: string, e: DadosEnquiry): string {
  const valores: Record<string, string> = {
    nome: e.nome ?? '',
    apelido: e.apelido ?? '',
    numero: e.numero ?? '',
    data: e.dataPretendida ? e.dataPretendida.split('-').reverse().join('/') : '',
    hora: e.horaPretendida ?? '',
    pessoas: e.pessoas ? String(e.pessoas) : '',
    empresa: e.empresa ?? '',
    pacote: e.pacote ?? '',
    responsavel: e.responsavel?.nome ?? '',
  }
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (todo, campo) => (campo in valores ? valores[campo] : todo))
}

/** Garante que o assunto leva o nº da Enquiry, ex. "Orçamento [ENQ-000001]". As respostas do cliente
 *  mantêm o assunto, e é assim que as encontramos na caixa de correio. */
export function assuntoComNumero(assunto: string, numero: string): string {
  return assunto.includes(numero) ? assunto : `${assunto.trim()} [${numero}]`
}
