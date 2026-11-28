// Ładowanie danych do algorytmu po stronie serwera (service_role).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  isGender,
  learnPreferences,
  toVector,
  trainingProfileById,
  type Gender,
  type LearningSignal,
  type MatchPerson,
  type PreferenceModel,
} from '../matching/index.ts';

export interface PoolEntry {
  person: MatchPerson;
  model: PreferenceModel;
}

interface PoolRow {
  id: string;
  status: MatchPerson['status'];
  created_at: string;
  gender: string;
  seeking: string[];
  age: number;
  min_age: number;
  max_age: number;
  answers: number[];
  tags: string[];
  target: number[];
  weights: number[];
  liked_tags: string[];
  confidence: number;
  samples: number;
}

export async function loadPool(admin: SupabaseClient): Promise<PoolEntry[]> {
  const { data, error } = await admin.rpc('matching_pool');
  if (error) throw error;
  return (data as PoolRow[])
    .filter((r) => isGender(r.gender))
    .map((r) => ({
      person: {
        id: r.id,
        status: r.status,
        gender: r.gender as Gender,
        seeking: r.seeking.filter(isGender),
        age: r.age,
        createdAt: r.created_at,
        minAge: r.min_age,
        maxAge: r.max_age,
        answers: r.answers,
        tags: r.tags,
      },
      model: { target: r.target, weights: r.weights, likedTags: r.liked_tags, confidence: r.confidence, samples: r.samples },
    }));
}

export async function loadExcluded(admin: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await admin.rpc('excluded_ids', { p_user: userId });
  if (error) throw error;
  return new Set((data as string[]) ?? []);
}

/** Model preferencji z treningu (fikcyjne profile) + decyzji w Odkrywaj/Oczekujące (prawdziwe osoby). */
export async function recomputeModel(admin: SupabaseClient, userId: string): Promise<PreferenceModel | null> {
  const { data: quiz } = await admin.from('quiz_responses').select('answers').eq('user_id', userId).maybeSingle();
  if (!quiz) return null;
  const self = toVector(quiz.answers);

  const signals: LearningSignal[] = [];
  const { data: swipes } = await admin.from('training_swipes').select('profile_id, liked').eq('user_id', userId);
  for (const s of swipes ?? []) {
    const p = trainingProfileById(s.profile_id);
    if (p) signals.push({ vector: toVector(p.answers), tags: p.tags, liked: s.liked });
  }

  const { data: decisions } = await admin.from('decisions').select('target_id, decision').eq('actor_id', userId);
  const targetIds = (decisions ?? []).map((d: { target_id: string }) => d.target_id);
  if (targetIds.length > 0) {
    const { data: answers } = await admin.from('quiz_responses').select('user_id, answers, tags').in('user_id', targetIds);
    const byId = new Map((answers ?? []).map((a: { user_id: string; answers: number[]; tags: string[] }) => [a.user_id, a]));
    for (const d of decisions ?? []) {
      const a = byId.get(d.target_id);
      if (a) signals.push({ vector: toVector(a.answers), tags: a.tags, liked: d.decision === 'approve' });
    }
  }

  const model = learnPreferences(self, signals);
  const { error } = await admin.from('preference_models').upsert({
    user_id: userId,
    target: model.target,
    weights: model.weights,
    liked_tags: model.likedTags,
    confidence: model.confidence,
    samples: model.samples,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return model;
}
