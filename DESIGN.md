# DESIGN.md — Système de Design DROP × Truth Social Editorial

## 1. Direction Artistique
> **Direction artistique « Truth Social Luminous Indigo & Crisp White »** : Une interface lumineuse, vivante, contrastée et immédiatement lisible qui bannit toute atmosphère morose ou sombre. Elle associe un fond porcelaine-indigo clair (`#F4F5FA`), des cartes blanc pur (`#FFFFFF`) nettes, l'accent principal **Truth Primary Indigo (`#5448EE`)**, les accents énergiques **Truth Coral (`#FF4775`)**, **Truth Blue (`#35CCF0`)** et **Truth Green (`#2FEECC` / `#0D9488`)**, et une hiérarchie typographique rigoureuse qui distingue immédiatement titres, sous-titres, paragraphes, labels et métadonnées.

## 2. Palette Officielle & Contraste WCAG 2.2 AA
- **Surfaces Lumineuses** :
  - Fond racine (Canvas) : `#F4F5FA` (Porcelaine Indigo clair)
  - Cartes, posts, modales, barre latérale (Surface 1) : `#FFFFFF` (Truth White)
  - Puits secondaires, champs, filtres (Surface 2) : `#EEF0F8` (Brume Indigo douce)
  - États survolés / puces actives douces (Surface 3) : `#E4E7F4`
  - Bordures fines : `#E2E5F1` (subtle) / `#CBD0E4` (strong)
- **Accents Officiels Truth Social** :
  - Primaire & CTA (`--color-brand-500`) : `#5448EE` (Truth Primary) · Hover `#4336DF` · Fond doux `#EEECFD`
  - Coral / Likes / Live / Alerte (`--color-coral-500`) : `#FF4775` (Truth Coral) · Hover `#E0285A` · Fond doux `#FFF0F4`
  - Bleu / Vérification / Info (`--color-truth-blue`) : `#35CCF0` (Truth Blue) · Texte accessible `#0284C7`
  - Vert / En ligne / Succès / ECG (`--color-truth-green`) : `#2FEECC` (Truth Green) · Texte accessible `#0D9488`
  - Or VIP / Jetons (`--color-gold-500`) : `#D97706` / `#F59E0B` · Fond doux `#FEF6E4`
- **Hiérarchie Typographique par Couleur (Plus Jakarta Sans unique)** :
  - **Titres principaux (`h1`, `h2`)** : `#08051B` (Truth Black — contraste **19.1:1** sur blanc)
  - **Sous-titres (`h3`, `h4`, noms d'artistes, intertitres)** : `#2E2A68` (Indigo Royal profond — contraste **11.5:1** sur blanc)
  - **Paragraphes & corps de texte (`p`, descriptions, paroles)** : `#3F445C` (Ardoise éditoriale — contraste **9.1:1** sur blanc)
  - **Métadonnées, horodatages, @pseudos, compteurs** : `#5E6582` (Indigo-Gris maîtrisé — contraste **5.4:1** WCAG AA)
  - **Labels de section / badges actifs** : `#5448EE` (Truth Primary) ou `#4D5470` (neutre)

## 3. Logo Officiel & Scènes Média Sombres
- Le logo officiel DROP (`/drop-logo.webp` / `/drop-logo.png`) est rendu en **Truth Black `#08051B`** sur toutes les surfaces claires, et conservé en blanc pur sur les scènes photographiques/vidéo sombres marquées `data-dark-surface="true"`.
