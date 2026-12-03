// Validação de um template de email vindo do browser.
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function validarTemplate(b: any) {
  const t = {
    nome: txt(b?.nome, 120),
    assunto: txt(b?.assunto, 300),
    corpo: txt(b?.corpo, 20000),
    idioma: b?.idioma === 'en' ? 'en' : 'pt',
    ativo: b?.ativo !== false,
  }
  return t.nome && t.assunto && t.corpo ? t : null
}

