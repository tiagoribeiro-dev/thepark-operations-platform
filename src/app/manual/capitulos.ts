import type { Quadrado } from '@/lib/permissoes'

// O texto do Manual do Office, para a equipa. Quando um ecrã mudar, muda-se aqui e na imagem (public/manual, medidas em imagens.json).
// **assim** fica a negrito: é o nome exato de um botão ou de uma opção. Os números vermelhos das imagens são os dos passos.
export type Tema = {
  id: string // também é o endereço: /manual#dia-hoje
  titulo: string
  precisa?: Quadrado // só aparece a quem tem este quadrado (sem nada, vale o do capítulo)
  palavras?: string // outras palavras que as pessoas escrevem na procura
  intro?: string
  passos?: string[]
  imagens?: [nome: string, legenda: string][]
  tabela?: string[][]
  pontos?: string[]
  avisos?: string[]
  novo?: Partial<Tema> // o que muda com o interruptor "Vouchers, 48 horas e sinal de 50%" ligado (página Códigos)
}
export type Capitulo = { id: string; titulo: string; precisa?: Quadrado; temas: Tema[] }

export const CAPITULOS: Capitulo[] = [
  {
    id: 'entrar',
    titulo: 'Entrar no Office',
    temas: [
      {
        id: 'entrar-pin',
        titulo: 'Entrar com o PIN',
        palavras: 'login conta password começar',
        passos: [
          'Abra **office.thepark.pt** e toque no seu nome.',
          'Escreva o seu PIN de 4 números. Entra logo, sem carregar em mais nada.',
        ],
        imagens: [['entrar', 'O ecrã de entrada.']],
        avisos: ['Depois de muitas tentativas erradas é preciso esperar 15 minutos ou falar com um admin.'],
      },
      {
        id: 'entrar-primeira',
        titulo: 'A primeira vez',
        palavras: 'criar pin palavra-passe password nova conta',
        passos: [
          'Toque no seu nome.',
          'Escreva a palavra-passe que lhe deram e escolha um PIN de 4 números.',
          'Carregue em **Guardar PIN e entrar**. A partir daí só precisa do PIN.',
        ],
        pontos: ['O PIN não pode ter números seguidos (1234) nem todos iguais (1111).'],
      },
      {
        id: 'entrar-esqueci',
        titulo: 'Esqueci-me do PIN',
        palavras: 'recuperar perdi password mudar pin',
        intro: 'Peça a um admin: ele vê o seu PIN em **Gerir Funcionários**.',
      },
      {
        id: 'entrar-portal',
        titulo: 'O portal: por onde começar',
        palavras: 'início menu quadrados tarefas avisos horas esquecidas',
        intro: 'É a primeira página depois de entrar. Cada pessoa vê só os quadrados que pode usar.',
        passos: [
          'Aviso amarelo: falta escrever as horas de algum dia. Carregue em **Escrever agora**.',
          '**Tarefas para ti**: o que alguém lhe pediu, com o prazo e o cliente. Quando acabar, carregue em **Feita**.',
          '**Reservas**: o dia-a-dia do balcão. Marcar, vender, receber e ver as comissões.',
          '**CRM**: as leads, ou seja, os clientes que pediram informações e ainda não reservaram.',
          '**Manual**: esta página.',
        ],
        imagens: [['portal', 'O portal de um host.']],
      },
      {
        id: 'entrar-sair',
        titulo: 'Sair e trocar de pessoa',
        palavras: 'logout fechar conta mudar utilizador',
        pontos: [
          'Carregue em **Sair**, no topo de qualquer página, sempre que deixar o computador a outra pessoa.',
          'Ao fim de 5 minutos sem ninguém mexer, a conta sai sozinha. Dez segundos antes aparece um aviso em baixo: basta tocar no ecrã para continuar.',
        ],
        avisos: ['As vendas, as reservas e as comissões ficam no nome de quem tem a conta aberta. Antes de vender, confirme que está na sua.'],
      },
    ],
  },
  {
    id: 'dia',
    titulo: 'O dia no balcão',
    precisa: 'bookings',
    temas: [
      {
        id: 'dia-hoje',
        titulo: 'O ecrã Hoje',
        palavras: 'agenda início reservas do dia lista hoje',
        intro: 'Em **Reservas**, o separador **Hoje** mostra tudo o que há neste dia, por ordem de horas.',
        passos: [
          '**Nova reserva** e **Venda**: os dois botões que mais vai usar.',
          'Quantas reservas, pré-reservas e pessoas há hoje, e quantas são de cada tipo.',
          'A linha vermelha mostra a hora de agora: em baixo dela está o que falta.',
          'Moldura amarela tracejada: uma pré-reserva. As horas estão guardadas para esse cliente, mas ainda não é uma reserva.',
          'Toque num cartão para abrir a reserva.',
        ],
        imagens: [['dia-hoje', 'As reservas de hoje.']],
        pontos: ['No fim da página estão as canceladas, as vendas do balcão e o autoconsumo do dia.'],
      },
      {
        id: 'dia-cartao',
        titulo: 'Ler o cartão de uma reserva',
        palavras: 'falta pagar pago mensagens importante site provisória cores',
        passos: [
          'A hora a que começa e a que acaba.',
          'O nome do cliente, o que vão fazer e, nas festas, quem faz anos.',
          'Mensagem importante da equipa. Leia-a sempre antes de o grupo chegar.',
          'Quantas pessoas são.',
          'Vermelho, **Falta**: o que ainda há a receber. Verde, **Pago**: está tudo pago.',
        ],
        imagens: [['dia-cartao', 'O cartão de uma festa com dinheiro por receber.']],
        pontos: ['Um número roxo com # quer dizer que a reserva foi feita pelo cliente no site.', 'Fundo amarelo: a reserva está **Provisória**, por confirmar.'],
      },
      {
        id: 'dia-calendario',
        titulo: 'Ver outro dia no Calendário',
        palavras: 'mês semana data futuro amanhã',
        passos: [
          'Abra o separador **Calendário**: aparece uma semana de cada vez.',
          'Use as setas dos lados para mudar de semana, ou escreva a data em cima.',
          'Carregue num dia: as reservas dele aparecem em baixo. O número verde diz quantas são e o cadeado amarelo quantas pré-reservas há.',
          '**Hoje**: volta ao dia de hoje. Este botão só aparece quando está a ver outro dia.',
        ],
        imagens: [['dia-calendario', 'O calendário da semana.']],
      },
      {
        id: 'dia-lista',
        titulo: 'Encontrar uma reserva',
        palavras: 'procurar pesquisar cliente número lista antiga excel',
        passos: [
          'Abra o separador **Lista**.',
          'Escreva o nome, o telefone, o email ou o número da reserva.',
          'Se não aparecer, mude a vista: **Hoje**, **Próximos 30 dias**, **Pré-reservas**, **Passadas**, **Todas** ou **Vendas**.',
        ],
        pontos: ['A vista e o estado que escolher ficam guardados para a próxima vez.'],
      },
      {
        id: 'dia-checkin',
        titulo: 'Fazer o check-in',
        precisa: 'checkin',
        palavras: 'qr code seguro chegada cliente registar participantes grupos dividir google origem',
        intro: 'Todas as pessoas do grupo preenchem os seus dados no telemóvel, por causa do seguro.',
        passos: [
          'Abra **Check-in Diário** no portal e encontre a reserva. Também há um botão amarelo **Check-in** dentro da reserva.',
          'Carregue em **Check-in** e pergunte ao cliente de onde ouviu falar do The Park. Escolha a resposta e carregue em **Confirmar e Gerar QR**.',
          'Mostre o QR. Cada pessoa lê-o com o telemóvel e preenche os dados.',
          'Veja quantas pessoas já se inscreveram. Quando estiverem todas, carregue em **Concluído**.',
          'Se o grupo for grande, carregue em **Dividir em grupos**, escolha quantos são e arraste cada pessoa com o dedo para o seu grupo.',
        ],
        imagens: [
          ['checkin-lista', 'A lista do dia. Mostra quantas pessoas já se registaram.'],
          ['checkin-qr', 'O QR para mostrar ao cliente.'],
        ],
        pontos: ['Pode fechar e voltar mais tarde: o QR é o mesmo e quem já preencheu não repete.', 'O nome, o email e o telefone de cada pessoa aparecem na reserva, em **Check-ins**.'],
      },
      {
        id: 'dia-ocorrencias',
        titulo: 'Registar uma ocorrência',
        palavras: 'avaria problema partido acidente estragado faltou material',
        intro: 'Serve para tudo o que os outros precisam de saber: material partido, avarias, falta de produtos, problemas com um grupo.',
        passos: [
          'Carregue em **Ocorrências**, no topo de Reservas (ou em **Ocorrência**, dentro de uma reserva).',
          'Escreva o que aconteceu. Se quiser, escolha a reserva e junte uma foto.',
          'Carregue em **Guardar**.',
          'Quando estiver tratado, carregue em **Resolvida**.',
        ],
        imagens: [['ocorrencias', 'A janela das ocorrências.']],
      },
    ],
  },
  {
    id: 'reserva',
    titulo: 'Reservas',
    precisa: 'bookings',
    temas: [
      {
        id: 'reserva-nova',
        titulo: 'Fazer uma reserva',
        palavras: 'criar marcar nova telefone balcão cliente email confirmação free try out',
        intro: 'Carregue em **Nova reserva**. São três passos: atividade e hora, cliente, pagamento.',
        passos: [
          'Escolha o tipo (Experiência, Festas de Aniversário, Team Building, Escola ou Sala) e depois o produto.',
          'Diga quantas pessoas são.',
          'Escolha o dia e toque numa hora livre.',
          'Veja o resumo e carregue em **Continuar**.',
          'Escreva o nome, o telefone e o email. São os três obrigatórios. Se já for cliente, o nome aparece por baixo: toque nele.',
          'Diga como reservou: ao balcão, telefone, WhatsApp, email ou outro.',
          'Se houver alguma coisa que a equipa tenha de saber, escreva na **Mensagem importante**.',
          'Diga como pagou, ou escolha **Ainda não**.',
          'Carregue em **Criar reserva** e depois em **Sim, confirmar**.',
        ],
        imagens: [
          ['reserva-1', 'Primeiro passo: atividade e hora.'],
          ['reserva-2', 'Segundo passo: cliente.'],
          ['reserva-3', 'Terceiro passo: pagamento.'],
        ],
        pontos: [
          'O número de pessoas muda-se só em **Quantas pessoas?**. A experiência acompanha sozinha.',
          'Se o grupo se dividir por duas experiências, escolha as duas e diga no **Resumo**, com **−** e **+**, quantas pessoas são para cada uma.',
        ],
        avisos: ['O cliente recebe logo um email de confirmação. Não crie reservas a fingir e confirme o email antes de avançar.'],
      },
      {
        id: 'reserva-hora',
        titulo: 'Escolher a hora e os campos',
        palavras: 'grelha campo disponibilidade cheio ocupado fechado duração bloqueada',
        passos: [
          'Toque numa hora livre. O bloco verde é a sua reserva.',
          'Para dar mais tempo, arraste para baixo. Para ocupar mais campos, arraste para o lado.',
          'Para mudar de hora, arraste o bloco.',
        ],
        imagens: [['reserva-hora', 'A grelha com os três campos.']],
        tabela: [
          ['O que vê', 'O que quer dizer'],
          ['Cinzento claro com nome', 'Já há uma reserva.'],
          ['Amarelo', 'Pré-reserva de outro cliente. Dá para marcar por cima, mas o Office avisa primeiro.'],
          ['Cinzento escuro', 'Horas fechadas. Não dá para marcar.'],
          ['Vermelho', 'Há mais grupos do que campos a essa hora.'],
        ],
        pontos: ['As reservas podem começar das 8:00 às 20:00.', 'Se a hora estiver cheia, o Office avisa mas deixa marcar. Só avance se tiver a certeza de que cabem.', 'Barra por baixo de cada dia: verde tem muitas horas livres, amarelo tem poucas, cinzento não tem.'],
      },
      {
        id: 'reserva-tempo',
        titulo: 'Calcular quanto tempo demora',
        precisa: 'reservas',
        palavras: 'calculadora duração tempo cronograma plano grupos plank carnival gerir reservas hora acaba',
        intro: 'Abra **Calcular Tempo** no portal (antes chamava-se Gerir Reservas). Diz a que horas acaba um grupo grande e por que ordem cada um faz as atividades.',
        passos: [
          'Escreva quantas pessoas são.',
          'Escolha a hora de início.',
          'Diga se vão fazer Carnival.',
          'Carregue em **Gerar Plano**.',
          'Veja a duração total e a hora a que acaba. Mais abaixo está o que cada grupo faz e a que horas.',
        ],
        imagens: [['tempo', 'Um grupo de 14 pessoas às 14:30.']],
        pontos: ['Os grupos têm até 6 pessoas. A conta já inclui a chegada, a Plank e as trocas entre grupos.'],
        avisos: ['É só uma conta: não cria nem muda nenhuma reserva. Para marcar, use **Nova reserva**.'],
      },
      {
        id: 'reserva-festa',
        titulo: 'Festas de aniversário',
        palavras: 'anos menu bolo criança fim de semana preço mínimo desconto grupo',
        passos: [
          'Em **Nova reserva**, escolha **Festas de Aniversário** e o número de pessoas.',
          'Escolha o dia primeiro: o preço certo (semana, ou fim de semana e feriados) é posto pelo Office.',
          'Escolha o **Menu da festa**. É um menu por pessoa.',
          'No passo do cliente, escreva o nome e a idade de quem faz anos.',
        ],
        imagens: [['reserva-festa', 'Uma festa com menu.']],
        tabela: [
          ['Por pessoa', 'Preço'],
          ['Festa durante a semana', '16 €'],
          ['Festa ao fim de semana e feriados', '20 €'],
          ['Menu com bolo', '6,50 €'],
          ['Menu sem bolo', '4,50 €'],
        ],
        pontos: [
          'Mínimo de 12 pessoas. Com menos, faz-se uma reserva normal, a 22,50 € por pessoa.',
          'A partir de 19 pessoas há 10% de desconto na experiência. Os menus ficam ao mesmo preço. O Office faz a conta sozinho.',
          'Só pode trazer bolo de casa quem escolhe o menu sem bolo. Não se paga nada por isso.',
          'Os descontos não se juntam: ou o de grupo ou o código.',
        ],
      },
      {
        id: 'reserva-teambuilding',
        titulo: 'Team buildings',
        palavras: 'empresa grupo b2b catering bebidas consulta 30 nif',
        passos: [
          'Em **Nova reserva**, escolha **Team Building** e o número de pessoas.',
          'Junte as bebidas e o catering, se quiserem.',
          'No passo do cliente, abra **Dados para a fatura (opcional)** e escreva o NIF da empresa. O nome e a morada aparecem: carregue neles para os usar.',
        ],
        imagens: [['reserva-tb', 'Um team building com packs de bebidas.']],
        pontos: [
          'Preço: 22,50 € por pessoa, com o mínimo de 12 pessoas.',
          'A partir de 19 pessoas há 10% de desconto na experiência. As bebidas e o catering ficam ao mesmo preço.',
          'Com menos de 12 pessoas é uma reserva normal.',
        ],
        avisos: ['A partir de 30 pessoas o preço é sob consulta: fale com o Zé antes de fechar.'],
      },
      {
        id: 'reserva-salas',
        titulo: 'Escolas e salas',
        palavras: 'atl visita de estudo reunião formação coworking aluguer',
        pontos: [
          '**Escola**: visitas de estudo e ATL. Marca-se como uma experiência, com o número de alunos.',
          '**Sala**: escolha a sala, o dia e a hora. Não ocupa os campos.',
        ],
        tabela: [
          ['Sala', 'Preço'],
          ['Sala de reunião', '65 € por dia'],
          ['Sala de formação', '150 € por dia'],
          ['Coworking', '20 € por hora'],
        ],
      },
      {
        id: 'reserva-sinal',
        titulo: 'Receber só uma parte (sinal)',
        palavras: 'sinal metade adiantamento 50% reservar pagar depois',
        passos: [
          'No passo do pagamento, escolha como o cliente paga.',
          'Em **Quanto paga agora?**, escolha **Tudo** ou **Sinal (50%)**. O sinal é sempre metade do total.',
          'Crie a reserva. Fica marcado a vermelho o que falta pagar.',
        ],
        pontos: [
          'O sinal tem de ter fatura **no dia em que é recebido**. O Office ainda não a faz: avise logo um gestor, que faz no Cloudware a fatura e o recibo.',
          'Depois, na reserva, junte o número dessa fatura em **Juntar documento do Cloudware**.',
          'Quando o cliente pagar o resto, registe o pagamento na reserva e avise outra vez o gestor, para o recibo.',
          'Quem pagou sinal só pode baixar o número de pessoas até 48 horas antes. Depois disso, ou se faltar alguém no próprio dia, o valor não muda: não altere o número na reserva.',
        ],
        novo: {
          pontos: [
            'Os grupos e as empresas ficam com a reserva **Provisória** enquanto não pagarem 50%. Quando pagam, passa sozinha a **Marcada** e o cliente recebe o email de confirmação.',
            'Os primeiros 50% pagam-se em 5 dias e o resto até 48 horas antes. O que estiver atrasado aparece no ecrã **Hoje**, em **Pagamentos em atraso**. O Office avisa, mas não cancela nada sozinho.',
            'Os lembretes para confirmar o número de pessoas e pagar o resto vão sozinhos para o email do cliente.',
            'O que o cliente paga tem de ter fatura **no dia em que é recebido**. Enquanto o Office não a fizer, avise logo um gestor, que a faz no Cloudware, e junte o número em **Juntar documento do Cloudware**.',
          ],
        },
      },
      {
        id: 'reserva-pagina',
        titulo: 'A página da reserva',
        palavras: 'abrir detalhes estado editar histórico equipa',
        intro: 'Toque numa reserva para a abrir. Tudo o que é dela está aqui.',
        passos: [
          'O estado: **Provisória**, **Marcada**, **Concluída**, **Não apareceu** ou **Cancelada**.',
          '**Check-in** mostra logo o QR do grupo.',
          '**Editar** muda o dia, a hora, os dados do cliente e os da festa.',
          'O número de pessoas, o total, o que falta pagar e os check-ins feitos.',
          '**Nova mensagem**: recados para a equipa. Com a estrela, a mensagem aparece no ecrã Hoje.',
          '**Anexar Produtos** junta comida, bebidas ou outra coisa à conta.',
        ],
        imagens: [['reserva-pagina', 'A página de uma festa.']],
        pontos: [
          'Mais abaixo estão os pagamentos, as faturas, os check-ins e o histórico, que diz quem mudou o quê.',
          'Em **Equipa e contactos**, carregue nos nomes de quem vai acompanhar o grupo.',
          'Em **Inquérito de satisfação**, **Enviar agora** manda ao cliente um email a perguntar como correu.',
        ],
      },
      {
        id: 'reserva-mudar',
        titulo: 'Mudar o dia, a hora ou o número de pessoas',
        palavras: 'alterar remarcar trocar data adiar mais pessoas menos pessoas 48 horas',
        passos: [
          'Abra a reserva e carregue em **Editar**.',
          'Escolha o novo dia e a nova hora.',
          'Carregue em **Guardar**.',
          'Para mudar as pessoas, use **−** e **+** em **Nº de pessoas** e carregue em **Guardar**. O Office diz se falta pagar alguma coisa.',
        ],
        imagens: [['reserva-mudar', 'Editar uma reserva.']],
        pontos: [
          'A regra para o cliente é avisar até 48 horas antes.',
          'Quem reservou no site também o pode fazer sozinho, até 48 horas antes, no botão que vem no email.',
        ],
        avisos: ['Quando é a equipa a mudar, o cliente não recebe nenhum email. Avise-o sempre.'],
        novo: {
          pontos: [
            'Até 48 horas antes, o cliente pode mudar o dia e baixar o número de pessoas, até ao mínimo da experiência. Se já tinha pago a mais, use **Emitir voucher** na **Conta da reserva**.',
            'A menos de 48 horas o valor já não baixa. O Office pergunta o que fazer: **Mudar só as pessoas** muda o número e mantém o valor.',
            'Se o pedido chegou a tempo mas só agora é que o está a registar, escreva a hora certa em **Quando recebemos o pedido do cliente**. Fica no histórico.',
            'Mais pessoas à última hora: só se houver lugar, e pagam a diferença.',
            'As exceções são só para gestores.',
          ],
        },
      },
      {
        id: 'reserva-cancelar',
        titulo: 'Cancelar, ou o cliente não apareceu',
        palavras: 'anular cancelada devolução reembolso dinheiro de volta voucher faltou apagar',
        passos: [
          'Abra a reserva.',
          'No estado, escolha **Cancelada** ou **Não apareceu**. As horas ficam livres.',
          'Escreva o motivo numa mensagem, para todos saberem.',
        ],
        avisos: [
          'Não devolvemos dinheiro nem damos vouchers. O cliente pode mudar o dia ou a hora até 48 horas antes.',
          'Nunca peça para apagar uma reserva só porque foi cancelada: mude o estado e ela fica no histórico.',
        ],
        novo: {
          passos: [
            'Abra a reserva e, no estado, escolha **Cancelada**.',
            'Diga **Quando recebemos o pedido do cliente** e o motivo.',
            'Leia o que vai acontecer ao dinheiro: o Office faz as contas.',
            'Carregue em **Cancelar a reserva**. As horas ficam livres.',
            'Se saiu um voucher, mande-o ao cliente em **Enviar por email** ou **Enviar por WhatsApp**.',
          ],
          pontos: [
            'Pedido até 48 horas antes: o cliente muda o dia ou fica com um voucher de 6 meses do que pagou pelas experiências. A comida e as bebidas não entram.',
            'Pedido a menos de 48 horas, ou não apareceu: não há voucher nem dinheiro de volta, e o que faltava pagar não se cobra.',
            'Usar um voucher: na reserva nova, em **Pagamentos**, escreva o código e carregue em **Usar voucher**. Paga só as experiências; o resto paga-se à parte.',
            'Os vouchers estão todos em **Cartões presente**, no separador **Vouchers de compensação**. Não são cartões presente: não se vendem nem se usam no site.',
            'Se fomos nós a cancelar, fale com um gestor: o cliente escolhe entre o voucher e o dinheiro.',
          ],
          avisos: [
            'Isto vale para as reservas feitas desde que as regras novas começaram. Nas mais antigas só se muda o dia, até 48 horas antes.',
            'Nunca peça para apagar uma reserva só porque foi cancelada: mude o estado e ela fica no histórico.',
          ],
        },
      },
    ],
  },
  {
    id: 'vender',
    titulo: 'Vender e receber',
    precisa: 'bookings',
    temas: [
      {
        id: 'vender-venda',
        titulo: 'Vender no bar',
        palavras: 'venda snacks bebidas comida gelados dinheiro cartão mb way troco talão',
        intro: 'Para quem compra e paga na hora. Carregue em **Venda**, no topo de Reservas.',
        passos: [
          'Procure ou escolha a categoria.',
          'Toque nos produtos para os juntar. Outro toque no mesmo tira-o.',
          'Acerte as quantidades com **−** e **+** e confirme o total.',
          'Escolha como pagou. Em dinheiro, escreva quanto recebeu e o Office diz o troco.',
          'Se o cliente quiser contribuinte, escreva o NIF em **Dados para a fatura**.',
          'Carregue em **Finalizar** e depois em **Sim, confirmar**. A fatura sai logo na impressora.',
        ],
        imagens: [['venda', 'Uma venda no bar.']],
        avisos: ['Cada venda é uma fatura a sério, comunicada às Finanças. Não faça vendas para experimentar.'],
      },
      {
        id: 'vender-caixa',
        titulo: 'Abrir e fechar a caixa',
        palavras: 'fecho de caixa ponto de caixa gaveta dinheiro troco contar 50 euros terminal imprimir fim do dia',
        intro: 'Abre-se no início do dia e fecha-se no fim, para confirmar que o dinheiro está certo.',
        passos: [
          'Em **Reservas**, carregue em **Caixa**, no topo.',
          'Conte o dinheiro que está na gaveta, escreva quanto é e carregue em **Abrir caixa**. Deve haver sempre pelo menos 50 €.',
          '**Recebido** mostra quanto entrou em dinheiro, cartão, MB WAY e transferência.',
          'Se tirar ou puser dinheiro na gaveta sem ser de uma venda, escreva quanto e para quê, e carregue em **Guardar**.',
          '**Imprimir ponto de caixa** põe estas contas num talão, a qualquer hora.',
          'No fim do dia, carregue em **Fechar caixa**, conte o dinheiro e escreva quanto contou. O Office diz se está certo, se falta ou se sobra.',
          'Escreva quanto fica na caixa, retire o resto e carregue outra vez em **Fechar caixa**.',
        ],
        imagens: [['caixa', 'A caixa aberta, a meio do dia.']],
        pontos: [
          'Se não bater certo, tem de escrever porquê.',
          'Em **Cartão no terminal** pode escrever o total do terminal, para o comparar com o do Office.',
          'Depois de fechada, só um gestor a pode corrigir.',
        ],
        avisos: ['Faça todas as vendas no Office. O que for vendido diretamente no Cloudware não entra nestas contas.'],
      },
      {
        id: 'vender-conta',
        titulo: 'Vender a quem tem uma reserva',
        palavras: 'pagar já fatura ligar conta pagam depois fim conta aberta juntar consumo grupo',
        intro: 'Para a venda ficar ligada à reserva, quer paguem logo ou só no fim.',
        passos: [
          'Em **Venda**, junte os produtos.',
          'Em **É para uma reserva?**, escolha a reserva.',
          '**Se pagam já**, escolha como pagaram e carregue em **Finalizar**. A fatura sai na hora, como numa venda normal.',
          '**Se só pagam no fim**, escolha **Pagam depois** e carregue em **Finalizar**. No fim, abra a reserva e registe o pagamento de tudo.',
        ],
        pontos: ['O que já foi pago aparece na reserva, em **Produtos**, com o número da fatura.', 'O que fica para o fim também se pode juntar dentro da reserva, em **Anexar Produtos**.'],
      },
      {
        id: 'vender-playagain',
        titulo: 'Vender um Play Again',
        palavras: 'outra vez repetir segunda experiência 15 euros comissão',
        passos: [
          'Em **Venda**, escolha **Play Again** e a quantidade.',
          'Escolha de que reserva é e confirme o nome de quem comprou. Se não tiver reserva hoje, escolha **Não tem reserva hoje**.',
          'Em **Quem vendeu?**, confirme a pessoa: é ela que recebe a comissão.',
          'Escolha como pagou e carregue em **Finalizar**.',
        ],
        imagens: [['play-again', 'O Play Again pede de quem é e quem vendeu.']],
      },
      {
        id: 'vender-pagamento',
        titulo: 'Receber o que falta de uma reserva',
        palavras: 'pagamento pagar resto dividir metade cartão dinheiro registar',
        passos: [
          'Abra a reserva e vá a **Pagamentos**.',
          'Confirme o valor e escolha como pagou.',
          'Carregue em **Registar pagamento**. Quando fica tudo pago, a fatura sai sozinha.',
        ],
        imagens: [['pagamento', 'Registar um pagamento.']],
        pontos: ['Se várias pessoas pagarem cada uma a sua parte, registe um pagamento de cada vez.', 'Enganou-se num pagamento? Só um admin o pode anular.'],
      },
      {
        id: 'vender-fatura',
        titulo: 'Faturas: NIF, email e segunda via',
        palavras: 'fatura contribuinte pdf imprimir enviar talão recibo empresa nif',
        intro: 'As faturas estão dentro da reserva, em **Faturas e outros documentos**.',
        passos: [
          '**Abrir PDF** mostra a fatura e **Imprimir** tira outra via.',
          '**Enviar por email**: escolha para que email vai e carregue em **Enviar**.',
        ],
        imagens: [['fatura', 'As faturas de uma reserva.']],
        pontos: [
          'As faturas não vão sozinhas por email: se o cliente a quiser, use **Enviar por email**.',
          'O NIF escreve-se **antes** de a fatura sair, em **Dados para a fatura**.',
          'Se não saiu fatura e a reserva está toda paga, carregue em **Faturar**.',
        ],
        avisos: ['Uma fatura emitida não se apaga nem se muda. Se tiver um erro, fale com um gestor.'],
      },
      {
        id: 'vender-codigos',
        titulo: 'Códigos promocionais e descontos',
        palavras: 'desconto promoção cupão percentagem voucher pin gestor',
        passos: [
          'No resumo da reserva ou da venda, escreva o código em **Código promocional**.',
          'Carregue em **Aplicar**. O desconto entra logo no total.',
          'Se o código pedir o PIN de um gestor, chame um.',
        ],
        pontos: [
          'No separador **Códigos promocionais** estão os que existem e até quando valem.',
          'Os descontos não se juntam: um grupo que já tem os 10% não leva código.',
          'Se um código não der, o Office diz porquê: acabou, já foi usado, não vale nesse dia, ou só vale no site.',
        ],
      },
      {
        id: 'vender-cartoes',
        titulo: 'Vender um cartão presente',
        palavras: 'gift card oferta oferecer prenda voucher código validade',
        intro: 'Vendem-se de 1 a 10 participantes, a 22,50 € cada, e valem 12 meses. Não têm desconto.',
        passos: [
          'Em **Venda**, escolha **Cartão presente** e o número de participantes.',
          'Escolha como pagou e carregue em **Finalizar**.',
          'O código aparece no fim: dê-o ao cliente.',
        ],
        pontos: ['Se o código não aparecer, abra **Ver venda** e carregue em **Criar código**.'],
      },
      {
        id: 'vender-cartao-usar',
        titulo: 'Receber com um cartão presente',
        palavras: 'gift card usar gastar saldo descontar voucher código validade prazo',
        passos: [
          'Faça a reserva e, no pagamento, escolha **Ainda não**.',
          'Abra o separador **Cartões presente**, escreva o código e carregue em **Procurar**. Veja o saldo e o prazo.',
          'Escreva o valor e o número da reserva e carregue em **Descontar**.',
          'Volte à reserva e, em **Pagamentos**, registe esse valor como **Voucher / Cartão presente**.',
        ],
        imagens: [['cartao-presente', 'Um cartão com saldo.']],
        pontos: ['Se o cartão não chegar para tudo, receba o resto em dinheiro, cartão ou MB WAY e, no fim, carregue em **Faturar**.', 'O que é pago com o cartão não leva fatura: ela já saiu quando o cartão foi vendido.'],
      },
      {
        id: 'vender-autoconsumo',
        titulo: 'Autoconsumo da equipa',
        palavras: 'consumo próprio café funcionário beber comer',
        intro: 'O que a equipa come ou bebe também se regista.',
        passos: [
          'Em **Venda**, junte os produtos.',
          'Em Pagamento, escolha **Autoconsumo** e carregue em **Finalizar**.',
          'Confirme que está no seu nome. Não se paga nada e não sai fatura.',
        ],
      },
    ],
  },
  {
    id: 'bebidas',
    titulo: 'Bebidas dos grupos',
    precisa: 'bookings',
    temas: [
      {
        id: 'bebidas-packs',
        titulo: 'Que packs existem',
        palavras: 'preço bar aberto pack duas bebidas espumante team building',
        tabela: [
          ['Por pessoa, com IVA', 'Sem espumante', 'Com espumante'],
          ['Pack de 2 bebidas', '3,49 €', '4,99 €'],
          ['1 hora de bar aberto', '12,30 €', '14,99 €'],
          ['2 horas de bar aberto', '24,60 €', '29,98 €'],
        ],
        pontos: [
          'As 2 horas só se vendem no Office, ao fazer a reserva. No site há só 1 hora.',
          'O pack escolhe-se ao fazer a reserva. No dia, a reserva mostra uma caixa amarela com o que foi comprado.',
        ],
      },
      {
        id: 'bebidas-pack',
        titulo: 'Servir um pack de bebidas',
        palavras: 'registar bebida servida faltam stock anular',
        intro: 'São 2 bebidas por pessoa. Regista-se cada bebida quando é servida.',
        passos: [
          'Abra a reserva. A caixa **Pack de bebidas** diz quantas já foram servidas e quantas faltam.',
          'Carregue em **Registar bebidas**.',
          'Escolha as bebidas e confirme.',
        ],
        imagens: [['pack-bebidas', 'Um pack de bebidas numa reserva.']],
        pontos: ['Não se cobra nada: já estão pagas no pack. Saem logo do stock.', 'Enganou-se? Carregue em **Anular** ao lado da bebida e ela volta ao stock.'],
      },
      {
        id: 'bebidas-bar',
        titulo: 'Bar aberto',
        palavras: 'começar parar pausar relógio tempo 1 hora 2 horas acabar',
        passos: [
          'Quando o grupo estiver pronto, abra a reserva e carregue em **Começar bar aberto**. O tempo é o que foi vendido.',
          'O relógio mostra quanto falta e a que horas acaba.',
          '**Registar bebidas**: registe tudo o que for servido.',
          'Se for preciso parar um bocado, use **Pausar** e depois **Retomar**.',
        ],
        imagens: [['bar-aberto', 'Um bar aberto a decorrer.']],
        avisos: ['**Parar** acaba o bar aberto e não dá para retomar. Se carregou em Começar por engano, use **Voltar ao início**: as bebidas registadas ficam.'],
      },
      {
        id: 'bebidas-espumante',
        titulo: 'Espumante',
        palavras: 'champanhe copo garrafa vender',
        intro: 'O espumante só se serve a quem comprou um pack **com espumante**. Não se vende à parte, nem ao copo nem à garrafa.',
        pontos: ['A caixa da reserva diz **Com espumante** ou **Sem espumante**. Se só algumas pessoas o compraram, diz para quantas é.'],
      },
    ],
  },
  {
    id: 'leads',
    titulo: 'Leads (CRM)',
    precisa: 'crm',
    temas: [
      {
        id: 'leads-inicio',
        titulo: 'O que tratar primeiro',
        palavras: 'crm início atenção paradas por contactar respostas tarefas',
        intro: 'Uma lead é alguém que pediu informações e ainda não reservou. Quanto mais depressa se responde, mais reservas se fazem. O **Início** do CRM diz por onde começar.',
        passos: [
          '**Novas, por contactar**: ainda ninguém lhes disse nada. Comece aqui.',
          '**Pré-reservas aceites: fazer a reserva**: o cliente já disse que sim.',
          '**Respostas de clientes por ler**: responderam a um email.',
          '**Clientes para voltar a contactar**: chegou o dia combinado.',
          '**Leads paradas há mais tempo**: ninguém lhes mexe há 3 dias ou mais.',
        ],
        imagens: [['crm-inicio', 'O Início do CRM.']],
      },
      {
        id: 'leads-quais',
        titulo: 'Que leads pode tratar',
        palavras: 'b2b b2c gestores manager empresa escola mais de 30 pessoas só para ver',
        tabela: [
          ['Lead', 'Quem trata'],
          ['B2C: pessoas, festas, amigos, famílias', 'Toda a equipa'],
          ['Escolas (School trip)', 'Toda a equipa'],
          ['B2B: empresas até 30 pessoas', 'Toda a equipa'],
          ['B2B: empresas com mais de 30 pessoas', 'Os gestores'],
        ],
        pontos: ['As que são dos gestores também se veem, mas aparecem com o aviso **Só para ver** e os botões desligados. Um gestor pode passar-lhe uma: aí já a pode tratar.'],
      },
      {
        id: 'leads-lista',
        titulo: 'A lista de leads',
        palavras: 'procurar filtros vistas ordenar abertas minhas todas',
        passos: [
          'Leads que um gestor lhe enviou. O número vermelho no separador diz quantas são. Depois de as ver, carregue em **Marcar como vistas**.',
          'A vista: **Abertas**, **As minhas**, **Paradas**, **Contacto em atraso** ou **Todas**.',
          'Procure pelo nome, email, telefone, empresa ou número.',
          '**Filtros**: por fase, tipo, datas e mais. Ficam guardados até os tirar.',
          'Carregue numa linha para abrir a lead.',
        ],
        imagens: [['leads-lista', 'A lista de leads.']],
        pontos: ['Se não encontra uma lead, veja primeiro se tem algum filtro ligado.'],
      },
      {
        id: 'leads-nova',
        titulo: 'Registar uma lead nova',
        palavras: 'criar telefonema pedido informação orçamento',
        intro: 'Alguém ligou ou passou no balcão a pedir preços? Registe logo: 30% da comissão das experiências fica para quem criou a lead.',
        passos: [
          'No CRM, carregue em **Nova lead**.',
          'Escolha **B2B** (empresa, escola ou instituição) ou **B2C** (uma pessoa).',
          'Escreva o nome, o apelido e o telefone ou o email.',
          'Preencha o que o cliente quer: tipo de evento, pessoas, dia e hora.',
          'Carregue em **Guardar**.',
        ],
        imagens: [['lead-nova', 'Uma lead nova.']],
        pontos: ['As leads B2B vão para os admins e managers.'],
      },
      {
        id: 'leads-pagina',
        titulo: 'A página da lead',
        palavras: 'abrir dados cliente percurso atividade emails',
        passos: [
          'Os contactos do cliente e há quanto tempo ninguém mexe na lead.',
          'A fase em que está.',
          '**Fazer a reserva**: abre uma reserva já com os dados preenchidos.',
          '**Novo email**, **Nova tarefa**, **Registar chamada** e **Nota**.',
          'Tudo o que já se falou, do mais recente para o mais antigo.',
        ],
        imagens: [['lead-pagina', 'Uma lead com a resposta do cliente.']],
      },
      {
        id: 'leads-email',
        titulo: 'Responder por email com um modelo',
        palavras: 'escrever enviar template proposta orçamento follow up assinatura anexar',
        passos: [
          'Na lead, carregue em **Novo email** (ou em **Responder**, por baixo do email do cliente).',
          'Escolha o **Modelo**: há para festas, team buildings, escolas e pedidos do site. O texto aparece já com o nome do cliente.',
          'Leia tudo e mude o que for preciso.',
          'Se quiser, junte ficheiros (até 4 MB no total).',
          'Carregue em **Enviar**.',
        ],
        imagens: [['lead-email', 'Um email com um modelo.']],
        pontos: [
          'A assinatura vai sozinha: Equipa The Park e o seu nome.',
          'Nos modelos, **Primeiro email** é para o primeiro contacto. **Follow-up** é para quem não respondeu: ao fim de 2, 4 e 6 dias.',
          'Quando o cliente responde, a resposta aparece na lead e no Início do CRM.',
        ],
      },
      {
        id: 'leads-chamada',
        titulo: 'Chamadas, tarefas e notas',
        palavras: 'telefonar ligar lembrar lembrete prazo não atendeu',
        pontos: [
          '**Registar chamada**: diga se atendeu, não atendeu, pediu para ligar depois ou se o número está errado. Assim todos sabem que já se tentou.',
          '**Nova tarefa**: o que é preciso fazer, até quando e quem faz. Aparece no portal dessa pessoa.',
          '**Nota**: para guardar uma informação sobre o cliente.',
        ],
      },
      {
        id: 'leads-fases',
        titulo: 'As fases de uma lead',
        palavras: 'new contacted offer sent slot blocked booked invoiced lost estado mudar',
        intro: 'Para mudar de fase, carregue nela e depois em **Mudar para esta fase**.',
        tabela: [
          ['Fase', 'Quando'],
          ['New', 'Acabou de chegar, ninguém falou com o cliente.'],
          ['Contacted', 'Já se ligou ou escreveu.'],
          ['Offer sent', 'Já tem a proposta com os preços.'],
          ['Slot blocked', 'As horas estão guardadas para ele (pré-reserva).'],
          ['Booked', 'Já tem reserva. Muda sozinha quando faz a reserva a partir da lead.'],
          ['Invoiced', 'Já está paga e faturada.'],
          ['Lost', 'Não avançou. É preciso dizer porquê: preço, data, sem resposta, escolheu outro sítio, cancelou ou outro.'],
        ],
      },
      {
        id: 'leads-prereserva',
        titulo: 'Guardar as horas enquanto o cliente decide',
        palavras: 'pré-reserva bloquear horas slot segurar confirmar prazo libertar',
        passos: [
          'Na lead, desça até **Disponibilidade** e escolha o dia e a hora.',
          'Confirme as pessoas e durante quantos dias ficam guardadas (3, se não mudar).',
          'Em **Escolher produtos**, junte o que o cliente quer. Ele vê a lista e os preços.',
          'Carregue em **Bloquear as horas**. O cliente recebe um email com um botão para confirmar.',
        ],
        imagens: [['pre-reserva', 'Guardar horas para um cliente.']],
        pontos: [
          'Quando o cliente confirma, a caixa fica verde e a lead aparece no Início do CRM. Falta só **Fazer a reserva**.',
          'Se o prazo acabar, as horas voltam a ficar livres. Para as soltar antes, carregue em **Libertar já**.',
        ],
      },
      {
        id: 'leads-reserva',
        titulo: 'Passar uma lead a reserva',
        palavras: 'converter fechar vender booked comissão 70%',
        passos: [
          'Na lead, carregue em **Fazer a reserva**.',
          'Os dados do cliente já vêm preenchidos. Confirme a atividade, as pessoas e a hora.',
          'Acabe a reserva como as outras. A lead passa sozinha a **Booked**.',
        ],
        avisos: ['Faça sempre a reserva por este botão, e não em Nova reserva. É assim que o Office sabe quem criou a lead e quem a fechou, e divide bem a comissão.'],
      },
    ],
  },
  {
    id: 'comissoes',
    titulo: 'Comissões',
    precisa: 'bookings',
    temas: [
      {
        id: 'comissoes-ver',
        titulo: 'Ver as minhas comissões',
        palavras: 'quanto ganhei mês ano valor vendas',
        intro: 'Em **Reservas**, abra o separador **Comissões**. Cada pessoa só vê as suas.',
        passos: [
          'Escolha o mês com as setas.',
          'O que vendeu, o que ganhou no mês e o que ganhou no ano.',
          'As vendas por tipo. Carregue numa linha para ver cada venda.',
          'O plano, com o escalão em que o mês vai.',
        ],
        imagens: [['comissoes', 'As comissões de janeiro (valores inventados).']],
        pontos: ['Este plano já está a contar, desde dezembro de 2026.', 'Todos os valores são sem IVA.', 'A comissão conta quando o cliente paga, não quando reserva.'],
      },
      {
        id: 'comissoes-escaloes',
        titulo: 'Quanto se ganha',
        palavras: 'escalão percentagem tabela 10% 15% 20% bar faturação plano',
        intro: 'Nas experiências, a percentagem depende do que o The Park já faturou nesse mês. No bar é sempre 15%.',
        tabela: [
          ['Faturação do mês (sem IVA)', 'Experiências VR', 'Bar'],
          ['Até 15 000 €', '0%', '15%'],
          ['De 15 000 € a 20 000 €', '10%', '15%'],
          ['De 20 000 € a 25 000 €', '15%', '15%'],
          ['A partir de 25 000 €', '20%', '15%'],
        ],
        pontos: [
          'Contam como experiências: experiências VR, festas, team buildings, visitas de escolas e Play Again.',
          'Cada percentagem conta só na parte que passa o limite.',
          'O bar é de quem vende, com a sua conta aberta.',
        ],
      },
      {
        id: 'comissoes-divisao',
        titulo: 'Quem recebe: 30% e 70%',
        palavras: 'dividir criou lead fechou site redes sociais facebook equipa whatsapp bot',
        tabela: [
          ['De onde veio a reserva', 'Quem recebe'],
          ['Lead criada por alguém da equipa', '30% quem criou a lead, 70% quem fez a reserva'],
          ['Criou a lead e fez a reserva', '100%'],
          ['Marcada diretamente ao balcão, por telefone, WhatsApp ou email', '100% quem fez a reserva'],
          ['Lead das redes sociais ou de campanhas', '100% quem fez a reserva'],
          ['Pedido feito pelo cliente no site ou ao assistente automático do WhatsApp', '70% quem fez a reserva'],
          ['Reserva feita pelo cliente no site', 'Não dá comissão'],
        ],
        pontos: ['Estas partes são da comissão, não da venda: 70% de uma comissão de 20 € são 14 €.', 'Se forem várias pessoas a fechar, os 70% dividem-se por igual.'],
      },
      {
        id: 'comissoes-exemplos',
        titulo: 'Exemplos com as contas feitas',
        palavras: 'exemplo calcular conta iva quanto dá',
        pontos: [
          '**Experiência para 6 pessoas**, marcada por si, com o The Park nos 22 000 € do mês. O cliente paga 135 €, que são 109,76 € sem IVA. A 15% dá **16,46 €**.',
          '**Festa de 14 pessoas ao sábado**, com o The Park nos 16 000 €. A experiência custa 280 €, que são 227,64 € sem IVA. A 10% dá 22,76 €. Se a lead era de outra pessoa, ela recebe **6,83 €** e quem fez a reserva recebe **15,93 €**. O menu não conta.',
          '**Passar o limite a meio**: o The Park vai nos 14 900 € e faz uma venda de 300 € sem IVA. Os primeiros 100 € são a 0% e os outros 200 € a 10%. Dá **20 €**.',
          '**Bar**: vendeu 100 € sem IVA durante o mês. A 15% dá **15 €**, seja qual for a faturação.',
        ],
      },
      {
        id: 'comissoes-nao',
        titulo: 'O que não dá comissão',
        palavras: 'excluído menus catering salas cartões presente packs',
        pontos: ['Menus das festas e catering.', 'Packs de bebidas e bar aberto.', 'Aluguer de salas.', 'Cartões presente.', 'Reservas que o cliente faz sozinho no site.', 'O que é vendido por administradores, gestores e marketing.'],
      },
    ],
  },
  {
    id: 'horario',
    titulo: 'Horário e horas',
    temas: [
      {
        id: 'horario-disponibilidade',
        titulo: 'Dizer quando não pode trabalhar',
        precisa: 'disponibilidade',
        palavras: 'disponibilidade férias folga indisponível exame',
        intro: 'Abra **Minha Disponibilidade** no portal. Marque só o que **não** pode: o resto conta como disponível.',
        passos: [
          'Carregue nos dias. Pode escolher vários.',
          'Escolha as horas em que não pode, ou marque o dia todo.',
          'Carregue em **Marcar como Indisponível**.',
        ],
        imagens: [['disponibilidade', 'Marcar um dia em que não pode.']],
        pontos: ['Para tirar, carregue no dia e depois em **Remover**.', 'Marque com antecedência: o horário é feito a partir daqui.'],
      },
      {
        id: 'horario-trocar',
        titulo: 'Ver o horário e trocar um turno',
        precisa: 'horario',
        palavras: 'turno troca colega substituir semana escala',
        intro: 'Abra **Horário** no portal. O seu código aparece destacado.',
        passos: [
          'Combine primeiro com a outra pessoa.',
          'Carregue no seu turno.',
          'Escolha as horas que quer passar, ou **Selecionar todos**.',
          'Escolha a pessoa e carregue em **Confirmar Troca**.',
        ],
        imagens: [['horario', 'Trocar um turno.']],
        pontos: ['Só pode trocar os seus turnos.', 'Todas as trocas ficam em **Histórico de Trocas**.'],
        avisos: ['A troca vale logo que confirma: o Office não pergunta nada à outra pessoa.'],
      },
      {
        id: 'horario-horas',
        titulo: 'Escrever as minhas horas',
        precisa: 'minhasHoras',
        palavras: 'registar ponto entrada saída trabalhei salário esqueci',
        intro: 'Abra **As Minhas Horas** no portal, de preferência no fim de cada turno.',
        passos: [
          'Carregue no dia.',
          'Escreva a entrada e a saída. Se fez o turno todo, carregue em **Usar o turno**.',
          'Se fez uma pausa, carregue em **+ Outro período**.',
          'Carregue em **Guardar**.',
        ],
        imagens: [['horas', 'Escrever as horas de um dia.']],
        pontos: ['Em cima está o total do mês e os dias que faltam.', 'Depois de o mês ser fechado pelo admin já não dá para mudar.'],
      },
    ],
  },
  {
    id: 'duvidas',
    titulo: 'Dúvidas e problemas',
    temas: [
      {
        id: 'duvidas-nunca',
        titulo: 'O que nunca fazer',
        palavras: 'proibido cuidado erros atenção regras',
        pontos: [
          'Trabalhar na conta de outra pessoa ou dar o seu PIN.',
          'Fazer vendas ou reservas para experimentar: saem faturas e emails verdadeiros.',
          'Prometer dinheiro de volta, ou um voucher que o Office não deu.',
          'Vender espumante à parte.',
          'Fechar o preço de um team building de 30 ou mais pessoas sem falar com o Zé.',
          'Passar a alguém os dados dos clientes.',
        ],
      },
      {
        id: 'duvidas-talao',
        titulo: 'A fatura não saiu na impressora',
        precisa: 'bookings',
        palavras: 'imprimir impressora desligada papel talão',
        passos: [
          'Veja se a impressora está ligada e tem papel, e se o computador da entrada está ligado.',
          'Abra a reserva ou a venda e vá a **Faturas e outros documentos**.',
          'Se a fatura estiver lá, carregue em **Imprimir**. Não faça a venda outra vez.',
          'Se não estiver, carregue em **Faturar**.',
        ],
      },
      {
        id: 'duvidas-venda',
        titulo: 'Enganei-me numa venda',
        precisa: 'bookings',
        palavras: 'erro anular produto errado nota de crédito corrigir',
        intro: 'Se já saiu a fatura, não dá para apagar nem mudar. Fale logo com um gestor e diga o número da venda: ele trata da correção.',
      },
      {
        id: 'duvidas-email',
        titulo: 'O cliente diz que não recebeu o email',
        precisa: 'bookings',
        palavras: 'confirmação spam lixo não chegou',
        passos: [
          'Peça-lhe para ver no lixo ou no spam. Os emails vêm de **porto@thepark.pt**.',
          'Abra a reserva e veja se o email está bem escrito.',
          'Se estava errado, corrija em **Editar** e dê-lhe os dados da reserva por telefone. O email de confirmação só vai uma vez, quando a reserva é criada.',
        ],
      },
      {
        id: 'duvidas-dinheiro',
        titulo: 'O cliente quer o dinheiro de volta',
        precisa: 'bookings',
        palavras: 'reembolso devolver cancelar voucher reclamar',
        intro: 'Não devolvemos dinheiro nem damos vouchers. Ofereça a mudança de dia ou de hora, que se pode fazer até 48 horas antes. Se o cliente insistir, passe a um gestor.',
        novo: { intro: 'Não devolvemos dinheiro. Até 48 horas antes, o cliente pode mudar o dia ou ficar com um voucher de 6 meses do que pagou pelas experiências. A menos de 48 horas não há voucher. Se o cliente insistir, passe a um gestor.' },
      },
      {
        id: 'duvidas-botao',
        titulo: 'Um botão está apagado ou não me deixa mudar',
        palavras: 'cinzento desligado bloqueado não funciona não dá',
        pontos: [
          'Falta preencher alguma coisa. O Office diz o que falta por baixo do botão.',
          'A reserva já tem fatura: os produtos e os pagamentos já não se mudam.',
          'A lead é dos gestores: aparece o aviso **Só para ver**.',
        ],
      },
      {
        id: 'duvidas-lingua',
        titulo: 'O Office está em inglês',
        palavras: 'idioma português língua pt en traduzir',
        intro: 'No portal, carregue em **PT**, no topo. Fica guardado nesse aparelho.',
      },
      {
        id: 'duvidas-outra',
        titulo: 'Não encontrei o que precisava',
        palavras: 'ajuda falar contacto suporte',
        intro: 'Pergunte a um gestor. Se for um erro do Office, diga o que estava a fazer e a que horas.',
      },
    ],
  },
]

const limpa = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Procura em todo o manual, sem ligar a acentos. Primeiro as partes com mais palavras do que se escreveu; o título vale mais do que o texto. */
export function procurar(capitulos: Capitulo[], busca: string) {
  const palavras = limpa(busca).split(/[^a-z0-9%]+/).filter(p => p.length > 1).map(p => (p.length > 4 ? p.replace(/s$/, '') : p))
  const achados = capitulos.flatMap(capitulo => capitulo.temas.map(tema => {
    const { id: _, titulo, palavras: outras = '', imagens: __, precisa: ___, novo: ____, ...resto } = tema
    const zonas: [string, number][] = [[limpa(titulo), 9], [limpa(outras), 4], [limpa(JSON.stringify(resto)), 1]]
    const pontos = palavras.map(p => zonas.reduce((s, [z, peso]) => s + (z.includes(p) ? peso : 0), 0))
    return { capitulo, tema, quantas: pontos.filter(Boolean).length, total: pontos.reduce((a, b) => a + b, 0) }
  }))
  const melhor = Math.max(1, ...achados.map(a => a.quantas))
  return achados.filter(a => a.quantas === melhor).sort((a, b) => b.total - a.total)
}
