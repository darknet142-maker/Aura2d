# DESIGN.md — Système de Design DROP Radiant Silk & Music Typography

## 1. Direction Artistique
> **Direction artistique « Radiant Electric Violet Silk & Vivid Jewel Pop »** : Une interface musicale éclatante, joyeuse, spontanée et immédiatement lisible inspirée directement de la maquette de référence DROP. Elle marie une toile ambiante soyeuse violet électrique & lavande nacrée (`#681BFF` / `#8B3DFF` / `#EAE2FF` / `#FFFFFF`), des consoles blanches givrées (`rgba(255, 255, 255, 0.92)` avec `backdrop-filter: blur(22px)`), des accents **Violet Électrique (`#681BFF`)**, **Ambre Solaire (`#FFC15E` / `#FFE6A8`)**, **Émeraude Tropicale (`#10B981`)**, **Bleu Royal (`#1466FF`)**, **Cyan Océan (`#0099CC`)** et **Magenta Baie (`#EC186B`)**, et une typographie géométrique musicale (`DM Sans`).

## 2. Typographie Musicale Unifiée (`DM Sans`)
- **Police unique globale** : **`DM Sans`** (`ital,opsz,wght@0,9..40,400..900`) — néo-grotesque géométrique à taille optique variable très proche de **Spotify Mix / Circular**, **Deezer Sans** et **Tidal**, avec prise en charge complète des diacritiques français.
- **Hiérarchie Typographique par Couleur (Contraste WCAG 2.2 AA/AAA)** :
  - **Titres principaux (`h1`, `h2`, titres de morceaux, titres de sections)** : `#120A2E` (Encre Prune Profonde — contraste **18.2:1** sur blanc, tracking `-0.025em`)
  - **Sous-titres (`h3`, `h4`, noms d'artistes, intertitres)** : `#4C22B8` (Violet Royal Soutenu — contraste **8.4:1** sur blanc)
  - **Paragraphes & corps de texte (`p`, descriptions, paroles)** : `#3A3556` (Ardoise Violette — contraste **10.6:1** sur blanc)
  - **Métadonnées, horodatages, @pseudos, compteurs** : `#6B6589` (Lavande-Ardoise — contraste **5.2:1** WCAG AA)
  - **Labels de section / badges actifs** : `#681BFF` (Violet Électrique) ou `#5510E0` (Hover)

## 3. Palette Officielle & Cartes Joyaux
- **Surfaces Lumineuses** :
  - Toile ambiante : Soie violet électrique & lavande lumineuse (`#F4F0FF` + vagues `#8B3DFF` / `#681BFF`)
  - Consoles & cartes principales (Surface 1) : `#FFFFFF` / `rgba(255, 255, 255, 0.92)` givré
  - Puits secondaires, champs, filtres, pills lavande (Surface 2) : `#F2EEFF` / `#F1ECFF`
  - États survolés (Surface 3) : `#EAE2FF`
  - Bordures fines : `#E6DFFF` (subtle) / `#CFC4F5` (strong)
- **Accents Éclatants** :
  - Primaire & CTA (`--color-brand-500`) : `#681BFF` → `#8B3DFF` · Hover `#5510E0` · Pill douce `#F1ECFF`
  - Ambre Solaire (`Drop Quotidien`, Couronne, `CUE DROP`, `30s`) : `#FFE6A8` → `#FFC15E` · Texte `#5C2D00` / `#8A3B00`
  - Rose Corail (`Likes`, `React.` point focal, alertes) : `#FF2D6B` · Hover `#E0185A`
  - Cartes Joyaux `Catégories & Métiers` :
    1. Artistes & Talents — **Or Ambré** (`#F59E0B` → `#B45309`)
    2. Beatmakers — **Émeraude Tropicale** (`#10B981` → `#047857`)
    3. Paroliers — **Bleu Royal Électrique** (`#2563EB` → `#1E3A8A`)
    4. Ingés du Son — **Cyan Océan** (`#06B6D4` → `#0E7490`)
    5. Labels — **Magenta Baie** (`#EC186B` → `#9D174D`)

## 4. Mode Clair & Mode Sombre (`data-theme="light" | "dark"`)
- Piloté par `useThemeStore` (`localStorage: drop_theme_mode_v1`) avec script pré-montage sans flash dans `index.html` et bascule instantanée accessible partout (Central, Lecteur, Options, Admin, Drop Business).
- **Mode Clair** : Soie lavande nacrée (`#F4F0FF`), surfaces `#FFFFFF` / `#F2EEFF`, titres `#120A2E`, sous-titres `#4C22B8`.
- **Mode Sombre** : Soie velours violet profond (`#0C071E`), surfaces `#171033` / `#22184B`, titres `#F8F6FF`, sous-titres `#CDBBFF`, bordures `#35276D` — contraste WCAG 2.2 AA/AAA préservé partout.

## 5. Logo Officiel & Scènes Média Sombres
- Le logo officiel DROP (`/drop-logo.webp` / `/drop-logo.png`) est rendu en **encre sombre `#120A2E`** sur les surfaces claires en Mode Clair, et conservé en **blanc pur** en Mode Sombre ainsi que sur toutes les cartes sombres marquées `data-dark-surface="true"`.
