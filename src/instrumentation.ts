// Corre uma vez quando o servidor arranca: tudo o que o Office escreve como erro também aparece na página Segurança.
export async function register() {
  // Só no Office a sério: os erros do computador de quem programa não interessam
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.VERCEL_ENV === 'production') {
    try {
      const { waitUntil } = await import('@vercel/functions')
      const { registar } = await import('@/lib/registarSeguranca')
      const { textoDoErro } = await import('@/lib/seguranca')
      const escrever = console.error
      console.error = (...partes: unknown[]) => {
        escrever(...partes)
        try {
          const texto = textoDoErro(partes)
          if (texto) waitUntil(registar('erro', { texto }))
        } catch { /* o erro já ficou escrito em cima */ }
      }
    } catch (e) {
      console.error('Os erros não vão aparecer na página Segurança:', e) // o Office arranca na mesma
    }
  }
}
