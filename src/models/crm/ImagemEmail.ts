import { Schema, model, models } from 'mongoose'

// Imagens que a equipa mete nos modelos de email. Nunca se apagam: os emails já enviados apontam para elas.
const ImagemEmailSchema = new Schema(
  {
    dados: { type: Buffer, required: true },
    tipo: { type: String, enum: ['png', 'jpg', 'gif'], required: true },
    criadoPor: { id: String, nome: String },
  },
  { timestamps: true, collection: 'crm_imagens_email' },
)

const ImagemEmail = models.ImagemEmail || model('ImagemEmail', ImagemEmailSchema)
export default ImagemEmail
