import Contador from '@/models/crm/Contador'

/** Próximo número de um prefixo, ex. proximoNumero('ENQ', 6) -> "ENQ-000001". Atómico. */
export async function proximoNumero(prefixo: string, digitos: number): Promise<string> {
  const c = await Contador.findOneAndUpdate(
    { _id: prefixo },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  )
  return `${prefixo}-${String(c.seq).padStart(digitos, '0')}`
}
