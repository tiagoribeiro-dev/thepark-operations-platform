import { Schema, model, models } from 'mongoose'

// Código promocional das reservas e vendas. As regras vêem-se em lib/crm/codigos.ts.
const CodigoPromoSchema = new Schema(
  {
    codigo: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
    emPercentagem: { type: Boolean, default: true },
    valor: { type: Number, required: true, min: 0.01 }, // % ou cêntimos
    categorias: { type: [String], default: [] }, // onde se aplica; vazio = tudo
    ate: { type: String, default: '' }, // último dia (AAAA-MM-DD)
    ativo: { type: Boolean, default: true },
    nota: { type: String, maxlength: 200, default: '' },
    limite: { type: Number, min: 1 }, // usos no total (reservas e vendas não canceladas); sem isto, sem limite
    dias: { type: [Number], default: [] }, // dias da semana da visita (0 = domingo); vazio = todos
    horaDe: { type: String, default: '' }, // horas da visita (HH:MM, a de fim não conta); vazio = o dia todo
    horaAte: { type: String, default: '' },
    maxDescontoCentimos: { type: Number, min: 1 }, // desconto máximo numa reserva ou venda
    pinGerente: { type: Boolean, default: false }, // no Office, quem não é gestor precisa do PIN de um gestor
    onde: { type: String, enum: ['ambos', 'office', 'site'], default: 'ambos' },
    lote: { type: String, default: '' }, // códigos criados juntos (ex. 50 de uso único para uma empresa)
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_codigos' },
)

export default models.CodigoPromo || model('CodigoPromo', CodigoPromoSchema)
