/** "351 912 345 678", "00351912345678" ou "912345678" -> só algarismos, sem os 00. '' se não chegar a ser um telefone. */
export function limparTelefone(v: unknown) {
  const n = String(v ?? '').replace(/\D/g, '').replace(/^00/, '')
  return n.length >= 9 && n.length <= 15 ? n : ''
}
