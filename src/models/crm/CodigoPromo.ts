import { Schema, model, models } from 'mongoose'

// Código promocional usado nas reservas e vendas (os do site são os cupões do WooCommerce)
const CodigoPromoSchema = new Schema(
  {
    codigo: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
    emPercentagem: { type: Boolean, default: true },
    valor: { type: Number, required: true, min: 0.01 }, // % ou cêntimos
    categorias: { type: [String], default: [] }, // onde se aplica; vazio = tudo
    ate: { type: String, default: '' }, // último dia (AAAA-MM-DD)
    ativo: { type: Boolean, default: true },
    nota: { type: String, maxlength: 200, default: '' },
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_codigos' },
)

export default models.CodigoPromo || model('CodigoPromo', CodigoPromoSchema)
