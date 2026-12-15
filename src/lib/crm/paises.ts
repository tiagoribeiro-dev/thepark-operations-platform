/** Países das empresas e das faturas, com o código de 2 letras que o Cloudware pede. */
export const PAISES = [
  'PT', 'ES', 'FR', 'DE', 'IT', 'NL', 'BE', 'LU', 'IE', 'AT', 'PL', 'SE', 'DK', 'FI', 'CZ', 'RO', 'GB', 'CH', 'US', 'BR', 'AO',
  'GR', 'HU', 'BG', 'HR', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'NO', 'CA', 'MZ', 'CV',
]

/** PT -> Portugal. Em pt-PT, porque só "pt" dá os nomes do Brasil (Polônia). */
export const nomePais = (codigo?: string, lingua = 'pt') => (codigo ? new Intl.DisplayNames([lingua === 'pt' ? 'pt-PT' : lingua], { type: 'region' }).of(codigo) ?? codigo : '')
