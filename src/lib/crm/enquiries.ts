// Validação e regras das Enquiries (pedidos de orçamento).
import Cliente from '@/models/crm/Cliente'
import Enquiry from '@/models/crm/Enquiry'
import { FASES, TIPOS_EVENTO, ORIGENS_ENQUIRY, MOTIVOS_PERDA } from '@/models/crm/Enquiry'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/
const IDIOMAS = ['pt', 'en', 'es', 'fr', 'nl']

const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const umDe = <T extends readonly string[]>(lista: T, v: unknown, padrao: T[number] | '') =>
  (lista as readonly unknown[]).includes(v) ? (v as T[number]) : padrao
const bool = (v: unknown) => v === true
const comFormato = (re: RegExp, v: unknown) => (typeof v === 'string' && re.test(v) ? v : '')

/** Só os campos que o utilizador pode escrever. Devolve { dados } ou { erro }. */
export function validarEnquiry(b: any) {
  if (!b || typeof b !== 'object') return { erro: 'invalido' as const }
  const email = txt(b.email, 200).toLowerCase()
  if (email && !EMAIL.test(email)) return { erro: 'email' as const }
  const pessoas = Number(b.pessoas)
  const dados = {
    fase: umDe(FASES, b.fase, 'new'),
    motivoPerda: umDe(MOTIVOS_PERDA, b.motivoPerda, ''),
    motivoPerdaTexto: txt(b.motivoPerdaTexto, 1000),
    nome: txt(b.nome, 80),
    apelido: txt(b.apelido, 80),
    email,
    telefone: txt(b.telefone, 30),
    dataNascimento: comFormato(DATA, b.dataNascimento),
    idioma: IDIOMAS.includes(b.idioma) ? String(b.idioma) : 'pt',
    tipoCliente: b.tipoCliente === 'B2B' ? 'B2B' : 'B2C',
    empresa: txt(b.empresa, 200),
    origem: umDe(ORIGENS_ENQUIRY, b.origem, 'other'),
    comentario: txt(b.comentario, 10000),
    notas: txt(b.notas, 10000),
    dataPrimeiroContacto: comFormato(DATA, b.dataPrimeiroContacto),
    dataLimite: comFormato(DATA, b.dataLimite),
    tipoEvento: umDe(TIPOS_EVENTO, b.tipoEvento, ''),
    dataPretendida: comFormato(DATA, b.dataPretendida),
    horaPretendida: comFormato(HORA, b.horaPretendida),
    pessoas: Number.isFinite(pessoas) && pessoas >= 0 ? Math.min(10000, Math.round(pessoas)) : 0,
    pacote: txt(b.pacote, 200),
    formulaBar: txt(b.formulaBar, 200),
    catering: bool(b.catering),
    formulaCatering: txt(b.formulaCatering, 200),
    nachos: bool(b.nachos),
    boloProprio: bool(b.boloProprio),
    salaReunioes: bool(b.salaReunioes),
    duracaoSala: txt(b.duracaoSala, 50),
    montagemSala: txt(b.montagemSala, 100),
    giftcard: txt(b.giftcard, 100),
    voucher: txt(b.voucher, 100),
  }
  if (!dados.nome || (!dados.email && !dados.telefone)) return { erro: 'obrigatorio' as const }
  if (dados.fase !== 'lost') {
    dados.motivoPerda = ''
    dados.motivoPerdaTexto = ''
  }
  return { dados }
}
export type DadosEnquiry = NonNullable<ReturnType<typeof validarEnquiry>['dados']>

/** Título como no Salesforce: "tipo - Matosinhos - Porto - dd-mm-aa - Nome Apelido" */
export function tituloEnquiry(d: Pick<DadosEnquiry, 'tipoEvento' | 'dataPretendida' | 'nome' | 'apelido'>) {
  const data = d.dataPretendida ? d.dataPretendida.split('-').reverse().map((p, i) => (i === 2 ? p.slice(2) : p)).join('-') : ''
  return [d.tipoEvento || 'lead', 'Matosinhos - Porto', data, [d.nome, d.apelido].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(' - ')
}

/** O que se grava quando a lead muda de fase (de onde veio, quando, e se já foi contactada). */
export function mudancaDeFase(antes: { fase: string; contactadaEm?: Date }, fase: string) {
  if (antes.fase === fase) return {}
  const agora = new Date()
  return {
    fase, faseAnterior: antes.fase, faseDesde: agora,
    ...(!antes.contactadaEm && fase !== 'new' && fase !== 'lost' ? { contactadaEm: agora } : {}),
  }
}

/** Alguém da equipa mexeu na lead: o "há quanto tempo está parada" volta a zero. */
export async function marcarMovimento(id: string, contactou = false) {
  await Enquiry.updateOne({ _id: id }, { $set: { ultimoMovimento: new Date() } })
  if (contactou) await Enquiry.updateOne({ _id: id, contactadaEm: null }, { $set: { contactadaEm: new Date() } })
}

/** De onde veio a pessoa, pelo endereço da página onde preencheu o formulário (utm_source, fbclid, gclid...). */
export function origemDoEndereco(endereco: string): { origem: 'website' | 'meta' | 'google_ads' | 'linkedin'; campanha: string } {
  const p = new URLSearchParams(endereco.split('?')[1]?.split('#')[0] ?? '')
  const fonte = (p.get('utm_source') ?? '').toLowerCase()
  const campanha = (p.get('utm_campaign') ?? '').slice(0, 200)
  if (p.has('fbclid') || /^(fb|ig|meta|facebook|instagram)/.test(fonte)) return { origem: 'meta', campanha }
  if (p.has('gclid') || p.has('gbraid') || p.has('wbraid') || /google|adwords/.test(fonte)) return { origem: 'google_ads', campanha }
  if (p.has('li_fat_id') || fonte.includes('linkedin')) return { origem: 'linkedin', campanha }
  return { origem: 'website', campanha }
}

/** Encontra o cliente (Account) pelo email, ou cria-o. Devolve o _id ou undefined (sem email). */
export async function ligarCliente(
  d: Pick<DadosEnquiry, 'nome' | 'apelido' | 'email' | 'telefone' | 'idioma' | 'tipoCliente' | 'empresa'> & { dataNascimento?: string },
  origem: 'manual' | 'website' | 'importacao',
  criadoPor: { id: string; nome: string },
) {
  if (!d.email) return undefined
  const c = await Cliente.findOneAndUpdate(
    { email: d.email },
    {
      $setOnInsert: {
        nome: d.nome, apelido: d.apelido, email: d.email, telefone: d.telefone, idioma: d.idioma,
        tipo: d.tipoCliente, origem, criadoPor, ...(d.dataNascimento ? { dataNascimento: d.dataNascimento } : {}),
        ...(d.tipoCliente === 'B2B' && d.empresa ? { empresa: { nome: d.empresa } } : {}),
      },
    },
    { upsert: true, new: true },
  )
  return c?._id
}
