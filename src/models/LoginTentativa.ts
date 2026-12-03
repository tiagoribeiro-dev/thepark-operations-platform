import { Schema, model, models } from 'mongoose'

// Tentativas de login falhadas. Apagam-se sozinhas ao fim de 15 minutos (índice TTL).
const LoginTentativaSchema = new Schema(
  {
    chave: { type: String, required: true }, // "nome:joao" ou "ip:1.2.3.4"
    criadoEm: { type: Date, default: Date.now, expires: 15 * 60 },
  },
  { collection: 'login_tentativas', versionKey: false },
)
LoginTentativaSchema.index({ chave: 1, criadoEm: -1 })

const LoginTentativa = models.LoginTentativa || model('LoginTentativa', LoginTentativaSchema)
export default LoginTentativa
