import type { translations } from '@/lib/translations'

type T = (typeof translations)['pt']

export const nomeOrigem = (t: T, origem: string) =>
  ({ manual: t.crm_src_manual, checkin: t.crm_src_checkin, website: t.crm_src_website, importacao: t.crm_src_importacao } as Record<string, string>)[origem] ?? origem

/** Mensagem para um código de erro das APIs do CRM. */
export const mensagemErro = (t: T, codigo: unknown) =>
  codigo === 'email_existe' ? t.crm_email_exists
    : codigo === 'obrigatorio' ? t.crm_required
    : codigo === 'empresa_existe' ? t.crm_company_exists
    : codigo === 'nif_existe' ? t.crm_company_vat_exists
    : codigo === 'nome_empresa' ? t.crm_required_company
    : codigo === 'nao_encontrado' ? t.crm_not_found
    : t.crm_error
