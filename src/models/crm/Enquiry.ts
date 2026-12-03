import { Schema, model, models } from 'mongoose'

// Enquiry = pedido de orçamento (como o Bnow__Enquiry__c do Salesforce).
// Chega do formulário do site ou é criado à mão; passa pelas fases do funil até Booked/Invoiced ou Lost.

// Fases, pela ordem do "Path" do Salesforce
export const FASES = [
  'new', 'contacted', 'offer_sent', 'slots_blocked', 'follow_up', 'venue_visit',
  'offer_accepted', 'booked', 'invoiced', 'aftersales', 'lost',
] as const
export type Fase = (typeof FASES)[number]
/** Fases em que o pedido já não precisa de seguimento (não conta como "Overdue"). */
export const FASES_FECHADAS: Fase[] = ['booked', 'invoiced', 'aftersales', 'lost']

export const TIPOS_EVENTO = [
  'kids_party', 'adult_party', 'teambuilding', 'school', 'experience', 'room_rental', 'gift_card', 'other',
] as const

export const ORIGENS_ENQUIRY = ['website', 'phone', 'email', 'walk_in', 'social', 'other'] as const

export const MOTIVOS_PERDA = [
  'price', 'date_unavailable', 'no_response', 'competitor', 'event_cancelled', 'other',
] as const

const EnquirySchema = new Schema(
  {
    numero: { type: String, required: true, unique: true }, // ENQ-000001
    titulo: { type: String, maxlength: 300, default: '' },
    fase: { type: String, enum: FASES, default: 'new' },
    motivoPerda: { type: String, enum: [...MOTIVOS_PERDA, ''], default: '' },
    motivoPerdaTexto: { type: String, maxlength: 1000, default: '' },

    // Customer details
    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente' },
    nome: { type: String, trim: true, maxlength: 80, required: true },
    apelido: { type: String, trim: true, maxlength: 80, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
    telefone: { type: String, trim: true, maxlength: 30, default: '' },
    idioma: { type: String, default: 'pt' },
    tipoCliente: { type: String, enum: ['B2C', 'B2B'], default: 'B2C' },
    empresa: { type: String, trim: true, maxlength: 200, default: '' },
    origem: { type: String, enum: ORIGENS_ENQUIRY, default: 'other' },
    comentario: { type: String, maxlength: 10000, default: '' }, // texto que veio do formulário
    notas: { type: String, maxlength: 10000, default: '' },
    dataPrimeiroContacto: { type: String, default: '' }, // AAAA-MM-DD
    dataLimite: { type: String, default: '' }, // Overdue Date
    responsavel: { id: String, nome: String }, // Owner

    // Package information
    tipoEvento: { type: String, enum: [...TIPOS_EVENTO, ''], default: '' },
    dataPretendida: { type: String, default: '' }, // Play Date
    horaPretendida: { type: String, default: '' }, // Preferred Experience Time
    pessoas: { type: Number, min: 0, max: 10000, default: 0 },
    pacote: { type: String, maxlength: 200, default: '' },
    formulaBar: { type: String, maxlength: 200, default: '' },
    catering: { type: Boolean, default: false },
    formulaCatering: { type: String, maxlength: 200, default: '' },
    nachos: { type: Boolean, default: false },
    boloProprio: { type: Boolean, default: false },
    salaReunioes: { type: Boolean, default: false },
    duracaoSala: { type: String, maxlength: 50, default: '' },
    montagemSala: { type: String, maxlength: 100, default: '' },

    // Invoicing
    giftcard: { type: String, maxlength: 100, default: '' },
    voucher: { type: String, maxlength: 100, default: '' },

    booking: { type: Schema.Types.ObjectId, ref: 'Booking' }, // reserva criada com "Make Booking"

    // Ex. "fluentform-4-123": evita duplicar se o site enviar o mesmo formulário duas vezes
    referenciaExterna: { type: String },

    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_enquiries' },
)

EnquirySchema.index({ createdAt: -1 })
EnquirySchema.index({ fase: 1, createdAt: -1 })
EnquirySchema.index({ cliente: 1 })
EnquirySchema.index({ email: 1 })
EnquirySchema.index({ referenciaExterna: 1 }, { unique: true, sparse: true })

const Enquiry = models.Enquiry || model('Enquiry', EnquirySchema)
export default Enquiry
