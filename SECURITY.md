# Politique de Sécurité — DROP (Mmedia Universe)

## Architecture Zero-Trust
- **Authentification & Session Unique** : Connexion Google OAuth via Supabase Auth, vérification JWT côté serveur, transfert de session entre appareils soumis à validation expresse de l'appareil actif (jamais d'éjection silencieuse ni de déconnexion sur perte temporaire de réseau).
- **Secrets & Chiffrement** :
  - Aucun secret serveur (`SUPABASE_SERVICE_ROLE_KEY`, `HMAC_PLAYBACK_SECRET`, `PAYMENT_WEBHOOK_SECRET`) n'est exposé au bundle client (`VITE_*`).
  - Mots de passe des portails `Drop Business` et coffres hachés via `scrypt` et comparés en temps constant (`crypto.timingSafeEqual`).
  - Signatures HMAC-SHA256 avec fenêtre anti-replay de `300 s` sur les webhooks de paiement et jetons de session d'écoute (`Proof of Listen`).
- **Protection Contenu & Fichiers** :
  - Censure et chiffrement automatiques des liens externes et scripts injectés dans les commentaires, publications `React.` et messages, avec signalement automatique à la modération Admin.
  - Scanner rigoureux des contrats PDF `Drop Business` rejetant tout script embarqué (`/JS`, `/JavaScript`, `/OpenAction`, `/Launch`) avec suspension graduée en cas de récidive.
  - Coffre audio hors-ligne chiffré (`DRP2`) lié à l'abonnement actif.
- **Base de Données & RLS** : Row Level Security activée sur 100 % des tables `public.*` ; anonymisation stricte des flux transmis au portail `BUGADA`.

## Signalement d'une Vulnérabilité
Pour signaler de manière responsable une faille de sécurité sur **Drop**, contactez directement l'équipe sécurité **Mmedia Universe** via le canal officiel WhatsApp Support (`+24174747013`) en précisant `[SECURITY]` en objet, sans divulgation publique préalable.
