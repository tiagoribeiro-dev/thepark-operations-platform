import { Schema, model, models, type InferSchemaType } from 'mongoose'

// Cliente do CRM: pessoa (B2C) ou empresa (B2B). Um registo por pessoa, identificada pelo email.
// Substitui as "Accounts/Contacts" do Salesforce e junta os clientes que fazem check-in.

export const TIPOS_CLIENTE = ['B2C', 'B2B'] as const
export const ORIGENS_CLIENTE = ['manual', 'checkin', 'website', 'importacao'] as const

const EmpresaSchema = new Schema(
  {
    nome: { type: String, trim: true, maxlength: 200 },
    nif: { type: String, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200 },
    morada: { type: String, trim: true, maxlength: 300 },
    cidade: { type: String, trim: true, maxlength: 80 },
    codigoPostal: { type: String, trim: true, maxlength: 20 },
    pais: { type: String, maxlength: 2 },
  },
  { _id: false },
)

const ClienteSchema = new Schema(
  {
    tipo: { type: String, enum: TIPOS_CLIENTE, default: 'B2C' },
    nome: { type: String, required: true, trim: true, maxlength: 80 },
    apelido: { type: String, trim: true, maxlength: 80, default: '' },
    // Único quando existe (há clientes só com telefone)
    email: { type: String, trim: true, lowercase: true, maxlength: 200 },
    telefone: { type: String, trim: true, maxlength: 30, default: '' },
    dataNascimento: { type: String, default: '' }, // AAAA-MM-DD
    nif: { type: String, trim: true, maxlength: 30, default: '' },
    morada: { type: String, trim: true, maxlength: 300, default: '' },
    codigoPostal: { type: String, trim: true, maxlength: 20, default: '' },
    cidade: { type: String, trim: true, maxlength: 80, default: '' },
    funcao: { type: String, trim: true, maxlength: 100, default: '' }, // o que faz na empresa
    idioma: { type: String, enum: ['pt', 'en', 'es', 'fr', 'nl'], default: 'pt' },
    // Marketing por canal (aceitaMarketing = email). naoContactar: pediu para não receber nada, o que desliga os 3.
    // consentimentos = a prova de cada mudança (quando, de onde, o texto que a pessoa viu e quem marcou); só se junta, nunca se apaga
    aceitaMarketing: { type: Boolean, default: false },
    aceitaSms: { type: Boolean, default: false },
    aceitaWhatsapp: { type: Boolean, default: false },
    naoContactar: { type: Boolean, default: false },
    consentimentos: {
      type: [new Schema({
        canal: { type: String, enum: ['email', 'sms', 'whatsapp', 'nao_contactar'] },
        aceita: Boolean,
        em: Date,
        origem: { type: String, enum: ['manual', 'site', 'importacao', 'email', 'checkin'] }, // email = link «deixar de receber»; checkin = página do QR code
        texto: { type: String, maxlength: 1000, default: '' },
        por: { id: String, nome: String },
      }, { _id: false })],
      default: undefined,
    },
    // Onde trabalha: a empresa e uma cópia dos dados dela (as contas antigas só têm a cópia)
    empresaId: { type: Schema.Types.ObjectId, ref: 'Empresa' },
    empresa: { type: EmpresaSchema, default: undefined },
    origem: { type: String, enum: ORIGENS_CLIENTE, default: 'manual' },
    notas: { type: String, maxlength: 5000, default: '' },
    ultimaVisita: { type: Date },
    criadoPor: { id: String, nome: String },
    anonimizado: { type: new Schema({ em: Date, por: { id: String, nome: String } }, { _id: false }), default: undefined }, // RGPD: pediu para ser apagada
  },
  { timestamps: true, collection: 'crm_clientes' },
)

ClienteSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string', $gt: '' } } },
)
ClienteSchema.index({ createdAt: -1 })
ClienteSchema.index({ nome: 1, apelido: 1 })
ClienteSchema.index({ telefone: 1 })
ClienteSchema.index({ 'empresa.nome': 1 })
ClienteSchema.index({ empresaId: 1 })

export type ClienteDoc = InferSchemaType<typeof ClienteSchema> & { _id: unknown }

const Cliente = models.Cliente || model('Cliente', ClienteSchema)
export default Cliente
