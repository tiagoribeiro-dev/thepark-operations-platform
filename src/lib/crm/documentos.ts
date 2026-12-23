// Documentos do Cloudware ligados a uma reserva: os nomes e o email que os leva ao cliente.
import { assinatura } from './templates'

/** Pelas 2 primeiras letras do número */
export const TIPOS_DOC: Record<'pt' | 'en', Record<string, string>> = {
  pt: {
    FR: 'Fatura-recibo', FT: 'Fatura', FS: 'Fatura simplificada', NC: 'Nota de crédito', ND: 'Nota de débito', RG: 'Recibo', RC: 'Recibo',
    PF: 'Fatura pró-forma', OT: 'Orçamento', EC: 'Encomenda', DC: 'Consulta de mesa', GT: 'Guia de transporte', GR: 'Guia de remessa',
  },
  en: {
    FR: 'Invoice-receipt', FT: 'Invoice', FS: 'Simplified invoice', NC: 'Credit note', ND: 'Debit note', RG: 'Receipt', RC: 'Receipt',
    PF: 'Pro forma invoice', OT: 'Quote', EC: 'Order', DC: 'Bill', GT: 'Transport note', GR: 'Delivery note',
  },
}
export const semEspacos = (n: string) => n.replace(/\s/g, '').toUpperCase()
/** Como o Cloudware os escreve e procura: "ft01cp2026/345" -> "FT 01CP2026/345" */
export const numeroDoc = (n: string) => semEspacos(n).replace(/^([A-Z]{2})/, '$1 ')
/** Faturas feitas no Cloudware (FT, FR, FS): com uma destas na reserva, o Office não emite outra. */
export const eFatura = (numero: string) => /^F[TRS]/.test(semEspacos(numero))

/** O email que leva um documento em anexo. nome = só quando vai para o próprio cliente. */
export function emailDocumento({ numero, teste, nome, data, venda, idioma, quemEnvia }: { numero: string; teste: boolean; nome: string; data: string; venda: boolean; idioma: string; quemEnvia?: string }) {
  const en = idioma !== 'pt'
  const doc = [TIPOS_DOC[en ? 'en' : 'pt'][semEspacos(numero).slice(0, 2)], numero].filter(Boolean).join(' ')
  const primeiro = nome.trim().split(/\s+/)[0]
  const dia = data.split('-').reverse().join('/')
  const texto = en
    ? `Hi${primeiro ? ` ${primeiro}` : ''},\n\nPlease find attached the document for the ${venda ? 'purchase' : 'booking'} of ${dia}:\n${doc}\n\nIf you need anything, just reply to this email or call +351 922 219 649.\n\nKind regards,\n${assinatura(quemEnvia, idioma)}`
    : `Olá${primeiro ? ` ${primeiro}` : ''},\n\nSegue em anexo o documento da ${venda ? 'compra' : 'reserva'} de ${dia}:\n${doc}\n\nSe precisar de alguma coisa, responda a este email ou ligue para o +351 922 219 649.\n\nCom os melhores cumprimentos,\n${assinatura(quemEnvia, idioma)}`
  return { assunto: `${teste ? 'TESTE - ' : ''}${doc} | The Park VR Porto`, texto, ficheiro: `${numero.replace(/[^A-Za-z0-9]+/g, '-')}.pdf` }
}
