import { MAX_HTML } from './templates'

// Validação de um template de email vindo do browser.
const txt = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function validarTemplate(b: any) {
  const t = {
    nome: txt(b?.nome, 120),
    descricao: txt(b?.descricao, 500),
    assunto: txt(b?.assunto, 300),
    corpo: txt(b?.corpo, 20000),
    html: typeof b?.html === 'string' ? b.html : '',
    idioma: b?.idioma === 'en' ? 'en' : 'pt',
    ativo: b?.ativo !== false,
  }
  return t.nome && t.assunto && t.corpo && t.html.length <= MAX_HTML ? t : null
}

