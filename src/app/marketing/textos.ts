// Textos da página Marketing.
import { useLanguage } from '@/context/LanguageContext'

const pt = {
  titulo: 'Marketing', subtitulo: 'Campanhas e anúncios', construcao: 'Em construção',
  aviso: 'Estes números são inventados, só para mostrar como vai ficar. Os verdadeiros aparecem aqui sozinhos quando ligarmos as contas dos anúncios.',
  por_ligar: 'Por ligar:',
  canais: { meta: 'Facebook e Instagram', google_ads: 'Google Ads', tiktok: 'TikTok', linkedin: 'LinkedIn' },
  resumo: 'Resumo das campanhas', onde: 'Onde', vazio: 'Não houve campanhas nestas datas.',
  por_euro_antes: 'Por cada 1 € gasto em anúncios', por_euro_depois: 'voltaram em reservas',
  melhor: 'A que rende mais', pior: 'A que rende menos',
  gasto: 'Dinheiro gasto', por_dia: '{v} por dia', retorno: 'Dinheiro de retorno', retorno_nota: 'Reservas que vieram dos anúncios',
  interacoes: 'Interações', interacoes_nota: 'Gostos, comentários e partilhas', cliques: 'Cliques', por_clique: 'Custo por clique',
  impressoes: 'Vezes que viram os anúncios', reservas: 'Reservas', por_reserva: 'Custo por reserva',
  meses_dinheiro: 'Gasto e retorno', meses_cliques: 'Cliques', doze: 'Últimos 12 meses', s_gasto: 'Gasto', s_retorno: 'Retorno',
  caminho: 'Do anúncio à reserva', caminho_nota: 'Quantas pessoas passam de um passo para o outro',
  passos: ['Viram o anúncio', 'Clicaram', 'Pediram informações', 'Reservaram'], passam: '{v} do passo anterior',
  campanhas: 'Todas as campanhas', c_campanha: 'Campanha', c_viram: 'Viram', c_por_euro: 'Volta por cada 1 €', total: 'Total', ativa: 'A decorrer', parada: 'Terminada',
  canal_gasto: 'Onde se gasta o dinheiro', canal_euro: 'Onde cada 1 € rende mais', canal_clique: 'Quanto custa um clique',
}

const en: typeof pt = {
  titulo: 'Marketing', subtitulo: 'Campaigns and ads', construcao: 'Under construction',
  aviso: 'These numbers are made up, just to show how it will look. The real ones will appear here on their own once the ad accounts are connected.',
  por_ligar: 'Not connected yet:',
  canais: { meta: 'Facebook and Instagram', google_ads: 'Google Ads', tiktok: 'TikTok', linkedin: 'LinkedIn' },
  resumo: 'Campaign summary', onde: 'Where', vazio: 'There were no campaigns on these dates.',
  por_euro_antes: 'For every €1 spent on ads', por_euro_depois: 'came back in bookings',
  melhor: 'Best return', pior: 'Lowest return',
  gasto: 'Money spent', por_dia: '{v} per day', retorno: 'Money returned', retorno_nota: 'Bookings that came from ads',
  interacoes: 'Interactions', interacoes_nota: 'Likes, comments and shares', cliques: 'Clicks', por_clique: 'Cost per click',
  impressoes: 'Times the ads were seen', reservas: 'Bookings', por_reserva: 'Cost per booking',
  meses_dinheiro: 'Spend and return', meses_cliques: 'Clicks', doze: 'Last 12 months', s_gasto: 'Spend', s_retorno: 'Return',
  caminho: 'From ad to booking', caminho_nota: 'How many people move from one step to the next',
  passos: ['Saw the ad', 'Clicked', 'Asked for information', 'Booked'], passam: '{v} of the previous step',
  campanhas: 'All campaigns', c_campanha: 'Campaign', c_viram: 'Views', c_por_euro: 'Return per €1', total: 'Total', ativa: 'Running', parada: 'Finished',
  canal_gasto: 'Where the money is spent', canal_euro: 'Where each €1 returns most', canal_clique: 'What a click costs',
}

export function useTextosMarketing(): typeof pt {
  return useLanguage().language === 'en' ? en : pt
}
