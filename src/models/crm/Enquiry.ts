import { Schema, model, models } from 'mongoose'

// Lead (no código ficou "Enquiry", o nome do Salesforce) = pedido de orçamento.
// Chega do formulário do site ou é criado à mão; passa pelas fases do funil até Booked/Invoiced, ou Lost a qualquer altura.

// Fases, pela ordem em que aparecem na lead
export const FASES = ['new', 'contacted', 'offer_sent', 'slots_blocked', 'booked', 'invoiced', 'lost'] as const
export type Fase = (typeof FASES)[number]
/** Fases em que o pedido já não precisa de seguimento (não conta como "Overdue"). */
export const FASES_FECHADAS: Fase[] = ['booked', 'invoiced', 'lost']

export const TIPOS_EVENTO = [
  'kids_party', 'teambuilding', 'school', 'experience', 'room_rental', 'gift_card', 'other',
] as const

export const ORIGENS_ENQUIRY = ['website', 'meta', 'google_ads', 'linkedin', 'chatgpt', 'cold_lead', 'phone', 'whatsapp', 'email', 'walk_in', 'other'] as const

export const MOTIVOS_PERDA = [
  'price', 'date_unavailable', 'no_response', 'competitor', 'event_cancelled', 'other',
] as const

const EnquirySchema = new Schema(
  {
    numero: { type: String, required: true, unique: true }, // ENQ-000001
    titulo: { type: String, maxlength: 300, default: '' },
    fase: { type: String, enum: FASES, default: 'new' },
    faseAnterior: { type: String, default: '' },
    faseDesde: { type: Date, default: Date.now },
    contactadaEm: { type: Date }, // primeira vez que alguém falou com o cliente
    ultimoMovimento: { type: Date, default: Date.now }, // última vez que alguém da equipa mexeu na lead

    // Pré-reserva: estes campos de jogo ficam ocupados até "ate"; depois ficam livres sozinhos, a não ser que o cliente tenha aceitado.
    // token = o que identifica a pré-reserva no botão do email; linhas = os produtos que o cliente vê com preços antes de confirmar
    bloqueio: {
      type: new Schema({
        data: String, hora: String, minutos: Number, campos: { type: [Number], default: undefined }, pessoas: Number, dias: Number, ate: Date, token: String, aceiteEm: Date, utilizador: { id: String, nome: String },
        linhas: { type: [new Schema({ produto: { type: Schema.Types.ObjectId, ref: 'Produto' }, nome: String, quantidade: Number, precoCentimos: Number, taxaIva: Number, descontoCentimos: Number }, { _id: false })], default: undefined },
      }, { _id: false }),
      default: undefined,
    },

    motivoPerda: { type: String, enum: [...MOTIVOS_PERDA, ''], default: '' },
    motivoPerdaTexto: { type: String, maxlength: 1000, default: '' },

    // Customer details
    cliente: { type: Schema.Types.ObjectId, ref: 'Cliente' },
    nome: { type: String, trim: true, maxlength: 80, required: true },
    apelido: { type: String, trim: true, maxlength: 80, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
    telefone: { type: String, trim: true, maxlength: 30, default: '' },
    dataNascimento: { type: String, default: '' }, // AAAA-MM-DD
    idioma: { type: String, default: 'pt' },
    tipoCliente: { type: String, enum: ['B2C', 'B2B'], default: 'B2C' },
    empresa: { type: String, trim: true, maxlength: 200, default: '' },
    origem: { type: String, enum: ORIGENS_ENQUIRY, default: 'other' },
    // De onde veio ao certo (só as do site): formulário, página e campanha
    proveniencia: { formulario: String, pagina: String, campanha: String },
    comentario: { type: String, maxlength: 10000, default: '' }, // texto que veio do formulário
    notas: { type: String, maxlength: 10000, default: '' },
    dataPrimeiroContacto: { type: String, default: '' }, // AAAA-MM-DD
    dataLimite: { type: String, default: '' }, // Overdue Date
    responsavel: { id: String, nome: String }, // Owner
    outrosResponsaveis: { type: [new Schema({ id: String, nome: String }, { _id: false, id: false })], default: undefined }, // enviada a várias pessoas: as outras, além do responsável
    enviada: { type: new Schema({ todos: Boolean, por: { id: String, nome: String }, em: Date }, { _id: false }), default: undefined }, // um admin enviou-a ao responsável, ou a todos
    porVer: { type: [String], default: undefined }, // ids de quem recebeu o aviso desta lead e ainda não a abriu

    // Package information
    tipoEvento: { type: String, enum: [...TIPOS_EVENTO, ''], default: '' },
    dataPretendida: { type: String, default: '' }, // Play Date
    horaPretendida: { type: String, default: '' }, // Preferred Experience Time
    pessoas: { type: Number, min: 0, max: 10000, default: 0 },
    pacote: { type: String, maxlength: 200, default: '' },
    formulaBar: { type: String, maxlength: 200, default: '' },
    formulaCatering: { type: String, maxlength: 200, default: '' },
    duracaoSala: { type: String, maxlength: 50, default: '' },
    montagemSala: { type: String, maxlength: 100, default: '' },

    // Invoicing
    giftcard: { type: String, maxlength: 100, default: '' },
    voucher: { type: String, maxlength: 100, default: '' },

    booking: { type: Schema.Types.ObjectId, ref: 'Booking' }, // reserva criada com "Make Booking"

    // Ex. "fluentform-4-123": evita duplicar se o site enviar o mesmo formulário duas vezes
    referenciaExterna: { type: String },

    criadoPor: { id: String, nome: String },
    naoLigar: { type: new Schema({ por: { id: String, nome: String }, em: Date }, { _id: false }), default: undefined }, // removida das "Leads por ligar" do Início
    apagada: { type: new Schema({ por: { id: String, nome: String }, em: Date }, { _id: false }), default: undefined }, // em "Leads apagadas"
  },
  { timestamps: true, collection: 'crm_enquiries' },
)

/** Junta-se a uma pesquisa para trazer também as leads apagadas. */
export const TAMBEM_APAGADAS = { apagada: 'todas' }
// Eliminar uma lead não a tira da base: fica marcada e sai de todas as pesquisas, a não ser que a pesquisa fale de "apagada"
function semApagadas(this: any) {
  const f = this.getFilter()
  if (f.apagada === 'todas') delete f.apagada
  else if (!('apagada' in f)) this.where({ apagada: { $exists: false } })
}
EnquirySchema.pre(['find', 'findOne', 'countDocuments', 'distinct'], semApagadas)
EnquirySchema.pre('aggregate', function () { this.pipeline().unshift({ $match: { apagada: { $exists: false } } }) })

EnquirySchema.index({ createdAt: -1 })
EnquirySchema.index({ fase: 1, createdAt: -1 })
EnquirySchema.index({ fase: 1, ultimoMovimento: 1 })
EnquirySchema.index({ 'bloqueio.data': 1 })
EnquirySchema.index({ 'bloqueio.token': 1 }, { sparse: true })
EnquirySchema.index({ cliente: 1 })
EnquirySchema.index({ porVer: 1 }, { sparse: true })
EnquirySchema.index({ email: 1 })
EnquirySchema.index({ 'responsavel.id': 1 }) // vista "minhas" e quem não é gestor
EnquirySchema.index({ 'outrosResponsaveis.id': 1 }, { sparse: true })
EnquirySchema.index({ referenciaExterna: 1 }, { unique: true, sparse: true })

const Enquiry = models.Enquiry || model('Enquiry', EnquirySchema)
export default Enquiry
