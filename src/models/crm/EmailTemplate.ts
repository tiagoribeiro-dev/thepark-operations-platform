import { Schema, model, models } from 'mongoose'

// Template de email ("Email Templates" do Salesforce). O assunto e o corpo aceitam campos
// entre chavetas, ex. {{nome}}, que são trocados pelos dados da Enquiry ao escrever o email.
const EmailTemplateSchema = new Schema(
  {
    nome: { type: String, required: true, trim: true, maxlength: 120 },
    descricao: { type: String, maxlength: 500, default: '' }, // só para a equipa
    assunto: { type: String, required: true, maxlength: 300 },
    corpo: { type: String, required: true, maxlength: 20000 },
    html: { type: String, maxlength: 100000, default: '' }, // modelos com imagens (os do Salesforce); o corpo é o mesmo só em texto
    idioma: { type: String, enum: ['pt', 'en'], default: 'pt' },
    ativo: { type: Boolean, default: true },
    uso: { type: String }, // 'pre_reserva' = enviado sozinho ao bloquear as horas; não aparece ao escrever emails
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_email_templates' },
)

EmailTemplateSchema.index({ ativo: 1, nome: 1 })

const EmailTemplate = models.EmailTemplate || model('EmailTemplate', EmailTemplateSchema)
export default EmailTemplate
