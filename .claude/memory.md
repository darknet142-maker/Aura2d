# Mémoire Architecturale Durable — DROP (`Aura2d`)

## Décisions Structurantes Actives
1. **Stack** : React 19 + TypeScript 5.8 strict + Vite 8 + Tailwind CSS v4 (`@theme` dans `src/index.css`, police `DM Sans`, thème `data-theme="light" | "dark"`) + Express Serverless (`api/index.ts`, `server/`) + Supabase PostgreSQL/Auth/Realtime/Storage.
2. **Modèle Économique & Comptabilité Séparée** :
   - Jetons promotionnels financés par les labels/partenaires != Points de fidélité `Drop Rewards` != Abonnements payés directement != Royalties artistes (les écoutes sponsorisées ne génèrent pas artificiellement de redevances musicales).
   - Mutations financières protégées par RPC SQL atomiques (`public.drop_atomic_token_mutate` avec `FOR UPDATE` + table `token_atomic_idempotency`).
3. **Traçabilité Permanente 24/7** :
   - Les tables `public.user_session_logs` et `public.user_activity_events` ne sont jamais purgées (`drop_purge_expired_telemetry` ne nettoie que les bans IP expirés et clés techniques d'idempotence).
4. **Harnais ECC (`ecc-universal` v2.2.3)** :
   - Installé dans `.agents/` ; seules les règles `common-*`, `typescript-*`, `react-*`, `web-*` et `taste-*` sont actives (les 92 règles d'autres langages ont été archivées via `config-gc`).
