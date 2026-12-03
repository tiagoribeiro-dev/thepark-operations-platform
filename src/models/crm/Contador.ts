import { Schema, model, models } from 'mongoose'

// Números sequenciais (ENQ-000001, BKN-0000000001, W-0000000001...). Um documento por prefixo.
const ContadorSchema = new Schema(
  { _id: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { collection: 'crm_contadores', versionKey: false },
)

const Contador = models.Contador || model('Contador', ContadorSchema)
export default Contador
