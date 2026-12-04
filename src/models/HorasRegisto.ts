import { Schema, model, models } from 'mongoose';

// Horas que um funcionário escreve no site ("As minhas horas"): um registo por pessoa por dia.
// Substitui o livro de ponto em Excel. createdAt = quando foi escrito (para se ver se foi escrito dias depois).
const HorasRegistoSchema = new Schema({
  userId: { type: String, required: true },          // _id do funcionário (login)
  userName: { type: String, required: true },        // nome do login (liga ao relógio pelo nome)
  date: { type: String, required: true },            // "2026-12-04"
  periods: { type: [[String]], default: [] },        // [["10:00","14:00"],["15:00","19:00"]]
  minutes: { type: Number, required: true },
  escritoPor: { type: String, default: '' },         // nome de quem escreveu, se não foi o próprio (ex. o admin)
}, {
  timestamps: true,
});

HorasRegistoSchema.index({ userId: 1, date: 1 }, { unique: true });
HorasRegistoSchema.index({ date: 1 });

const HorasRegisto = models.HorasRegisto || model('HorasRegisto', HorasRegistoSchema);

export default HorasRegisto;
