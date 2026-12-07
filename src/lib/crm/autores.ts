/** Nomes de quem criou a reserva, recebeu os pagamentos e emitiu a fatura. */
export const autores = (b: any) => ({
  criou: (b.criadoPor?.nome || '') as string,
  recebeu: Array.from(new Set<string>((b.pagamentos ?? []).map((p: any) => p.utilizador?.nome).filter(Boolean))),
  faturou: (b.fatura?.estado === 'emitida' && b.fatura.utilizador?.nome || '') as string,
})
