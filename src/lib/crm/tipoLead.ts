/** O tipo que se vê na lista das leads, como no Salesforce: B2C, B2B ou School trip. Uma visita de escola é só School trip, mesmo guardada como B2B. */
export const tipoLead = (l: { tipoCliente?: string; tipoEvento?: string }) => (l.tipoEvento === 'school' ? 'ST' : l.tipoCliente === 'B2B' ? 'B2B' : 'B2C')

/** O mesmo, para procurar na base de dados */
export const FILTRO_TIPO: Record<string, object> = {
  B2C: { tipoCliente: { $ne: 'B2B' }, tipoEvento: { $ne: 'school' } },
  B2B: { tipoCliente: 'B2B', tipoEvento: { $ne: 'school' } },
  ST: { tipoEvento: 'school' },
}
