/** 4 números, sem os fáceis de adivinhar (1111, 1234, 4321...). */
export function pinValido(pin: unknown): pin is string {
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return false
  const saltos = [1, 2, 3].map(i => Number(pin[i]) - Number(pin[i - 1]))
  return !(saltos.every(s => s === saltos[0]) && Math.abs(saltos[0]) <= 1)
}
