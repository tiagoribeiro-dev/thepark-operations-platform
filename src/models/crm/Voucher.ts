import { Schema, model, models } from 'mongoose'

// Voucher de compensação: o valor que um cliente já pagou e pode usar noutra reserva (cancelou ou baixou pessoas a tempo).
// Não é um cartão presente (esses estão no site). O nome e os contactos do cliente são os da reserva de onde veio.
const VoucherSchema = new Schema(
  {
    codigo: { type: String, required: true, unique: true }, // VC-XXXX-XXXX
    valorCentimos: { type: Number, required: true, min: 1 },
    usadoCentimos: { type: Number, default: 0, min: 0 },
    validade: { type: String, required: true }, // AAAA-MM-DD, último dia em que se pode usar
    reserva: { type: Schema.Types.ObjectId, ref: 'Booking', required: true }, // de onde veio
    numero: { type: String, required: true }, // o nº dessa reserva
    motivo: { type: String, enum: ['cancelamento', 'pessoas'], required: true },
    excecao: { type: Boolean, default: false }, // autorizado por um gestor fora do prazo ou das regras
    tudo: { type: Boolean, default: false }, // serve também para comida e bebidas (autorizado por um gestor)
    usos: {
      type: [new Schema({ reserva: Schema.Types.ObjectId, numero: String, centimos: Number, data: { type: Date, default: Date.now }, utilizador: { id: String, nome: String } }, { _id: false })], // negativo = voltou ao voucher
      default: [],
    },
    cancelado: { type: new Schema({ em: Date, por: { id: String, nome: String }, motivo: { type: String, maxlength: 300 } }, { _id: false }), default: undefined },
    criadoPor: { id: String, nome: String },
    enviadoEm: { type: Date },
    enviadoPara: { type: String, maxlength: 200 },
  },
  { timestamps: true, collection: 'crm_vouchers' },
)
VoucherSchema.index({ reserva: 1 })

export default models.Voucher || model('Voucher', VoucherSchema)
