-- Agente WhatsApp: adiciona 'groq' como provedor de IA aceito em
-- client_whatsapp_config.ai_provider (Groq é API-compatível com OpenAI).
-- Migração aditiva: drop do CHECK antigo + create do novo; as configs existentes
-- têm ai_provider NULL (o CHECK aceita NULL), logo nenhum dado é alterado.
ALTER TABLE public.client_whatsapp_config
  DROP CONSTRAINT IF EXISTS client_whatsapp_config_ai_provider_check;

ALTER TABLE public.client_whatsapp_config
  ADD CONSTRAINT client_whatsapp_config_ai_provider_check
  CHECK (ai_provider IN ('openai', 'gemini', 'groq') OR ai_provider IS NULL);
