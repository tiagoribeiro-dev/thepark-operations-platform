import { Schema, model, models } from 'mongoose'

// Tentativas de login falhadas. Apagam-se sozinhas ao fim de 1 dia (índice TTL).
const LoginTentativaSchema = new Schema(
  {
    chave: { type: String, required: true }, // "conhecido:<id>", "ip:1.2.3.4"... (ver lib/limiteLogin.ts)
    criadoEm: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
  },
  { collection: 'login_tentativas', versionKey: false },
)
LoginTentativaSchema.index({ chave: 1, criadoEm: -1 })

const LoginTentativa = models.LoginTentativa || model('LoginTentativa', LoginTentativaSchema)
export default LoginTentativa
