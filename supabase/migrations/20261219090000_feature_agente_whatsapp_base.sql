-- Feature: 'agente_whatsapp_base' — Agente WhatsApp (atendimento via WhatsApp).
-- Registra a feature NO CATÁLOGO (system_features) para aparecer na aba Features
-- de /admin/versoes e servir de gate para o webhook e o toggle da tela
-- /admin/agente-whatsapp.
--
-- REGRA DE OURO (Tiago): a feature entra no CATÁLOGO apenas — NENHUM vínculo em
-- version_features é criado aqui; quem vincula feature → versão é o Tiago,
-- na tela /admin/versoes.
-- Migração idempotente e apenas aditiva (nenhum dado existente é alterado).
-- Convenção do projeto: backup interno antes de mudanças em produção
-- (nenhum dado é tocado aqui; policies existentes não são alteradas).

-- 1) Feature no catálogo (idempotente — não duplica se já existir)
INSERT INTO public.system_features (feature_key, name, description)
SELECT 'agente_whatsapp_base',
       'Agente WhatsApp',
       'Atendimento via WhatsApp com credenciais próprias do cliente (Meta Cloud API + IA)'
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_features WHERE feature_key = 'agente_whatsapp_base'
);
