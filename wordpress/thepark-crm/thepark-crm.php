<?php
/**
 * Plugin Name: The Park CRM
 * Description: Envia os formulários do Fluent Forms (pedidos de orçamento e contactos) para o CRM da plataforma The Park.
 * Version: 1.0.0
 * Author: The Park VR Porto
 *
 * Configuração (no wp-config.php, NUNCA no código):
 *   define('THEPARK_CRM_URL', 'https://endereco-da-plataforma');
 *   define('THEPARK_CRM_SECRET', 'a mesma chave que WORDPRESS_WEBHOOK_SECRET na plataforma');
 */

if (!defined('ABSPATH')) {
    exit;
}

// Formulários que vão para o CRM: 3 = Contactos do website, 4 = Empresas, eventos e escolas
const THEPARK_CRM_FORMULARIOS = [3, 4];

function thepark_crm_enviar($entryId, $formData, $form)
{
    if (!defined('THEPARK_CRM_URL') || !defined('THEPARK_CRM_SECRET')) {
        return;
    }
    $formId = is_object($form) ? (int) $form->id : (int) $form;
    if (!in_array($formId, THEPARK_CRM_FORMULARIOS, true)) {
        return;
    }

    // Tira os campos técnicos do Fluent Forms (tokens, nonce, referer)
    $campos = [];
    foreach ((array) $formData as $chave => $valor) {
        if (strpos((string) $chave, '_') === 0 || strpos((string) $chave, 'item_') === 0) {
            continue;
        }
        $campos[$chave] = $valor;
    }

    $resposta = wp_remote_post(rtrim(THEPARK_CRM_URL, '/') . '/api/integracoes/wordpress/formulario', [
        'timeout' => 8,
        'headers' => [
            'Content-Type' => 'application/json',
            'X-ThePark-Secret' => THEPARK_CRM_SECRET,
        ],
        'body' => wp_json_encode([
            'form_id' => $formId,
            'entry_id' => (int) $entryId,
            'campos' => $campos,
        ]),
    ]);

    // O pedido do cliente fica sempre guardado no Fluent Forms; aqui só registamos se o envio falhou
    if (is_wp_error($resposta)) {
        error_log('[The Park CRM] Falha ao enviar formulário ' . $formId . ': ' . $resposta->get_error_message());
    } elseif (wp_remote_retrieve_response_code($resposta) >= 300) {
        error_log('[The Park CRM] O CRM respondeu ' . wp_remote_retrieve_response_code($resposta) . ' ao formulário ' . $formId);
    }
}

// Nome novo e nome antigo do mesmo evento (depende da versão do Fluent Forms)
add_action('fluentform/submission_inserted', 'thepark_crm_enviar', 10, 3);
add_action('fluentform_submission_inserted', 'thepark_crm_enviar', 10, 3);
