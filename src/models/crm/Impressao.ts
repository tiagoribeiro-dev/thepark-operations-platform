import { Schema, model, models } from 'mongoose'

// Talões à espera da impressora. Apagam-se sozinhos ao fim de 1 dia.
const ImpressaoSchema = new Schema(
  {
    doc: Number, // id da fatura no Cloudware (um teste da impressora não tem)
    numero: String,
    modo: String,
    talao: String, // em base64, se já se tem (poupa uma ida ao Cloudware)
    formato: String, // do talão: 'html' (imprime o browser) ou 'escpos' (vai direto para a impressora)
    ip: String, // a impressora da rede onde sai
    impressa: { type: Boolean, default: false },
    depois: Date, // a impressora não respondeu: só se tenta outra vez a esta hora
    criadaEm: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
  },
  { collection: 'crm_impressoes', versionKey: false },
)

// O computador que imprime (só há um). Guarda-se o hash da chave que ficou nele.
const ImpressoraSchema = new Schema(
  {
    hash: { type: String, required: true },
    visto: Date,
    emUso: Date, // alguém abriu um sítio onde se imprime (Vender, reserva, Caixa)
    utilizador: { id: String, nome: String },
    programa: Boolean, // public/impressoras.ps1; sem isto é uma página do Office aberta no browser
    ipLoja: String, // o IP da internet da loja, visto quando o programa pergunta (página Segurança)
    lista: [{ _id: false, ip: String, nome: String }], // as impressoras da rede; a primeira é a que se usa se ninguém escolher
    procurar: Date, // pediram para procurar impressoras
    encontradas: { type: [String], default: undefined },
    falhou: { ip: String, data: Date }, // a última que não respondeu
  },
  { collection: 'crm_impressoras', versionKey: false },
)

export const Impressora = models.Impressora || model('Impressora', ImpressoraSchema)
export default models.Impressao || model('Impressao', ImpressaoSchema)
