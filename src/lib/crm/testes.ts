/** Reservas e vendas de demonstração (DEMO-) e as de teste que fizemos antes de o Office ser usado a sério: não contam nos dashboards, relatórios, ranking e comissões.
 *  As verdadeiras começam na BKN-0000000019. Quando forem apagadas, isto pode sair. */
export const NUMERO_DE_TESTE = /^(DEMO-|BKN-00000000(01|10|13|14|15|16|17|18|22)$|VND-00000[234]$)/
export const SEM_TESTES = { numero: { $not: NUMERO_DE_TESTE } }
