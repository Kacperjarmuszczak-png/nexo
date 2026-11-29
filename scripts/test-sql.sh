#!/usr/bin/env bash
# Sprawdza migracje + seed + scenariusz na lokalnym Postgresie (bez Dockera/Supabase CLI).
# Użycie: PGUSER=postgres ./scripts/test-sql.sh   (wymaga psql i uprawnień do createdb)
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${NEXO_TEST_DB:-nexo_sql_test}
dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
cat supabase/tests/supabase_stub.sql \
    supabase/migrations/20270101000001_schema.sql \
    supabase/migrations/20270101000002_functions.sql \
    supabase/migrations/20270101000003_rls.sql \
    supabase/migrations/20270101000005_city_and_type.sql \
    supabase/migrations/20270101000006_live_suggestions.sql \
    supabase/migrations/20270101000007_practice_profiles.sql \
    supabase/migrations/20270101000008_age_18_35.sql \
    supabase/migrations/20270101000009_no_training.sql \
    supabase/migrations/20270101000010_feedback_testers.sql \
    supabase/seed.sql | psql -q -v ON_ERROR_STOP=1 -d "$DB" >/dev/null 2>&1
OUT=$(psql -q -v ON_ERROR_STOP=1 -d "$DB" < supabase/tests/scenario.sql 2>&1) || { echo "$OUT"; echo "❌ scenariusz SQL nie przeszedł"; exit 1; }
echo "$OUT" | grep -c "OK " | xargs -I{} echo "✅ scenariusz SQL: {} sprawdzeń błędów OK, wszystkie kroki przeszły"
dropdb "$DB"
