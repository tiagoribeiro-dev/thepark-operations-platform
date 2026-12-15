import { Schema, model, models } from 'mongoose'

// Empresa onde trabalham as pessoas das contas empresariais (ex. Natixis).
// Cada conta guarda uma cópia destes dados (Cliente.empresa), atualizada por lib/crm/empresas.ts.
/** O NIF é a chave da empresa: guarda-se sem espaços nem pontos, e sem o "PT" à frente de um NIF português. */
export const limparNif = (n?: unknown) => String(n ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PT(?=\d{9}$)/, '')

const EmpresaSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 200 },
    nif: { type: String, trim: true, maxlength: 30, default: '', set: limparNif },
    email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
    morada: { type: String, trim: true, maxlength: 300, default: '' },
    codigoPostal: { type: String, trim: true, maxlength: 20, default: '' },
    cidade: { type: String, trim: true, maxlength: 80, default: '' },
    pais: { type: String, maxlength: 2, default: '' }, // código de 2 letras (PT)
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_empresas' },
)
EmpresaSchema.index({ nome: 1 })
EmpresaSchema.index({ nif: 1 }, { unique: true, partialFilterExpression: { nif: { $type: 'string', $gt: '' } } }) // duas empresas nunca com o mesmo NIF

export default models.Empresa || model('Empresa', EmpresaSchema)
