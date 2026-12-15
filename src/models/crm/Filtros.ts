import { Schema, model, models } from 'mongoose'

// Os filtros que cada pessoa deixou em cada lista. _id = id do funcionário.
const FiltrosSchema = new Schema(
  { _id: { type: String, required: true }, listas: { type: Schema.Types.Mixed, default: {} } },
  { collection: 'crm_filtros', versionKey: false },
)

const Filtros = models.Filtros || model('Filtros', FiltrosSchema)
export default Filtros
