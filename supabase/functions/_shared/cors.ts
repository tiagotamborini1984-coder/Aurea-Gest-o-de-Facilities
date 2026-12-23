export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  // PATCH incluído: o toggle do Agente WhatsApp (/admin/agente-whatsapp) usa
  // supabase.functions.invoke('wa-admin', { method: 'PATCH' }), e sem PATCH na
  // lista o preflight OPTIONS falha → FunctionsFetchError no navegador.
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  // x-wa-app-id/x-wa-app-secret: headers one-shot das funções temporárias de
  // troca de token (wa-convert-run / wa-tmp-token-report) — nunca em query string.
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type, x-wa-app-id, x-wa-app-secret',
}
