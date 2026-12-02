// Ligação do Mongoose à base de dados (só servidor). Usada por todas as rotas que usam modelos Mongoose.
import mongoose from 'mongoose'

export async function ligarBD() {
  if (mongoose.connection.readyState >= 1) return
  if (!process.env.MONGODB_URI) throw new Error('Define MONGODB_URI no .env.local')
  await mongoose.connect(process.env.MONGODB_URI)
}
