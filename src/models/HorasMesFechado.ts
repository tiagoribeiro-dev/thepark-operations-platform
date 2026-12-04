import { Schema, model, models } from 'mongoose';

// Mês fechado pelo admin (já pago): os funcionários deixam de poder mexer nas horas desse mês.
const HorasMesFechadoSchema = new Schema({
  month: { type: String, required: true, unique: true }, // "2026-11"
  fechadoPor: { type: String, default: '' },
}, {
  timestamps: true,
});

const HorasMesFechado = models.HorasMesFechado || model('HorasMesFechado', HorasMesFechadoSchema);

export default HorasMesFechado;
