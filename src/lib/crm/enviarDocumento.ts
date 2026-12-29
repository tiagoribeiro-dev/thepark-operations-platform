// Manda ao cliente o PDF de um documento do Cloudware (só servidor).
import Booking from '@/models/crm/Booking'
import Cliente from '@/models/crm/Cliente'
import { emailDocumento, semEspacos } from './documentos'
import { enderecos, enviarEmail } from './email'
import { pdfDocumento } from './faturacao'
import { registarHistorico } from './historico'

type Autor = { id: string; nome: string }

/** Devolve false se o Cloudware não der o PDF; se o email falhar, dá erro. */
export async function enviarDocumento(b: any, d: { id: number; numero: string; modo: string }, para: string[], autor: Autor): Promise<boolean> {
  const pdf = await pdfDocumento(d.id, d.modo)
  if (!pdf.ok || !pdf.headers.get('content-type')?.includes('pdf')) return false
  const idioma = b.cliente ? ((await Cliente.findById(b.cliente).select('idioma').lean<any>())?.idioma ?? 'pt') : 'pt'
  const doProprio = para.length === 1 && para[0].toLowerCase() === b.emailCliente
  const { ficheiro, ...m } = emailDocumento({ numero: d.numero, teste: d.modo !== 'normal', nome: doProprio ? b.nomeCliente : '', data: b.data, venda: b.tipo === 'sale', idioma, quemEnvia: autor.nome })
  await enviarEmail({ para: para.join(', '), ...m, anexos: [{ filename: ficheiro, content: Buffer.from(await pdf.arrayBuffer()), contentType: 'application/pdf' }] })
  // Já foi: uma falha no histórico não pode dizer que não foi (enviavam outra vez)
  await registarHistorico('booking', String(b._id), 'alterado', autor, [{ campo: 'documento enviado', de: null, para: `${d.numero} → ${para.join(', ')}` }]).catch(e => console.error('Documento enviado, mas sem histórico:', e))
  return true
}

/** Em conta-corrente a fatura, a nota de crédito e cada recibo seguem logo para o cliente (o email da empresa, ou o da reserva). */
export async function enviarDaConta(id: string, docs: { id: number; number: string }[], modo: string, autor: Autor) {
  const daConta = docs.filter(d => /^(FT|NC|RG)/.test(semEspacos(d.number)))
  if (modo !== 'normal' || !daConta.length) return
  const b: any = await Booking.findById(id).lean()
  const para = enderecos(b?.empresa?.email || b?.emailCliente)
  if (!para?.length) return
  for (const d of daConta) {
    const foi = await enviarDocumento(b, { id: d.id, numero: d.number, modo }, para, autor).catch(e => { console.error(`${d.number} não foi por email:`, e?.message ?? e); return false })
    if (!foi) await registarHistorico('booking', id, 'alterado', autor, [{ campo: 'documento enviado', de: null, para: `${d.number}: não foi enviado` }])
  }
}
