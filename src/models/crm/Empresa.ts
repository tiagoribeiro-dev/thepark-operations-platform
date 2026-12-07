import { Schema, model, models } from 'mongoose'

// Empresa onde trabalham as pessoas das contas empresariais (ex. Natixis).
// Cada conta guarda uma cópia destes dados (Cliente.empresa), atualizada por lib/crm/empresas.ts.
const EmpresaSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 200 },
    nif: { type: String, trim: true, maxlength: 30, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
    morada: { type: String, trim: true, maxlength: 300, default: '' },
    codigoPostal: { type: String, trim: true, maxlength: 20, default: '' },
    cidade: { type: String, trim: true, maxlength: 80, default: '' },
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_empresas' },
)
EmpresaSchema.index({ nome: 1 })

export default models.Empresa || model('Empresa', EmpresaSchema)
