## Résumé des modifications
- **Domaine concerné** : `Listener` / `React.` / `Drop Business` / `BUGADA` / `Admin` / `Server & Supabase`
- **Objectif** :

## Vérifications obligatoires (`verification-loop` ECC)
- [ ] `npm run typecheck` (`0` erreur TypeScript, zéro `any`)
- [ ] `npx eslint src server api server.ts` (`0` erreur ESLint & `jsx-a11y`)
- [ ] `npm test` (toutes les suites Vitest & Red-Team passent)
- [ ] `npm run build` (build Vite propre, chunks maîtrisés)
- [ ] Vérification visuelle Mode Clair & Mode Sombre (`WCAG 2.2 AA`)
- [ ] Migrations SQL Supabase idempotentes et politiques RLS vérifiées
