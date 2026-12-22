# AGENTS.md — DROP (`Aura2d`) Project Instructions & ECC Harness Guide

## 1. Identité Produit & Règles Métier Immuables
- **Nom officiel de l'application** : **Drop** (jamais d'ajout `(+241)` dans les titres, textes ou en-têtes).
- **Entité mère & Signature officielle** : **DROP, une entité de Mmedia Universe** (fondée et dirigée par **Ghislain DIYOMBI MEA**, co-fondateur et PDG de Mmedia Universe), développée à **Épamboa** (province de la Ngounié, département de l'Ogoulou / zone de Mimongo, Gabon).
- **Support client** : exclusivement via WhatsApp (`+24174747013`), aucune adresse e-mail publique de support, toutes les pages légales restent consultables en interne dans l'application.
- **Écosystème & Nomenclature** :
  - Streaming 100 % audio multi-débits au choix de l'utilisateur (`FLAC Lossless`, `OPUS 192 kbps`, `OPUS 128 kbps`, `OPUS 64 kbps`) avec séparation stricte entre qualité de streaming et qualité de téléchargement hors-ligne chiffré (`DRP2`). Zéro module `OVIO`.
  - Réseau social musical intégré : **`React.`** (toujours avec le point final `.`), format vidéo carré strict `1:1` (`1080×1080`), mixage voix/musique broadcast (`Radio`, `Doux`, `Fort`, `Manuel`), séries multi-épisodes et réponses vidéo communautaires dans le lecteur collaboratif unifié.
  - Écosystème professionnel B2B : **`Drop Business`** (`/studio/:slug` — artistes, labels multi-artistes, réalisateurs, beatmakers, ingénieurs du son, studios, Match Pro, négociation rapide, scanner PDF anti-scripts, dossiers d'audit horodatés).
  - Portail institutionnel : **`BUGADA`** (`/bugada` — données de diffusion 100 % anonymisées, zéro exposition des comptes/noms d'auditeurs).
  - Backoffice : **`Admin`** (`/admin` — pastilles de modération temps réel, suppression d'utilisateur réservée au Super-Admin, historique permanent 24/7 des sessions et activités sans perte).
- **Direction Artistique & Design System** :
  - Police unique sur toute la plateforme : **`DM Sans`**.
  - Logo officiel réutilisé tel quel (`/drop-logo.webp` / `/drop-logo.png`), jamais redessiné.
  - Thème Clair / Sombre (`html[data-theme="light" | "dark"]`) avec palette Violet Électrique Radieux (`#681BFF`) et contrastes conformes **WCAG 2.2 AA** (`>= 4.5:1`). Zéro effet de lueur IA superflu (`drop-shadow` néon interdit).

## 2. Standards Techniques & Qualité (Zéro Compromis)
- **TypeScript strict** : zéro `any`, zéro `@ts-ignore`, zéro `eslint-disable`, modélisation par unions discriminées.
- **Zéro Placeholder** : aucun bouton muet, aucun `TODO` livré, aucun `.catch(() => {})` avalant silencieusement une erreur métier.
- **Serverless Vercel & Supabase ACID** : aucune mutation financière ou sécurité critique en `void` fire-and-forget ; toute opération sur jetons, abonnements, vouchers ou révocations passe par RPC PostgreSQL atomique (`FOR UPDATE` + clé d'idempotence) ou Upstash Redis REST.
- **Accessibilité WCAG 2.2 AA** : éléments natifs `<button>` / `<a href>` (jamais `<div onClick>`), cibles tactiles `>= 44×44 px`, focus-trap et fermeture `Escape` sur toutes les modales, respect de `prefers-reduced-motion`.

## 3. Boucle de Vérification ECC Obligatoire (`verification-loop`)
Avant toute livraison ou commit :
```bash
npm run typecheck
npx eslint src server api server.ts
npm test
npm run build
```
