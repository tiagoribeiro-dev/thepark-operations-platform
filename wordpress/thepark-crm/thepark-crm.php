<?php
/**
 * Plugin Name: The Park CRM
 * Description: Envia os formulários do Fluent Forms (pedidos de orçamento e contactos), as reservas do WooCommerce e as reservas por concluir para a plataforma The Park. Os códigos de desconto do Office valem no site.
 * Version: 1.24.1
 * Author: The Park VR Porto
 *
 * Configuração: em Ferramentas > The Park CRM (endereço da plataforma e chave secreta).
 * Também se pode pôr no wp-config.php, que tem prioridade:
 *   define('THEPARK_CRM_URL', 'https://endereco-da-plataforma');
 *   define('THEPARK_CRM_SECRET', 'a mesma chave que WORDPRESS_WEBHOOK_SECRET na plataforma');
 */

if (!defined('ABSPATH')) {
    exit;
}

/** [endereço, chave] ou null se ainda não estiver configurado */
function thepark_crm_config()
{
    $url = defined('THEPARK_CRM_URL') ? THEPARK_CRM_URL : get_option('thepark_crm_url', '');
    $chave = defined('THEPARK_CRM_SECRET') ? THEPARK_CRM_SECRET : get_option('thepark_crm_secret', '');
    return $url && $chave ? [rtrim($url, '/'), $chave] : null;
}

// Formulários que vão para o CRM: 3 = Contactos do website, 4 = Empresas, eventos e escolas
const THEPARK_CRM_FORMULARIOS = [3, 4];

function thepark_crm_enviar($entryId, $formData, $form)
{
    $config = thepark_crm_config();
    if (!$config) {
        return;
    }
    $formId = is_object($form) ? (int) $form->id : (int) $form;
    if (!in_array($formId, THEPARK_CRM_FORMULARIOS, true)) {
        return;
    }

    // Página onde a pessoa preencheu (com os códigos dos anúncios): o primeiro endereço da visita, se estiver guardado
    $pagina = isset($_COOKIE['thepark_entrada']) ? wp_unslash($_COOKIE['thepark_entrada']) : '';
    if (!$pagina && !empty($formData['_wp_http_referer'])) {
        $pagina = (string) $formData['_wp_http_referer'];
    }

    // Tira os campos técnicos do Fluent Forms (tokens, nonce, referer)
    $campos = [];
    foreach ((array) $formData as $chave => $valor) {
        if (strpos((string) $chave, '_') === 0 || strpos((string) $chave, 'item_') === 0) {
            continue;
        }
        $campos[$chave] = $valor;
    }

    $resposta = wp_remote_post($config[0] . '/api/integracoes/wordpress/formulario', [
        'timeout' => 8,
        'headers' => [
            'Content-Type' => 'application/json',
            'X-ThePark-Secret' => $config[1],
        ],
        'body' => wp_json_encode([
            'form_id' => $formId,
            'entry_id' => (int) $entryId,
            'campos' => $campos,
            'pagina' => substr(esc_url_raw($pagina), 0, 1000),
        ]),
    ]);

    // O pedido do cliente fica sempre guardado no Fluent Forms; aqui só registamos se o envio falhou
    if (is_wp_error($resposta)) {
        error_log('[The Park CRM] Falha ao enviar formulário ' . $formId . ': ' . $resposta->get_error_message());
    } elseif (wp_remote_retrieve_response_code($resposta) >= 300) {
        error_log('[The Park CRM] O CRM respondeu ' . wp_remote_retrieve_response_code($resposta) . ' ao formulário ' . $formId);
    }
}

// Quem chega por um anúncio (utm_source, fbclid, gclid, li_fat_id) ou pelo ChatGPT anda por várias páginas antes de preencher
// ou de pagar: guarda-se o endereço de entrada durante 30 dias. Do ChatGPT sem utm_source, marca-se pelo site de onde veio.
add_action('wp_footer', function () {
    echo "<script>(function(){var s=location.search;if(!/[?&](utm_source|fbclid|gclid|gbraid|wbraid|li_fat_id)=/.test(s)){if(!/(^|\\.)(chatgpt\\.com|openai\\.com)$/.test((document.referrer.split('/')[2]||'')))return;s+=(s?'&':'?')+'utm_source=chatgpt.com'}document.cookie='thepark_entrada='+encodeURIComponent((location.pathname+s).slice(0,900))+';path=/;max-age=2592000;SameSite=Lax;Secure'})()</script>";
});

// A reserva paga no site leva o endereço de entrada (o pagamento confirma-se depois, sem o browser do cliente)
function thepark_crm_guardar_entrada($order)
{
    if (is_numeric($order)) {
        $order = wc_get_order($order);
    }
    if ($order && !empty($_COOKIE['thepark_entrada'])) {
        $order->update_meta_data('_thepark_entrada', substr(esc_url_raw(wp_unslash($_COOKIE['thepark_entrada'])), 0, 1000));
        $order->save();
    }
}
add_action('woocommerce_checkout_order_created', 'thepark_crm_guardar_entrada');
add_action('woocommerce_store_api_checkout_order_processed', 'thepark_crm_guardar_entrada');

// Nome novo e nome antigo do mesmo evento (depende da versão do Fluent Forms)
add_action('fluentform/submission_inserted', 'thepark_crm_enviar', 10, 3);
add_action('fluentform_submission_inserted', 'thepark_crm_enviar', 10, 3);


// ---------------------------------------------------------------------------
// Reservas do WooCommerce -> Bookings na plataforma
// Sempre que uma encomenda muda de estado (paga, concluída, cancelada, reembolsada) é enviada.
// A plataforma cria uma Booking por cada data+hora e não duplica se a mesma encomenda chegar outra vez.
// ---------------------------------------------------------------------------

/** Linhas da encomenda como a plataforma as lê (a meta que começa por "_" é interna do WooCommerce) */
function thepark_crm_linhas($order)
{
    $linhas = [];
    foreach ($order->get_items() as $item) {
        $meta = [];
        foreach ($item->get_meta_data() as $m) {
            $d = $m->get_data();
            if (strpos((string) $d['key'], '_') === 0) {
                continue;
            }
            $meta[$d['key']] = is_scalar($d['value']) ? (string) $d['value'] : '';
        }
        $linhas[] = [
            'produto_id' => (int) $item->get_product_id(),
            'nome' => $item->get_name(),
            'quantidade' => (int) $item->get_quantity(),
            'total' => (float) $item->get_total() + (float) $item->get_total_tax(),
            // Antes do código de desconto: a fatura mostra o preço inicial e o desconto
            'subtotal' => (float) $item->get_subtotal() + (float) $item->get_subtotal_tax(),
            'iva' => (float) $item->get_total_tax(),
            'meta' => $meta,
        ];
    }
    return $linhas;
}

function thepark_crm_enviar_encomenda($orderId)
{
    $config = thepark_crm_config();
    if (!$config || !function_exists('wc_get_order')) {
        return;
    }
    $order = wc_get_order($orderId);
    if (!$order) {
        return;
    }
    $linhas = thepark_crm_linhas($order);

    // Fatura com NIF: os campos que o cliente preenche no checkout
    $fatura = function ($campo) use ($order) {
        return (string) $order->get_meta('_wc_other/thepark/invoice-' . $campo);
    };
    $outros = $fatura('details') === 'other';

    $data = function ($d) {
        return $d ? $d->date('c') : null;
    };

    $resposta = wp_remote_post($config[0] . '/api/integracoes/wordpress/encomenda', [
        'timeout' => 8,
        'headers' => [
            'Content-Type' => 'application/json',
            'X-ThePark-Secret' => $config[1],
        ],
        'body' => wp_json_encode([
            'id' => (int) $order->get_id(),
            'numero' => (string) $order->get_order_number(),
            'estado' => $order->get_status(),
            'criada_em' => $data($order->get_date_created()),
            'paga_em' => $data($order->get_date_paid()),
            'metodo_pagamento' => $order->get_payment_method_title(),
            'metodo_pagamento_id' => $order->get_payment_method(),
            'total' => (float) $order->get_total(),
            'nota_cliente' => $order->get_customer_note(),
            'pagina' => (string) $order->get_meta('_thepark_entrada'),
            'cliente' => [
                'nome' => $order->get_billing_first_name(),
                'apelido' => $order->get_billing_last_name(),
                'email' => $order->get_billing_email(),
                'telefone' => $order->get_billing_phone(),
                'empresa' => $order->get_billing_company(),
                // A caixa "receber novidades e promoções" do checkout (functions.php): '1', '0' ou '' nas encomendas antigas
                'novidades' => (string) $order->get_meta('_wc_other/thepark/novidades'),
                // O texto que a pessoa viu na caixa (constante no functions.php do tema), como prova do consentimento
                'novidades_texto' => defined('THEPARK_TEXTO_NOVIDADES') ? THEPARK_TEXTO_NOVIDADES : '',
                'fatura' => !$fatura('with-nif') ? null : [
                    'nif' => $fatura('nif'),
                    'pais' => $fatura('country'),
                    'nome' => $outros ? $fatura('name') : '', // vazio = o nome de quem reservou
                    'morada' => $outros ? $fatura('address') : trim($order->get_billing_address_1() . ' ' . $order->get_billing_address_2()),
                    'codigo_postal' => $outros ? $fatura('postcode') : $order->get_billing_postcode(),
                    'cidade' => $outros ? $fatura('city') : $order->get_billing_city(),
                ],
            ],
            'linhas' => $linhas,
            // Códigos de desconto usados (os do Office contam lá os usos)
            'cupoes' => array_values(array_map('strtoupper', $order->get_coupon_codes())),
            // Cartões presente usados para pagar (o total da encomenda já vem sem eles)
            'cartoes' => array_map(function ($item) {
                return ['valor' => (float) $item->get_amount()];
            }, array_values($order->get_items('pw_gift_card'))),
        ]),
    ]);

    // A encomenda fica sempre no WooCommerce; aqui só registamos se o envio falhou
    if (is_wp_error($resposta)) {
        error_log('[The Park CRM] Falha ao enviar encomenda ' . $orderId . ': ' . $resposta->get_error_message());
    } elseif (wp_remote_retrieve_response_code($resposta) >= 300) {
        error_log('[The Park CRM] A plataforma respondeu ' . wp_remote_retrieve_response_code($resposta) . ' à encomenda ' . $orderId);
    }
}

function thepark_crm_estado_encomenda($orderId, $de, $para)
{
    if (in_array($para, ['processing', 'completed', 'on-hold', 'cancelled', 'refunded'], true)) {
        thepark_crm_enviar_encomenda($orderId);
    }
}
add_action('woocommerce_order_status_changed', 'thepark_crm_estado_encomenda', 20, 3);

// ---------------------------------------------------------------------------
// Reservas por concluir: quem escreve o email no checkout e não paga.
// De 15 em 15 minutos, as encomendas paradas há mais de 1 hora (e menos de 1 dia) vão para a plataforma,
// que cria uma lead e manda ao cliente um email de lembrete (com código de desconto se aceitou novidades). Cada encomenda só vai uma vez.
// ---------------------------------------------------------------------------

function thepark_crm_carrinhos()
{
    $config = thepark_crm_config();
    if (!$config || !function_exists('wc_get_orders')) {
        return;
    }
    $agora = time();
    $paradas = wc_get_orders([
        'status' => ['wc-checkout-draft', 'wc-pending', 'wc-failed'],
        'date_modified' => ($agora - DAY_IN_SECONDS) . '...' . ($agora - HOUR_IN_SECONDS),
        'limit' => 30,
    ]);
    foreach ($paradas as $order) {
        $email = $order->get_billing_email();
        $criada = $order->get_date_created();
        $mexida = $order->get_date_modified();
        // Só as do site (as que a equipa cria no wp-admin ficam de fora), com email, e só uma vez cada
        if (!$email || !$criada || $order->get_meta('_thepark_lembrete') || !in_array($order->get_created_via(), ['checkout', 'store-api'], true)) {
            continue;
        }
        // Parada há mais de 1 hora e há menos de 1 dia (confirma o filtro de cima: uma reserva antiga nunca recebe o lembrete)
        if (!$mexida || $mexida->getTimestamp() > $agora - HOUR_IN_SECONDS || $mexida->getTimestamp() < $agora - DAY_IN_SECONDS) {
            continue;
        }
        // Se entretanto pagou noutra encomenda, não se lembra nada
        $pagou = wc_get_orders([
            'billing_email' => $email,
            'status' => ['wc-processing', 'wc-completed', 'wc-on-hold'],
            'date_created' => '>=' . $criada->getTimestamp(),
            'limit' => 1,
            'return' => 'ids',
        ]);
        if (!$pagou) {
            $resposta = wp_remote_post($config[0] . '/api/integracoes/wordpress/carrinho', [
                'timeout' => 20,
                'headers' => [
                    'Content-Type' => 'application/json',
                    'X-ThePark-Secret' => $config[1],
                ],
                'body' => wp_json_encode([
                    'id' => (int) $order->get_id(),
                    'numero' => (string) $order->get_order_number(),
                    'estado' => $order->get_status(),
                    'total' => (float) $order->get_total(),
                    'cliente' => [
                        'nome' => $order->get_billing_first_name(),
                        'apelido' => $order->get_billing_last_name(),
                        'email' => $email,
                        'telefone' => $order->get_billing_phone(),
                        'empresa' => $order->get_billing_company(),
                    ],
                    'linhas' => thepark_crm_linhas($order),
                    // A caixa "receber novidades e promoções": '1' = aceitou (só assim leva código de desconto)
                    'novidades' => (string) $order->get_meta('_wc_other/thepark/novidades'),
                ]),
            ]);
            // Se a plataforma não respondeu, tenta-se outra vez daqui a 1 hora
            if (is_wp_error($resposta) || wp_remote_retrieve_response_code($resposta) >= 500) {
                error_log('[The Park CRM] Reserva por concluir ' . $order->get_id() . ' não foi: ' . (is_wp_error($resposta) ? $resposta->get_error_message() : wp_remote_retrieve_response_code($resposta)));
                continue;
            }
        }
        $order->update_meta_data('_thepark_lembrete', $pagou ? 'pagou noutra' : gmdate('c'));
        $order->save_meta_data();
    }
}
add_action('thepark_crm_carrinhos', 'thepark_crm_carrinhos');

// Corre de 15 em 15 minutos no Action Scheduler do WooCommerce (Ferramentas > Ações agendadas, grupo thepark-crm)
add_action('admin_init', function () {
    if (!function_exists('as_has_scheduled_action')) {
        return;
    }
    // A versão antiga corria de hora a hora: volta a agendar uma vez
    if ((int) get_option('thepark_crm_carrinhos_intervalo') !== 15 * MINUTE_IN_SECONDS) {
        as_unschedule_all_actions('thepark_crm_carrinhos');
        update_option('thepark_crm_carrinhos_intervalo', 15 * MINUTE_IN_SECONDS, false);
    }
    if (!as_has_scheduled_action('thepark_crm_carrinhos')) {
        as_schedule_recurring_action(time() + 60, 15 * MINUTE_IN_SECONDS, 'thepark_crm_carrinhos', [], 'thepark-crm');
    }
});
register_deactivation_hook(__FILE__, function () {
    if (function_exists('as_unschedule_all_actions')) {
        as_unschedule_all_actions('thepark_crm_carrinhos');
    }
});

// ---------------------------------------------------------------------------
// Horas livres: a página Reservar pergunta à plataforma em que horas o grupo já não cabe.
// Se a plataforma não responder, o site deixa reservar na mesma (não se perdem vendas por isso).
// ---------------------------------------------------------------------------

function thepark_crm_horas_cheias($data, $pessoas, $oferta, $recente = true)
{
    $config = thepark_crm_config();
    $dias = preg_match('/^\d{4}-\d{2}-\d{2}$/', $data) ? (strtotime($data) - time()) / DAY_IN_SECONDS : -99;
    if (!$config || $dias < -2 || $dias > 400 || $pessoas < 1 || $pessoas > 1000) {
        return [];
    }
    $chave = 'thepark_horas_' . md5($data . '|' . $pessoas . '|' . $oferta);
    $guardado = $recente ? get_transient($chave) : false;
    if (is_array($guardado)) {
        return $guardado;
    }
    $endereco = add_query_arg(['data' => $data, 'pessoas' => $pessoas, 'oferta' => $oferta], $config[0] . '/api/integracoes/wordpress/horas');
    $resposta = wp_remote_get($endereco, ['timeout' => 5, 'headers' => ['X-ThePark-Secret' => $config[1]]]);
    if (is_wp_error($resposta) || wp_remote_retrieve_response_code($resposta) !== 200) {
        return [];
    }
    $corpo = json_decode(wp_remote_retrieve_body($resposta), true);
    $cheias = isset($corpo['cheias']) && is_array($corpo['cheias']) ? array_values(array_filter($corpo['cheias'], 'is_string')) : [];
    set_transient($chave, $cheias, MINUTE_IN_SECONDS);
    return $cheias;
}

add_action('rest_api_init', function () {
    register_rest_route('thepark/v1', '/horas', [
        'methods' => 'GET',
        'permission_callback' => '__return_true', // só diz horas cheias, nada de clientes
        'callback' => function ($pedido) {
            $cheias = thepark_crm_horas_cheias((string) $pedido['data'], (int) $pedido['pessoas'], sanitize_key((string) $pedido['oferta']));
            return new WP_REST_Response(['cheias' => $cheias], 200, ['Cache-Control' => 'no-store']);
        },
    ]);
});

// Ao enviar a reserva confirma-se outra vez (alguém pode ter ficado com a hora entretanto)
add_action('init', function () {
    if (empty($_POST['tp_booking_nonce']) || empty($_POST['tp_date']) || empty($_POST['tp_time'])) {
        return;
    }
    $ler = function ($campo) {
        return isset($_POST[$campo]) && is_string($_POST[$campo]) ? sanitize_text_field(wp_unslash($_POST[$campo])) : '';
    };
    if (in_array($ler('tp_time'), thepark_crm_horas_cheias($ler('tp_date'), (int) $ler('quantity'), sanitize_key($ler('tp_offer')), false), true)) {
        // O formulário envia para a própria página, e aí o wp_get_referer() não devolve nada
        wp_safe_redirect(add_query_arg('tp_cheia', '1', wp_get_raw_referer() ?: home_url('/')));
        exit;
    }
}, 1);

// Ao pagar confirma-se outra vez: as pessoas podem ter mudado no carrinho, ou alguém pode ter ficado com a hora.
// shortcut: não cruza reservas do mesmo carrinho a horas diferentes que se sobreponham; mudar se houver grupos a fazer isso
function thepark_crm_confirmar_lugares($erros)
{
    $aPagar = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && preg_match('#[/=]checkout#', $_SERVER['REQUEST_URI'] ?? '');
    $reservas = [];
    foreach (WC()->cart->get_cart() as $linha) {
        if (empty($linha['tp_date']) || empty($linha['tp_time']) || !empty($linha['tp_parent_key'])) {
            continue; // os menus e extras vão com a reserva
        }
        $k = $linha['tp_date'] . ' ' . $linha['tp_time'];
        // O Pack Família é 1 linha para 4 pessoas (tp_pessoas)
        $reservas[$k] = [$linha['tp_date'], $linha['tp_time'], (string) ($linha['tp_offer'] ?? ''), ($reservas[$k][3] ?? 0) + (int) ($linha['tp_pessoas'] ?? $linha['quantity'])];
    }
    foreach ($reservas as [$data, $hora, $oferta, $pessoas]) {
        if (in_array($hora, thepark_crm_horas_cheias($data, $pessoas, $oferta, !$aPagar), true)) {
            $erros->add('thepark_sem_lugar', sprintf('Dia %s às %s já não há lugar para %d pessoas. Remove essa reserva do carrinho e escolhe outra hora, por favor.', date('d/m/Y', strtotime($data)), $hora, $pessoas));
        }
    }
}
add_action('woocommerce_store_api_cart_errors', 'thepark_crm_confirmar_lugares');
add_action('woocommerce_after_checkout_validation', function ($dados, $erros) {
    thepark_crm_confirmar_lugares($erros);
}, 10, 2);

add_action('wp_footer', function () {
    if (!thepark_crm_config()) {
        return;
    }
    echo '<style>.tp-time-slots button.tp-cheia{opacity:.35;text-decoration:line-through;cursor:not-allowed}.tp-aviso-cheia{padding:12px 16px;border-radius:12px;background:#fdecec;color:#8a1c1c;font-weight:600}</style>';
    echo '<script>var THEPARK_HORAS=' . wp_json_encode(rest_url('thepark/v1/horas')) . ';</script>';
    ?>
<script>
(function () {
  var form = document.querySelector('.tp-direct-booking form[method="post"]');
  if (!form) return;
  var campo = function (n) { return form.querySelector('[name="' + n + '"]'); };
  var dia = campo('tp_date'), hora = campo('tp_time'), qtd = campo('quantity'), oferta = campo('tp_offer');
  if (!dia || !hora || !qtd) return;
  var pedido = '', cheias = [], espera;
  function pintar() {
    form.querySelectorAll('.tp-time-slots button').forEach(function (b) {
      var x = cheias.indexOf(b.dataset.time) >= 0;
      b.classList.toggle('tp-cheia', x);
      b.setAttribute('aria-disabled', String(x));
      b.title = x ? 'Já não há lugar a esta hora' : '';
    });
    if (cheias.indexOf(hora.value) >= 0) {
      hora.value = '';
      hora.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  function ver() {
    var k = dia.value + '|' + qtd.value;
    if (k === pedido || !dia.value || !(qtd.value > 0)) return;
    pedido = k;
    var u = new URL(THEPARK_HORAS);
    u.searchParams.set('data', dia.value);
    u.searchParams.set('pessoas', qtd.value);
    u.searchParams.set('oferta', oferta ? oferta.value : '');
    fetch(u).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      if (k !== pedido) return;
      cheias = j.cheias || [];
      pintar();
    }).catch(function () {});
  }
  form.addEventListener('click', function (e) {
    if (e.target.closest('.tp-time-slots button.tp-cheia')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  ['click', 'change', 'input'].forEach(function (n) {
    document.addEventListener(n, function () { clearTimeout(espera); espera = setTimeout(ver, 250); });
  });
  if (/[?&]tp_cheia=1/.test(location.search)) {
    var aviso = document.createElement('p');
    aviso.setAttribute('role', 'alert');
    aviso.className = 'tp-aviso-cheia';
    aviso.textContent = 'Essa hora acabou de ficar sem lugar. Escolhe outra, por favor.';
    form.prepend(aviso);
  }
  ver();
})();
</script>
    <?php
}, 30);

// O Stripe só aceita o número do MB WAY com indicativo, e quase ninguém o escreve:
// com o MB WAY escolhido no checkout, o número passa sozinho para o formato +351912345678.
add_action('wp_footer', function () {
    if (!function_exists('is_checkout') || !is_checkout()) {
        return;
    }
    ?>
<script>
addEventListener('load', function () {
  var d = window.wp && wp.data;
  if (!d || !d.select('wc/store/payment') || !d.select('wc/store/cart')) return;
  d.subscribe(function () {
    if (d.select('wc/store/payment').getActivePaymentMethod() !== 'stripe_mbway') return;
    var tel = d.select('wc/store/cart').getCustomerData().billingAddress.phone || '';
    var n = tel.replace(/[^0-9+]/g, '').replace(/^00/, '+').replace(/^(351)?([0-9]{9})$/, '+351$2');
    if (n !== tel && /^[+][0-9]{8,15}$/.test(n)) d.dispatch('wc/store/cart').setBillingAddress({ phone: n });
  });
});
</script>
    <?php
}, 30);

// ---------------------------------------------------------------------------
// Cartões presente (plugin "PW WooCommerce Gift Cards"): os códigos e os saldos estão no site.
// A plataforma vê-os e muda-os por aqui (Bookings > Cartões presente), com a chave secreta.
// ---------------------------------------------------------------------------

/** '' = sem prazo. A versão grátis do plugin respeita o prazo, mas não deixa mudá-lo. */
function thepark_crm_cartao_prazo($id, $data)
{
    global $wpdb;
    $wpdb->update($wpdb->pimwick_gift_card, ['expiration_date' => $data ?: null], ['pimwick_gift_card_id' => $id]);
}

function thepark_crm_cartao_meses()
{
    return (int) get_option('thepark_crm_cartao_meses', 0); // 0 = sem prazo
}

add_action('pwgc_activity_create', function ($cartao) {
    if (thepark_crm_cartao_meses() > 0) {
        thepark_crm_cartao_prazo($cartao->get_id(), wp_date('Y-m-d', strtotime('+' . thepark_crm_cartao_meses() . ' months')));
    }
});

add_filter('pwgc_gift_card_can_be_redeemed', function ($erro, $numero) {
    $cartao = new PW_Gift_Card($numero);
    return $erro || !$cartao->has_expired() ? $erro : 'Este cartão presente acabou em ' . date('d/m/Y', strtotime($cartao->get_expiration_date())) . '.';
}, 10, 2);

// O prazo tem de se ver antes de comprar e no email do cartão
add_action('woocommerce_before_add_to_cart_button', function () {
    global $product;
    if (!is_object($product) || $product->get_type() !== 'pw-gift-card') {
        return;
    }
    $meses = thepark_crm_cartao_meses();
    if ($meses > 0) {
        echo '<p>O cartão é válido durante ' . ($meses === 1 ? '1 mês' : $meses . ' meses') . ' a partir da compra.</p>';
    }
    echo '<p>Podes desistir da compra no prazo de 14 dias. Devolvemos o valor que ainda não foi usado. <a href="' . esc_url(thepark_crm_link_desistir()) . '" style="color:#006e76">Condições e modelo de pedido</a></p>';
});

// Desistir da compra de um cartão: a lei (DL 24/2014, artigos 4.º, 6.º e 10.º) manda avisar antes da compra e no email;
// sem o aviso, o prazo de 14 dias passa a ter mais 12 meses. As regras são as do ponto 6 dos termos: mudar nos dois sítios.
function thepark_crm_link_desistir()
{
    return get_permalink(wc_terms_and_conditions_page_id()) . '#livre-resolucao';
}
add_action('woocommerce_email_after_order_table', function ($order, $paraAdmin = false, $texto = false) {
    if ($paraAdmin || !is_object($order) || !$order->is_paid()) {
        return;
    }
    $cartoes = array_filter($order->get_items(), function ($item) {
        return $item->get_meta('pw_gift_card_amount') !== '';
    });
    if (!$cartoes) {
        return;
    }
    $data = $order->get_date_created() ? wc_format_datetime($order->get_date_created(), 'd/m/Y') : '';
    $regra = 'Podes desistir da compra no prazo de 14 dias a contar do dia da compra, sem indicar o motivo. Antes do fim do prazo, envia uma declaração clara para porto@thepark.pt. Devolvemos o valor que ainda não foi usado, no prazo de 14 dias a contar do dia em que recebemos o pedido, pelo mesmo meio de pagamento. O cartão fica sem efeito assim que recebemos o pedido. Este direito é dos consumidores e não se aplica a compras feitas por empresas.';
    $modelo = [
        'Para: Artsyference, Lda., Rua D. João I, n.º 316, 4450-162 Matosinhos, porto@thepark.pt',
        'Comunico que resolvo o meu contrato de compra do seguinte: Cartão Presente The Park VR Porto, reserva n.º ' . $order->get_order_number() . '.',
        'Comprado em: ' . $data,
        'Nome do consumidor:',
        'Endereço do consumidor:',
        'Assinatura do consumidor (só se for enviado em papel):',
        'Data:',
    ];
    if ($texto) {
        echo "\nDesistir da compra do Cartão Presente\n" . $regra . "\n\nModelo de pedido (não é obrigatório):\n" . implode("\n", $modelo) . "\n\nTermos e Condições: " . esc_url_raw(thepark_crm_link_desistir()) . "\n";
        return;
    }
    echo '<h2 style="margin:24px 0 8px">Desistir da compra do Cartão Presente</h2><p style="margin:0 0 12px">' . esc_html($regra) . '</p>'
        . '<p style="margin:0 0 12px"><strong>Modelo de pedido (não é obrigatório)</strong><br>' . implode('<br>', array_map('esc_html', $modelo)) . '</p>'
        . '<p style="margin:0 0 24px"><a href="' . esc_url(thepark_crm_link_desistir()) . '" style="color:#006e76">Ver os Termos e Condições</a></p>';
}, 21, 3);
add_action('woocommerce_email_footer', function ($email = null) {
    $numero = is_object($email) && $email->id === 'pwgc_email' && is_object($email->object) ? $email->object->gift_card_number : '';
    $prazo = $numero && class_exists('PW_Gift_Card') ? (new PW_Gift_Card($numero))->get_expiration_date() : '';
    if ($prazo) {
        echo '<p style="text-align:center">Válido até ' . date('d/m/Y', strtotime($prazo)) . '.</p>';
    }
}, 5);

// ---------------------------------------------------------------------------
// Mudar a reserva: o cliente pode mudar o dia, a hora ou juntar pessoas até 48h antes, numa página da plataforma.
// O link leva o nº da encomenda assinado com a chave (a plataforma faz a mesma conta para o confirmar).

/** Link para mudar as reservas desta encomenda, ou '' se não tiver reservas pagas */
function thepark_crm_link_alterar($order)
{
    $config = thepark_crm_config();
    if (!$config || !is_object($order) || !$order->is_paid()) {
        return '';
    }
    foreach ($order->get_items() as $item) {
        if ($item->get_meta('Data pretendida')) {
            $id = (int) $order->get_id();
            return $config[0] . '/reserva/' . $id . '-' . substr(hash_hmac('sha256', 'alterar:' . $id, $config[1]), 0, 32);
        }
    }
    return '';
}
add_action('woocommerce_email_after_order_table', function ($order, $paraAdmin = false, $texto = false) {
    $link = $paraAdmin ? '' : thepark_crm_link_alterar($order);
    if (!$link) {
        return;
    }
    if ($texto) {
        echo "\nPrecisas de mudar o dia, a hora ou juntar pessoas? Podes fazê-lo até 48 horas antes:\n" . esc_url_raw($link) . "\n";
        return;
    }
    echo '<p style="margin:24px 0 8px">Precisas de mudar o dia, a hora ou juntar pessoas? Podes fazê-lo até 48 horas antes.</p>'
        . '<p style="margin:0 0 24px"><a href="' . esc_url($link) . '" style="display:inline-block;padding:12px 20px;background:#f9ed32;color:#20203f;font-weight:700;border-radius:10px;text-decoration:none">Mudar a reserva</a></p>';
}, 20, 3);
// Na página de obrigado e em "A minha conta"
add_action('woocommerce_order_details_after_order_table', function ($order) {
    $link = thepark_crm_link_alterar($order);
    if ($link) {
        echo '<p class="thepark-mudar-reserva" style="margin:20px 0">Precisas de mudar o dia, a hora ou juntar pessoas? <a href="' . esc_url($link) . '" style="font-weight:700">Mudar a reserva</a> (até 48 horas antes).</p>';
    }
});

// ---------------------------------------------------------------------------
// Emails do WooCommerce: dizem "reserva" e não "encomenda", não levam fotos dos produtos (não têm: saía a imagem
// genérica em WebP, que o Outlook não mostra) e o logótipo (WooCommerce > Definições > Emails > Imagem de cabeçalho)
// vai dentro do email, porque o Outlook bloqueia as imagens por link e mostrava quadrados vazios.
// ---------------------------------------------------------------------------

/** "encomenda(s)" -> "reserva(s)" (as duas palavras são femininas, o resto da frase fica certo) */
function thepark_crm_reserva($texto)
{
    return str_replace(
        ['encomendou', 'Encomendou', 'encomende', 'Encomende', 'encomenda', 'Encomenda', 'ENCOMENDA'],
        ['reservou', 'Reservou', 'reserve', 'Reserve', 'reserva', 'Reserva', 'RESERVA'],
        (string) $texto
    );
}
// O site diz "reserva" em todo o lado, nunca "encomenda": textos do WooCommerce e dos plugins (PHP e JavaScript),
// páginas, títulos e menus. Só no que o cliente vê (o wp-admin fica como está) e nunca nos endereços (slugs).
function thepark_crm_reserva_no_site($texto)
{
    if (!is_string($texto) || stripos($texto, 'encomend') === false || (is_admin() && !wp_doing_ajax())) {
        return $texto;
    }
    return thepark_crm_reserva($texto);
}
add_filter('gettext', 'thepark_crm_reserva_no_site', 20);
add_filter('ngettext', 'thepark_crm_reserva_no_site', 20);
add_filter('gettext_with_context', function ($t, $original, $contexto) {
    return stripos((string) $contexto, 'slug') !== false ? $t : thepark_crm_reserva_no_site($t);
}, 20, 3);
add_filter('ngettext_with_context', function ($t, $um, $varios, $n, $contexto) {
    return stripos((string) $contexto, 'slug') !== false ? $t : thepark_crm_reserva_no_site($t);
}, 20, 5);
// Páginas, títulos e menus: só o texto entre etiquetas, nunca os links
$thepark_crm_reserva_html = function ($html) {
    if (!is_string($html) || stripos($html, 'encomend') === false || is_admin()) {
        return $html;
    }
    return preg_replace_callback('/(^|>)([^<]+)/u', function ($m) {
        return $m[1] . thepark_crm_reserva($m[2]);
    }, $html);
};
foreach (['the_content', 'the_title', 'nav_menu_item_title', 'widget_text', 'widget_block_content'] as $filtro) {
    add_filter($filtro, $thepark_crm_reserva_html, 99);
}
// Os textos do carrinho e do pagamento (blocos em JavaScript)
add_filter('load_script_translations', function ($json) {
    if (!is_string($json) || stripos($json, 'encomend') === false) {
        return $json;
    }
    $t = json_decode($json, true);
    if (!is_array($t)) {
        return $json;
    }
    array_walk_recursive($t, function (&$v) {
        if (is_string($v)) {
            $v = thepark_crm_reserva($v);
        }
    });
    return wp_json_encode($t);
}, 20);

// Só no texto que se lê, nunca dentro dos links (ex. /minha-conta/encomendas/)
add_filter('woocommerce_mail_content', function ($html) {
    return preg_replace_callback('/>[^<]+</u', function ($m) {
        return thepark_crm_reserva($m[0]);
    }, (string) $html);
}, 20);
add_filter('woocommerce_mail_callback_params', function ($params) {
    $params[1] = thepark_crm_reserva($params[1]); // o assunto
    return $params;
}, 20);
add_filter('woocommerce_email_order_items_args', function ($args) {
    $args['show_image'] = false;
    return $args;
});
// O anúncio da app do WooCommerce (em inglês) no fim do email "Nova reserva" para a equipa
add_action('woocommerce_email_footer', function ($email = null) {
    if (is_object($email) && is_callable([$email, 'mobile_messaging'])) {
        remove_action('woocommerce_email_footer', [$email, 'mobile_messaging'], 9);
    }
}, 1);
/** Os emails que não são do WooCommerce (formulários, newsletter) levam o desenho dos dele: logótipo, título grande, texto e contactos ao centro em baixo. Só junta o que faltar. */
function thepark_crm_com_marca($html, $logo)
{
    $letra = "font-family:'Helvetica Neue',Helvetica,Roboto,Arial,sans-serif";
    $contactos = preg_match('/Rua D\. Jo(ã|&atilde;)o I/', $html) ? '' : wp_kses_post(get_option('woocommerce_email_footer_text'));
    if ($contactos !== '') {
        $contactos = '<div style="border-top:1px solid #d5d5d5;padding:32px;' . $letra . ';font-size:12px;line-height:1.7;text-align:center;color:#787c82">' . $contactos . '</div>';
    }
    $inicio = preg_match('/<body\b[^>]*>/i', $html, $m, PREG_OFFSET_CAPTURE) ? $m[0][1] + strlen($m[0][0]) : 0;
    $fim = strripos($html, '</body>');
    $fim = $fim === false ? strlen($html) : $fim;
    if (strpos($html, $logo) !== false) {
        return substr_replace($html, $contactos, $fim, 0);
    }
    $dentro = substr($html, $inicio, $fim - $inicio);
    // O primeiro título fica grande, e as tabelas dos formulários (600px) têm de caber no telemóvel
    $dentro = preg_replace(
        ['/<h[12]\b[^>]*>(.*?)<\/h[12]>/is', '/(<table\b[^>]*\bwidth=")600"/i'],
        ['<h1 style="margin:0 0 20px;' . $letra . ';font-size:32px;font-weight:700;letter-spacing:-1px;line-height:1.2;color:#1e1e1e">$1</h1>', '${1}100%"'],
        $dentro,
        1
    ) ?: $dentro;
    return substr_replace(
        $html,
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff"><tr><td align="center">'
            . '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%;max-width:600px;text-align:left">'
            . '<tr><td style="padding:32px 32px 0"><a href="https://thepark.pt"><img src="' . esc_url($logo) . '" alt="The Park VR Porto" width="120" style="display:block;border:0;width:120px;height:auto"></a></td></tr>'
            . '<tr><td style="padding:20px 32px 24px;' . $letra . ';font-size:16px;line-height:1.5;color:#4b4b4b">' . $dentro . '</td></tr>'
            . '<tr><td>' . $contactos . '</td></tr></table></td></tr></table>',
        $inicio,
        $fim - $inicio
    );
}
// Sem a moldura cinzenta e o "Powered by" do Fluent Forms, que ficavam à volta do nosso desenho
add_filter('fluentform/email_header', function () {
    return '<div>';
});
add_filter('fluentform/email_footer', function () {
    return '</div>';
});
add_action('phpmailer_init', function ($mail) {
    $logo = (string) get_option('woocommerce_email_header_image');
    $pasta = wp_get_upload_dir();
    if ($logo === '' || strpos($logo, $pasta['baseurl'] . '/') !== 0) {
        return;
    }
    if ($mail->ContentType === 'text/html') {
        $mail->Body = thepark_crm_com_marca($mail->Body, $logo);
    }
    if (strpos($mail->Body, $logo) === false) {
        return;
    }
    $ficheiro = $pasta['basedir'] . substr($logo, strlen($pasta['baseurl']));
    if (is_readable($ficheiro)) {
        $mail->addEmbeddedImage($ficheiro, 'thepark-logo', wp_basename($ficheiro));
        $mail->Body = str_replace($logo, 'cid:thepark-logo', $mail->Body);
    }
});

// Emails do WooCommerce: as frases que a tradução oficial ainda tem em inglês (o resto já vem em português)
add_filter('gettext_woocommerce', function ($traducao, $texto) {
    static $pt = [
        // Para a equipa
        'Order failed: #{order_number}' => 'A reserva #{order_number} falhou',
        'Unfortunately, the payment for order #%1$s from %2$s has failed. The order was as follows:' => 'Infelizmente, o pagamento da reserva #%1$s de %2$s falhou. Os detalhes da reserva são os seguintes:',
        'We hope they’ll be back soon! Read more about <a href="https://woocommerce.com/document/managing-orders/">troubleshooting failed payments</a>.' => 'Esperamos que volte em breve! Saiba mais sobre <a href="https://woocommerce.com/document/managing-orders/">como resolver pagamentos falhados</a>.',
        'Order cancelled: #{order_number}' => 'A reserva #{order_number} foi cancelada',
        'We’re getting in touch to let you know that order #%1$s from %2$s has been cancelled.' => 'Informamos que a reserva #%1$s de %2$s foi cancelada.',
        '[{site_title}] Payment gateway "{gateway_title}" enabled' => '[{site_title}] Método de pagamento "{gateway_title}" ativado',
        'Payment gateway "{gateway_title}" enabled' => 'Método de pagamento "{gateway_title}" ativado',
        'Howdy %s,' => 'Olá %s,',
        'The payment gateway "%1$s" was just enabled on this site: %2$s' => 'O método de pagamento "%1$s" acabou de ser ativado neste site: %2$s',
        'If you did not enable this payment gateway, please log in to your site and consider disabling it here:' => 'Se não foi a equipa a ativá-lo, entre no site e desative-o aqui:',
        'This email has been sent to %s' => 'Este email foi enviado para %s',
        'If this was intentional, you can safely ignore and delete this email.' => 'Se foi de propósito, pode ignorar e apagar este email.',
        // Para o cliente
        'We’re getting in touch to let you know that your order #%1$s has been cancelled.' => 'Informamos que a sua reserva #%1$s foi cancelada.',
        'Order refunded: {order_number}' => 'A reserva #{order_number} foi reembolsada',
        'Partial refund: Order {order_number}' => 'A reserva #{order_number} foi reembolsada em parte',
        'Your order from %s has been partially refunded.' => 'A sua reserva de %s foi reembolsada em parte.',
        'If you need any help with your order, please contact us at {store_email}.' => 'Se precisar de ajuda com a sua reserva, por favor, entre em contacto connosco através do email {store_email}.',
        'Sorry, your order on %1$s was unsuccessful. Your order details are below, with a link to try your payment again: %2$s' => 'Infelizmente, a sua reserva em %1$s não foi concluída com sucesso. Abaixo estão os detalhes da reserva e uma ligação para tentar o pagamento outra vez: %2$s',
        'Username: <b>%s</b>' => 'Utilizador: <b>%s</b>',
        'If you didn’t make this request, just ignore this email. If you’d like to proceed, reset your password via the link below:' => 'Se não fez este pedido, ignore este email. Para continuar, reponha a sua senha através da ligação abaixo:',
        // Compras na loja pela app do WooCommerce
        'Your in-store purchase #%1$s at %2$s' => 'A sua compra #%1$s em %2$s',
        'Thank you for your in-store purchase' => 'Obrigado pela sua compra',
        'Your %1$s order #%2$s has been refunded' => 'A sua compra #%2$s em %1$s foi reembolsada',
        'Your %1$s order #%2$s has been partially refunded' => 'A sua compra #%2$s em %1$s foi reembolsada em parte',
        'Auth code:' => 'Código de autorização:',
        'Time of payment:' => 'Hora do pagamento:',
        'Change due:' => 'Troco:',
    ];
    return $pt[$texto] ?? $traducao;
}, 10, 2);

// Newsletter (FluentCRM): as páginas e os emails para gerir e cancelar a subscrição vinham em inglês ou em português do Brasil.
// O email de confirmação e a página "Subscrição confirmada" mudam-se nas definições do FluentCRM (Double Opt-in).
add_filter('gettext_fluent-crm', function ($traducao, $texto) {
    static $pt = [
        'Email Confirmation' => 'Confirmação por email',
        'Sorry, your confirmation URL is not valid' => 'Este link já não é válido. Faz de novo a subscrição no nosso site, por favor.',
        'Request Unsubscribe' => 'Cancelar subscrição',
        'Get Unsubscribe Link' => 'Cancelar subscrição',
        'We could not identify you. Enter your email address and we will email you an unsubscribe link.' => 'Escreve o teu email e enviamos-te um link para cancelares a subscrição.',
        'Request Subscription Management Link' => 'Gerir a tua subscrição',
        'Get a link to manage your subscription' => 'Gerir a tua subscrição',
        'We could not identify you. Enter your email address and we will email you a link to manage your subscription.' => 'Escreve o teu email e enviamos-te um link para gerires a tua subscrição.',
        'Your Email Address' => 'O teu email',
        'Email me the link' => 'Enviar o link',
        'Please provide a valid email address' => 'Escreve um email válido, por favor.',
        'If this email exists in our system, we\'ve sent a confirmation link to your inbox.' => 'Se este email estiver na nossa lista, vais receber já um link.',
        'Unsubscribe' => 'Cancelar subscrição',
        'We\'re sorry to see you go.' => 'Temos pena que não queiras receber mais as nossas novidades.',
        'Why are you unsubscribing?' => 'Porque queres cancelar?',
        'I no longer want to receive these emails' => 'Já não quero receber estes emails',
        'I never signed up for this email list' => 'Nunca me inscrevi nesta lista',
        'The emails are inappropriate' => 'Os emails não são apropriados',
        'The emails are spam' => 'Os emails são spam',
        'Other (please specify below)' => 'Outro motivo (escreve em baixo)',
        'Please specify' => 'Qual?',
        'You have been unsubscribed from our email list.' => 'A tua subscrição foi cancelada. Não te enviamos mais novidades.',
        'We could not find your subscription. Please use the unsubscribe link in your most recent email from us.' => 'Não encontrámos a tua subscrição. Usa o link para cancelar que está no último email que te enviámos.',
        'Update your preferences' => 'Gerir a tua subscrição',
        'First name' => 'Nome',
        'Last name' => 'Apelido',
        'Mailing List Groups' => 'Listas',
        'Update Profile' => 'Guardar',
        'or %1$sUnsubscribe%2$s' => 'ou %1$scancelar a subscrição%2$s',
        'Sorry, no contact was found' => 'Não encontrámos o teu contacto.',
        'This email address is already used by another account. Please use a different email address' => 'Este email já está a ser usado. Escreve outro, por favor.',
        'A confirmation email has been sent to %s. Please confirm your new email address to resubscribe' => 'Enviámos um email para %s. Carrega no botão desse email para confirmares o novo endereço.',
        'A confirmation email has been sent to %s. Please confirm your email address to resubscribe' => 'Enviámos um email para %s. Carrega no botão desse email para voltares a subscrever.',
        'Your information has been updated' => 'Os teus dados foram guardados.',
        'Confirm your unsubscribe request' => 'The Park VR Porto: confirma o cancelamento da subscrição',
        'Your email preferences URL' => 'The Park VR Porto: gerir a tua subscrição',
        'Hello %s,' => 'Olá!',
        'We received a request to unsubscribe from our emails, and we\'re sorry to see you go.' => 'Recebemos o teu pedido para deixares de receber os nossos emails.',
        'To ensure that we fulfill your request, we\'re sending this confirmation email with an unsubscribe link. Please click the link below to confirm your request and unsubscribe from our mailing list:' => 'Para confirmares, carrega neste link:',
        'If you did not make this request, it was probably submitted by someone else by mistake. You can ignore this email, and no changes will be made to your subscription preferences.' => 'Se não fizeste este pedido, ignora este email. Fica tudo como está.',
        'We received a request for your email subscription preferences.' => 'Recebemos o teu pedido para gerires a tua subscrição.',
        'To ensure that we fulfill your request, we\'re sending this confirmation email with an email management link. Please click the link below to manage your email subscription preferences:' => 'Carrega neste link para veres e mudares as tuas preferências:',
        'View Your Email Preferences' => 'Gerir a subscrição',
    ];
    return $pt[$texto] ?? $traducao;
}, 10, 2);

function thepark_crm_lista_cartoes($codigo)
{
    global $wpdb;
    $onde = $codigo === '' ? '' : $wpdb->prepare('WHERE number = %s', $codigo);
    // shortcut: só os 500 mais recentes; pôr páginas quando venderem mais do que isso
    $cartoes = $wpdb->get_results("SELECT pimwick_gift_card_id AS id, number, active, expiration_date FROM {$wpdb->pimwick_gift_card} $onde ORDER BY pimwick_gift_card_id DESC LIMIT 500");
    if ($codigo !== '' && !$cartoes) {
        return new WP_REST_Response(['error' => 'nao_encontrado'], 404);
    }
    $movimentos = [];
    $encomendas = [];
    if ($cartoes) {
        $ids = implode(',', array_map('intval', wp_list_pluck($cartoes, 'id')));
        foreach ($wpdb->get_results("SELECT pimwick_gift_card_id AS id, action, amount, note, UNIX_TIMESTAMP(activity_date) AS quando FROM {$wpdb->pimwick_gift_card_activity} WHERE pimwick_gift_card_id IN ($ids) ORDER BY pimwick_gift_card_activity_id") as $m) {
            $movimentos[$m->id][] = ['quando' => (int) $m->quando, 'acao' => $m->action, 'valor' => (float) $m->amount, 'nota' => (string) $m->note];
        }
        $sql = $wpdb->prepare("SELECT m.meta_value AS numero, i.order_id FROM {$wpdb->prefix}woocommerce_order_itemmeta m JOIN {$wpdb->prefix}woocommerce_order_items i ON i.order_item_id = m.order_item_id WHERE m.meta_key = %s", PWGC_GIFT_CARD_NUMBER_META_KEY);
        foreach ($wpdb->get_results($codigo === '' ? $sql : $sql . $wpdb->prepare(' AND m.meta_value = %s', $codigo)) as $c) {
            $order = wc_get_order($c->order_id);
            if ($order) {
                $encomendas[$c->numero] = ['id' => (int) $order->get_id(), 'numero' => (string) $order->get_order_number(), 'cliente' => trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()), 'email' => $order->get_billing_email()];
            }
        }
    }
    return new WP_REST_Response([
        'meses' => thepark_crm_cartao_meses(),
        'cartoes' => array_map(function ($c) use ($movimentos, $encomendas) {
            return ['codigo' => $c->number, 'ativo' => (bool) $c->active, 'validade' => (string) $c->expiration_date, 'encomenda' => $encomendas[$c->number] ?? null, 'movimentos' => $movimentos[$c->id] ?? []];
        }, $cartoes),
    ], 200, ['Cache-Control' => 'no-store']);
}

/** { acao: ver | criar | saldo | prazo | bloquear | desbloquear | meses, codigo, valor, validade, meses, nota } -> os cartões (ou só o desse código) */
function thepark_crm_cartoes($pedido)
{
    $falha = function ($erro, $estado) {
        return new WP_REST_Response(['error' => $erro], $estado);
    };
    if (!class_exists('PW_Gift_Card')) {
        return $falha('site', 503);
    }
    $acao = (string) $pedido['acao'];
    $codigo = (string) $pedido['codigo'];
    $valor = round((float) $pedido['valor'], 2);
    $validade = (string) $pedido['validade'];
    $nota = sanitize_text_field((string) $pedido['nota']);
    if ($validade !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $validade)) {
        return $falha('invalido', 400);
    }

    if ($acao === 'ver') {
        return thepark_crm_lista_cartoes($codigo);
    }
    if ($acao === 'meses') {
        update_option('thepark_crm_cartao_meses', max(0, min(120, (int) $pedido['meses'])), false);
        return thepark_crm_lista_cartoes('');
    }
    if ($acao === 'criar') {
        if ($valor <= 0 || $valor > 5000) {
            return $falha('invalido', 400);
        }
        $cartao = PW_Gift_Card::create_card($nota);
        if (!$cartao instanceof PW_Gift_Card) {
            return $falha('site', 500);
        }
        $cartao->credit($valor, $nota);
        thepark_crm_cartao_prazo($cartao->get_id(), $validade);
        return thepark_crm_lista_cartoes($cartao->get_number());
    }

    $cartao = new PW_Gift_Card($codigo);
    if (!$cartao->get_id()) {
        return $falha('nao_encontrado', 404);
    }
    if ($acao === 'saldo') {
        // O plugin desconta só o que houver e morre se o cartão estiver bloqueado: vê-se antes
        if ($valor == 0 || abs($valor) > 5000) {
            return $falha('invalido', 400);
        }
        if (!$cartao->get_active()) {
            return $falha('bloqueado', 409);
        }
        if ($valor < 0 && $cartao->has_expired()) {
            return $falha('acabou', 409);
        }
        if (round($cartao->get_balance() + $valor, 2) < 0) {
            return $falha('saldo', 409);
        }
        $cartao->adjust_balance($valor, $nota);
    } elseif ($acao === 'prazo') {
        thepark_crm_cartao_prazo($cartao->get_id(), $validade);
        PW_Gift_Card_Activity::record($cartao->get_id(), 'note', null, $nota . ': ' . ($validade ? 'válido até ' . date('d/m/Y', strtotime($validade)) : 'sem prazo'));
    } elseif ($acao === 'bloquear') {
        $cartao->deactivate($nota);
    } elseif ($acao === 'desbloquear') {
        $cartao->reactivate($nota);
    } else {
        return $falha('invalido', 400);
    }
    return thepark_crm_lista_cartoes($cartao->get_number());
}

add_action('rest_api_init', function () {
    register_rest_route('thepark/v1', '/cartoes', [
        'methods' => 'POST', // nunca fica em cache
        'permission_callback' => function ($pedido) {
            $config = thepark_crm_config();
            return $config && hash_equals($config[1], (string) $pedido->get_header('X-ThePark-Secret'));
        },
        'callback' => 'thepark_crm_cartoes',
    ]);
});

// ---------------------------------------------------------------------------
// Códigos de desconto do Office (Bookings > Códigos): valem no site como cupões, com as regras de lá
// (prazo, usos, dias e horas da visita, onde vale, categorias, desconto máximo). Cartões presente nunca têm desconto.
// Um cupão criado no WooCommerce com o mesmo nome ganha. O uso conta no Office quando a encomenda lá chega.
// ---------------------------------------------------------------------------

/** O código no Office para a visita que está no carrinho; null se não existir lá ou se o Office não responder. */
function thepark_crm_codigo($codigo)
{
    static $vistos = [];
    $codigo = strtoupper(trim((string) $codigo));
    if (!preg_match('/^[A-Z0-9_-]{3,30}$/', $codigo)) {
        return null;
    }
    if (array_key_exists($codigo, $vistos)) {
        return $vistos[$codigo];
    }
    $config = thepark_crm_config();
    if (!$config) {
        return null;
    }
    // A visita é a primeira reserva do carrinho (sem nenhuma, o Office usa o dia e a hora de agora)
    $data = '';
    $hora = '';
    if (function_exists('WC') && WC()->cart) {
        foreach (WC()->cart->get_cart() as $linha) {
            if (!empty($linha['tp_date']) && !empty($linha['tp_time']) && empty($linha['tp_parent_key'])) {
                $data = (string) $linha['tp_date'];
                $hora = (string) $linha['tp_time'];
                break;
            }
        }
    }
    // O carrinho recalcula muitas vezes: guarda-se 1 minuto
    $chave = 'thepark_codigo_' . md5($codigo . '|' . $data . '|' . $hora);
    $guardado = get_transient($chave);
    if (is_array($guardado)) {
        return $vistos[$codigo] = $guardado['c'];
    }
    $endereco = add_query_arg(['codigo' => $codigo, 'data' => $data, 'hora' => $hora], $config[0] . '/api/integracoes/wordpress/codigo');
    $resposta = wp_remote_get($endereco, ['timeout' => 5, 'headers' => ['X-ThePark-Secret' => $config[1]]]);
    $estado = is_wp_error($resposta) ? 0 : wp_remote_retrieve_response_code($resposta);
    $c = $estado === 200 ? json_decode(wp_remote_retrieve_body($resposta), true) : null;
    $c = is_array($c) ? $c : null;
    if ($estado === 200 || $estado === 404) {
        set_transient($chave, ['c' => $c], MINUTE_IN_SECONDS);
    }
    return $vistos[$codigo] = $c;
}

/** Os dados do Office se este cupão for um código do Office (os cupões do WooCommerce ficam como estão) */
function thepark_crm_codigo_do_cupao($cupao)
{
    return is_object($cupao) && $cupao->get_virtual() ? thepark_crm_codigo($cupao->get_code()) : null;
}

/** Há alguma linha no carrinho onde o código vale? */
function thepark_crm_codigo_tem_linhas($c)
{
    if (!function_exists('WC') || !WC()->cart) {
        return true;
    }
    foreach (WC()->cart->get_cart() as $linha) {
        if (thepark_crm_codigo_na_linha($c, $linha['data'] ?? null, $linha)) {
            return true;
        }
    }
    return false;
}

/** O código do Office aplica-se a esta linha do carrinho? */
function thepark_crm_codigo_na_linha($c, $produto, $linha)
{
    if (!is_object($produto) || $produto->get_type() === 'pw-gift-card') {
        return false;
    }
    // Os descontos não se acumulam: o Pack Família já é mais barato
    if (is_array($linha) && !empty($linha['tp_pack'])) {
        return false;
    }
    // Festas e team buildings a partir de 19 pessoas já têm 10% (e os menus vêm com a festa)
    if (is_array($linha) && in_array($linha['tp_offer'] ?? '', ['aniversarios', 'team-building-12-29'], true) && (int) ($linha['quantity'] ?? 0) >= 19) {
        return false;
    }
    if (!isset($c['ofertas']) || !is_array($c['ofertas'])) {
        return true; // sem categorias escolhidas: em tudo
    }
    $oferta = is_array($linha) && !empty($linha['tp_offer']) && empty($linha['tp_parent_key']) ? (string) $linha['tp_offer'] : '';
    return $oferta !== '' ? in_array($oferta, $c['ofertas'], true) : in_array((int) $produto->get_id(), (array) ($c['produtos'] ?? []), true);
}

add_filter('woocommerce_get_shop_coupon_data', function ($dados, $codigo) {
    if ($dados !== false || !is_string($codigo) || wc_get_coupon_id_by_code($codigo)) {
        return $dados;
    }
    $c = thepark_crm_codigo($codigo);
    if (!$c) {
        return $dados;
    }
    $percentagem = !empty($c['emPercentagem']);
    $valor = $percentagem ? (float) $c['valor'] : ((float) $c['valor']) / 100;
    // Desconto máximo: se a percentagem passar dele, fica esse valor fixo
    $maximo = ((float) ($c['maxDescontoCentimos'] ?? 0)) / 100;
    if ($percentagem && $maximo > 0 && function_exists('WC') && WC()->cart) {
        $base = 0; // preços com IVA, como no Office
        foreach (WC()->cart->get_cart() as $linha) {
            if (thepark_crm_codigo_na_linha($c, $linha['data'] ?? null, $linha)) {
                $base += (float) $linha['data']->get_price() * (int) $linha['quantity'];
            }
        }
        if ($base * $valor / 100 > $maximo) {
            $percentagem = false;
            $valor = $maximo;
        }
    }
    return ['discount_type' => $percentagem ? 'percent' : 'fixed_cart', 'amount' => $valor, 'individual_use' => true];
}, 10, 2);

// Porque é que o código não serve (ex. dia da semana): o WooCommerce mostra a mensagem ao cliente
// A Stripe não cobra menos de 0,50 € (regra dela, não dá para mudar). Abaixo disso, os métodos da Stripe (cartão, Apple Pay,
// Google Pay, MB WAY) saem do pagamento e fica o PayPal, que aceita valores pequenos. Com 0 € não se paga nada.
add_filter('woocommerce_available_payment_gateways', function ($metodos) {
    if (is_admin() || !function_exists('WC') || !WC()->cart) {
        return $metodos;
    }
    $total = (float) WC()->cart->get_total('edit');
    if ($total <= 0 || $total >= 0.5 || !isset($metodos['ppcp-gateway'])) {
        return $metodos;
    }
    return array_filter($metodos, function ($id) {
        return strpos($id, 'stripe_') !== 0;
    }, ARRAY_FILTER_USE_KEY);
});

// A caixa do cartão presente (carrinho e pagamento) também aceita códigos de desconto: quem escreve lá um código
// que não é cartão fica com o desconto, em vez de ler "Código do cartão não existe".
add_filter('rest_request_before_callbacks', function ($resposta, $handler, $pedido) {
    if (!($pedido instanceof WP_REST_Request) || !preg_match('#^/wc/store(/v1)?/cart/extensions$#', $pedido->get_route()) || $pedido->get_param('namespace') !== 'pw-gift-cards') {
        return $resposta;
    }
    $dados = (array) $pedido->get_param('data');
    $codigo = wc_clean(wp_unslash((string) ($dados['code'] ?? '')));
    if ($codigo === '' || !empty($dados['remove']) || !class_exists('PW_Gift_Card') || (new PW_Gift_Card($codigo))->get_id()) {
        return $resposta;
    }
    $pedido->set_param('namespace', 'thepark-desconto');
    return $resposta;
}, 10, 3);

add_action('woocommerce_blocks_loaded', function () {
    if (!function_exists('woocommerce_store_api_register_update_callback')) {
        return;
    }
    woocommerce_store_api_register_update_callback([
        'namespace' => 'thepark-desconto',
        'callback' => function ($dados) {
            $codigo = wc_format_coupon_code(wc_clean(wp_unslash((string) ($dados['code'] ?? ''))));
            $erro = function ($mensagem) {
                throw new Automattic\WooCommerce\StoreApi\Exceptions\RouteException('thepark_desconto', wp_strip_all_tags(html_entity_decode((string) $mensagem)), 400);
            };
            if (WC()->cart->has_discount($codigo)) {
                return;
            }
            $valido = (new WC_Discounts(WC()->cart))->is_coupon_valid(new WC_Coupon($codigo));
            if (is_wp_error($valido)) {
                $erro($valido->get_error_message());
            }
            wc_clear_notices();
            $aplicado = WC()->cart->apply_coupon($codigo);
            $avisos = wc_get_notices('error');
            wc_clear_notices();
            if (!$aplicado) {
                $erro($avisos ? ($avisos[0]['notice'] ?? '') : 'Não foi possível aplicar este código.');
            }
        },
    ]);
});

// Quando um código entra, aparece por baixo da caixa "Código X aceite: menos Y €" (a caixa sozinha só se limpava).
// Sai quando o código é tirado. Se o código foi posto no "Adicionar cupões", o próprio WooCommerce já avisa.
add_action('wp_footer', function () {
    if (!function_exists('is_checkout') || !(is_cart() || is_checkout()) || is_order_received_page()) {
        return;
    }
    echo "<script>(function(){if(!window.wp||!wp.data)return;var antes=null;"
        . "function caixa(){return document.querySelector('[id^=\"pwgc-redeem-gift-c\"]')}"
        . "function tirar(){var m=document.getElementById('tp-codigo-aceite');if(m)m.remove()}"
        . "wp.data.subscribe(function(){var s=wp.data.select('wc/store/cart');if(!s||!s.getCartData)return;var d=s.getCartData();if(!d||!d.coupons)return;"
        . "var cods=d.coupons.map(function(c){return c.code});if(antes===null){antes=cods;return}"
        . "var novo=cods.filter(function(c){return antes.indexOf(c)<0})[0];var saiu=antes.some(function(c){return cods.indexOf(c)<0});antes=cods;if(saiu)tirar();if(!novo)return;"
        . "var c=d.coupons.filter(function(x){return x.code===novo})[0],u=c.totals.currency_minor_unit||2;"
        . "var v=(parseInt(c.totals.total_discount||0,10)+parseInt(c.totals.total_discount_tax||0,10))/Math.pow(10,u);"
        . "var cx=caixa();if(!cx)return;tirar();var p=document.createElement('p');p.id='tp-codigo-aceite';p.setAttribute('role','status');"
        . "p.style.cssText='margin:10px 0 0;padding:10px 12px;border-radius:10px;background:#e8f6f6;color:#006e76;font-size:14px;font-weight:600';"
        . "p.textContent='Código '+novo.toUpperCase()+' aceite: menos '+v.toFixed(2).replace('.',',')+' €';cx.appendChild(p)})})()</script>";
}, 30);

// Os textos dessa caixa dizem que também serve para códigos de desconto
add_filter('load_script_translations', function ($json, $ficheiro, $handle, $dominio) {
    if ($dominio !== 'pw-woocommerce-gift-cards') {
        return $json;
    }
    $t = json_decode((string) $json, true) ?: ['locale_data' => ['messages' => ['' => ['domain' => 'messages']]]];
    $chave = array_key_first($t['locale_data'] ?? []) ?: 'messages';
    foreach ([
        'Have a gift card?' => 'Tem um cartão presente ou um código de desconto?',
        'Gift card number' => 'Código',
        'Apply Gift Card' => 'Aplicar',
        'Enter a gift card code.' => 'Escreva o código.',
    ] as $original => $texto) {
        $t['locale_data'][$chave][$original] = [$texto];
    }
    return wp_json_encode($t);
}, 10, 4);

add_filter('woocommerce_coupon_is_valid', function ($valido, $cupao) {
    $c = $valido ? thepark_crm_codigo_do_cupao($cupao) : null;
    if ($c && !empty($c['motivo'])) {
        throw new Exception(esc_html((string) $c['motivo']));
    }
    if ($c && !thepark_crm_codigo_tem_linhas($c)) {
        throw new Exception('Este código não vale para o que está no carrinho. Os descontos não são acumuláveis.');
    }
    return $valido;
}, 10, 2);

// O WooCommerce põe os descontos em valor em todas as linhas (cartões presente incluídos): assim só vão para as linhas certas
add_filter('woocommerce_coupon_is_valid_for_cart', function ($valido, $cupao) {
    return thepark_crm_codigo_do_cupao($cupao) ? false : $valido;
}, 10, 2);

add_filter('woocommerce_coupon_is_valid_for_product', function ($valido, $produto, $cupao, $linha) {
    $c = thepark_crm_codigo_do_cupao($cupao);
    return $c ? thepark_crm_codigo_na_linha($c, $produto, $linha) : $valido;
}, 10, 4);

// ---------------------------------------------------------------------------
// Ferramentas > The Park CRM: envia as encomendas que já existiam antes de instalar o plugin.
// A plataforma não duplica (reconhece a encomenda pelo número), por isso pode carregar-se mais que uma vez.
// ---------------------------------------------------------------------------

const THEPARK_CRM_DIAS_ATRAS = 90;

function thepark_crm_pagina()
{
    if (!current_user_can('manage_woocommerce')) {
        return;
    }
    echo '<div class="wrap"><h1>The Park CRM</h1>';

    // Guardar o endereço e a chave (a chave nunca volta a aparecer no ecrã)
    if (isset($_POST['thepark_crm_guardar']) && check_admin_referer('thepark_crm_guardar')) {
        update_option('thepark_crm_url', esc_url_raw(trim(wp_unslash($_POST['thepark_crm_url'] ?? ''))), false);
        $nova = trim(wp_unslash($_POST['thepark_crm_secret'] ?? ''));
        if ($nova !== '') {
            update_option('thepark_crm_secret', $nova, false);
        }
        echo '<div class="notice notice-success"><p>Guardado.</p></div>';
    }
    $temChave = defined('THEPARK_CRM_SECRET') || get_option('thepark_crm_secret', '') !== '';
    echo '<h2>Ligação à plataforma</h2><form method="post"><table class="form-table">';
    wp_nonce_field('thepark_crm_guardar');
    echo '<tr><th><label for="thepark_crm_url">Endereço da plataforma</label></th><td><input type="url" class="regular-text" id="thepark_crm_url" name="thepark_crm_url" placeholder="https://office.thepark.pt" value="' . esc_attr(get_option('thepark_crm_url', '')) . '"></td></tr>';
    echo '<tr><th><label for="thepark_crm_secret">Chave secreta</label></th><td><input type="password" class="regular-text" id="thepark_crm_secret" name="thepark_crm_secret" autocomplete="new-password" placeholder="' . ($temChave ? 'Já está guardada (escreva só para mudar)' : '') . '"><p class="description">A mesma que WORDPRESS_WEBHOOK_SECRET na plataforma.</p></td></tr>';
    echo '</table>';
    submit_button('Guardar', 'secondary', 'thepark_crm_guardar');
    echo '</form>';

    if (!thepark_crm_config()) {
        echo '<div class="notice notice-warning inline"><p>Preencha o endereço e a chave para as reservas e os formulários começarem a ir para a plataforma.</p></div></div>';
        return;
    }
    echo '<h2>Encomendas antigas</h2>';
    if (isset($_POST['thepark_crm_enviar_todas']) && check_admin_referer('thepark_crm_enviar_todas') && function_exists('wc_get_orders')) {
        $ids = wc_get_orders([
            'limit' => -1,
            'return' => 'ids',
            'status' => ['processing', 'completed', 'on-hold', 'cancelled', 'refunded'],
            'date_created' => '>' . (time() - THEPARK_CRM_DIAS_ATRAS * DAY_IN_SECONDS),
        ]);
        set_time_limit(0); // pode ser muitas encomendas (cada envio espera pela plataforma)
        foreach ($ids as $id) {
            thepark_crm_enviar_encomenda($id);
        }
        echo '<div class="notice notice-success"><p>' . count($ids) . ' encomendas enviadas para a plataforma.</p></div>';
    }
    echo '<p>As encomendas novas vão sozinhas. Este botão envia as dos últimos ' . THEPARK_CRM_DIAS_ATRAS . ' dias (as que já lá estão não se repetem).</p>';
    echo '<form method="post">';
    wp_nonce_field('thepark_crm_enviar_todas');
    submit_button('Enviar encomendas existentes', 'primary', 'thepark_crm_enviar_todas');
    echo '</form></div>';
}
add_action('admin_menu', function () {
    add_management_page('The Park CRM', 'The Park CRM', 'manage_woocommerce', 'thepark-crm', 'thepark_crm_pagina');
});
