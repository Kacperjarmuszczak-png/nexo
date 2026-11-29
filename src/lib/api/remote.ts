import * as ImageManipulator from 'expo-image-manipulator';
import { LEGAL_VERSION } from '../config';
import { seedFromString, type ConversationRules, type Gender } from '../matching';
import { supabase } from '../supabase';
import { toNexoError } from './errors';
import type { Card, Consent, FeedbackItem, Me, Message, ModerationItem, NexoApi, Spark, TesterSignup } from './types';

const hueOf = (id: string) => seedFromString(id) % 360;

async function call<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw toNexoError(error);
  return data;
}

async function invoke<T>(fn: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) throw toNexoError(error);
  return data as T;
}

async function signedUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from('photos').createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw toNexoError(new Error('NEXO_AUTH_REQUIRED'));
  return data.user.id;
}

interface SuggestionRow {
  candidate_id: string;
  score: number;
  breakdown: Card['breakdown'];
  shared_tags: string[];
}

async function cardsFor(rows: SuggestionRow[]): Promise<Card[]> {
  if (rows.length === 0) return [];
  const profiles = await call(
    supabase.from('profile_cards').select('id, display_name, age, bio, photo_path, city').in('id', rows.map((r) => r.candidate_id)),
  );
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const cards: Card[] = [];
  for (const r of rows) {
    const p = byId.get(r.candidate_id);
    if (!p) continue;
    cards.push({
      id: p.id,
      name: p.display_name ?? '—',
      age: p.age,
      bio: p.bio,
      city: p.city ?? null,
      photoUrl: await signedUrl(p.photo_path),
      hue: hueOf(p.id),
      score: r.score,
      breakdown: r.breakdown,
      sharedTags: r.shared_tags,
    });
  }
  return cards;
}

export const remoteApi: NexoApi = {
  demo: false,

  async sendCode(email) {
    await call(supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
  },
  async verifyCode(email, code) {
    await call(supabase.auth.verifyOtp({ email, token: code, type: 'email' }));
  },
  async signOut() {
    await supabase.auth.signOut();
  },
  async hasSession() {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  },
  onAuthChange(cb) {
    const { data } = supabase.auth.onAuthStateChange(() => cb());
    return () => data.subscription.unsubscribe();
  },

  async getMe() {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const p = await call(supabase.rpc('get_my_profile'));
    if (!p) return null;
    const me: Me = {
      id: p.id,
      email: auth.user.email,
      displayName: p.display_name,
      bio: p.bio,
      city: p.city ?? null,
      photoUrl: await signedUrl(p.photo_path),
      status: p.status,
      onboardingStep: p.onboarding_step,
      birthdate: p.birthdate,
      minAge: p.min_age ?? 18,
      maxAge: Math.min(p.max_age ?? 35, 35),
      gender: p.gender ?? null,
      seeking: (p.seeking ?? []) as Gender[],
      answers: p.answers,
      tags: p.tags ?? [],
      target: p.target ?? null,
      likedTags: p.liked_tags ?? [],
      confidence: p.confidence ?? 0,
      samples: p.samples ?? 0,
      trainingCount: Number(p.training_count ?? 0),
    };
    return me;
  },

  async submitAgeAndConsents({ birthdate, specialCategory, ageDeclaration }) {
    await call(
      supabase.rpc('submit_age_and_consents', {
        p_birthdate: birthdate,
        p_terms_version: LEGAL_VERSION,
        p_privacy_version: LEGAL_VERSION,
        p_special_category: specialCategory,
        p_age_declaration: ageDeclaration,
      }),
    );
  },

  async saveProfile(input) {
    const id = await uid();
    if (input.photoUri) {
      // Ponowne kodowanie do JPEG usuwa metadane EXIF (m.in. lokalizację GPS).
      const img = await ImageManipulator.manipulateAsync(input.photoUri, [{ resize: { width: 1080 } }], {
        compress: 0.8,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      const blob = await (await fetch(img.uri)).arrayBuffer();
      const path = `${id}/avatar.jpg`;
      await call(supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: true }));
      await call(supabase.from('profiles').update({ photo_path: path }).eq('id', id));
    }
    await call(
      supabase.rpc('save_profile', {
        p_display_name: input.displayName,
        p_bio: input.bio,
        p_gender: input.gender,
        p_seeking: input.seeking,
        p_min_age: input.minAge,
        p_max_age: input.maxAge,
        p_city: input.city,
      }),
    );
  },

  async saveQuiz(answers, tags) {
    await call(supabase.rpc('save_quiz', { p_answers: answers, p_tags: tags }));
  },
  async markHowItWorksSeen() {
    await call(supabase.rpc('mark_how_it_works_seen'));
  },
  async saveTraining(swipes) {
    const id = await uid();
    await call(supabase.from('training_swipes').upsert(swipes.map((s) => ({ user_id: id, profile_id: s.profileId, liked: s.liked }))));
    return invoke<{ confidence: number }>('learn');
  },
  async getTrainedIds() {
    const id = await uid();
    const rows = await call(supabase.from('training_swipes').select('profile_id').eq('user_id', id));
    return (rows ?? []).map((r) => r.profile_id as string);
  },
  async completeOnboarding() {
    await call(supabase.rpc('complete_onboarding'));
  },
  async updateAgeRange(minAge, maxAge) {
    const id = await uid();
    await call(supabase.from('profile_private').update({ min_age: minAge, max_age: maxAge }).eq('user_id', id));
  },

  async getDiscover() {
    await invoke('discover');
    const id = await uid();
    const rows = await call(
      supabase.from('suggestions').select('candidate_id, score, breakdown, shared_tags').eq('user_id', id).eq('kind', 'discover').eq('status', 'pending').order('score', { ascending: false }),
    );
    return cardsFor(rows ?? []);
  },
  async getPending() {
    // Szukamy od razu (oprócz wyszukiwania w tle co 5 minut).
    await invoke('suggestions').catch(() => undefined);
    const id = await uid();
    const rows = await call(
      supabase.from('suggestions').select('candidate_id, score, breakdown, shared_tags').eq('user_id', id).eq('kind', 'daily').eq('status', 'pending').order('score', { ascending: false }),
    );
    return cardsFor(rows ?? []);
  },
  async getCard(userId) {
    const id = await uid();
    const rows = await call(supabase.from('suggestions').select('candidate_id, score, breakdown, shared_tags').eq('user_id', id).eq('candidate_id', userId));
    return (await cardsFor(rows ?? []))[0] ?? null;
  },
  async decide(userId, decision) {
    const matchId = await call(supabase.rpc('record_decision', { p_target: userId, p_decision: decision }));
    if (matchId) await invoke('notify', { matchId }).catch(() => undefined);
    // Decyzje też uczą algorytm.
    invoke('learn').catch(() => undefined);
    return { matchId: (matchId as string | null) ?? null };
  },

  async listSparks() {
    const rows = (await call(supabase.rpc('get_sparks'))) as {
      match_id: string; other_id: string; other_name: string | null; other_photo_path: string | null; status: Spark['status'];
      my_rules_set: boolean; rules: ConversationRules | null; score: number | null; found_request_by: string | null;
    }[];
    return Promise.all(
      rows.map(async (r) => ({
        matchId: r.match_id,
        otherId: r.other_id,
        name: r.other_name ?? '—',
        photoUrl: await signedUrl(r.other_photo_path),
        hue: hueOf(r.other_id),
        status: r.status,
        myRulesSet: r.my_rules_set,
        rules: r.rules,
        score: r.score,
        foundRequestBy: r.found_request_by,
      })),
    );
  },
  async setRules(matchId, rules) {
    return call(supabase.rpc('set_match_rules', { p_match: matchId, p_tempo: rules.tempo, p_photos: rules.photos, p_video: rules.video }));
  },
  async listMessages(matchId) {
    const rows = await call(supabase.from('messages').select('id, match_id, sender_id, body, created_at').eq('match_id', matchId).order('created_at'));
    return (rows ?? []).map((r) => ({ id: String(r.id), matchId: r.match_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at }));
  },
  async sendMessage(matchId, body) {
    const id = await uid();
    await call(supabase.from('messages').insert({ match_id: matchId, sender_id: id, body }));
  },
  subscribeMessages(matchId, cb) {
    const channel = supabase
      .channel(`messages:${matchId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${matchId}` }, (payload) => {
        const r = payload.new as { id: number; match_id: string; sender_id: string; body: string; created_at: string; hidden: boolean };
        if (!r.hidden) cb({ id: String(r.id), matchId: r.match_id, senderId: r.sender_id, body: r.body, createdAt: r.created_at });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  async report(userId, matchId, reason, details) {
    await call(supabase.rpc('report_user', { p_reported: userId, p_match: matchId, p_reason: reason, p_details: details }));
  },
  async block(userId) {
    await call(supabase.rpc('block_user', { p_blocked: userId }));
  },
  async requestFoundEachOther(matchId) {
    await call(supabase.rpc('request_found_each_other', { p_match: matchId }));
  },
  async cancelFoundEachOther(matchId) {
    await call(supabase.rpc('cancel_found_each_other', { p_match: matchId }));
  },
  async confirmFoundEachOther(matchId) {
    await invoke('found-each-other', { matchId });
    await supabase.auth.signOut();
  },

  async getConsents() {
    const rows = (await call(supabase.rpc('get_my_consents'))) as { kind: Consent['kind']; version: string; granted_at: string }[];
    return rows.map((r) => ({ kind: r.kind, version: r.version, grantedAt: r.granted_at }));
  },
  async withdrawConsent(kind) {
    await call(supabase.rpc('withdraw_consent', { p_kind: kind }));
  },
  async setPushEnabled(token) {
    const id = await uid();
    if (token) {
      await call(supabase.rpc('give_consent', { p_kind: 'push', p_version: LEGAL_VERSION }));
      await call(supabase.from('push_tokens').upsert({ user_id: id, token }));
    } else {
      await call(supabase.rpc('withdraw_consent', { p_kind: 'push' }));
    }
  },
  async deleteAccount() {
    await invoke('delete-account');
    await supabase.auth.signOut();
  },

  async submitFeedback(f) {
    await call(supabase.rpc('submit_feedback', { p_kind: f.kind, p_message: f.message, p_contact: f.contactEmail, p_platform: f.platform, p_app_version: f.appVersion }));
  },
  async signupTester(x) {
    await call(supabase.rpc('signup_tester', {
      p_email: x.email, p_name: x.name, p_platform: x.platform, p_device: x.device, p_city: x.city, p_motivation: x.motivation, p_consent: x.consent,
    }));
  },

  admin: {
    async isModerator() {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return false;
      const { data, error } = await supabase.rpc('is_moderator');
      return !error && data === true;
    },
    async listModeration() {
      const rows = (await call(supabase.rpc('admin_moderation_list'))) as Record<string, never>[];
      return rows.map((r): ModerationItem => ({
        id: r.id, source: r.source, status: r.status, createdAt: r.created_at, reviewedAt: r.reviewed_at, notes: r.notes,
        userId: r.user_id, userName: r.user_name, userStatus: r.user_status, reason: r.reason, details: r.details, reporterName: r.reporter_name,
        matchedTerms: r.matched_terms, message: r.message,
      }));
    },
    async resolveModeration(id, decision, notes, flagReporter) {
      await call(supabase.rpc('moderation_resolve', { p_queue_id: id, p_decision: decision, p_notes: notes, p_flag_reporter: flagReporter }));
    },
    async listFeedback() {
      const rows = await call(supabase.from('feedback').select('*').order('created_at', { ascending: false }).limit(500));
      return (rows ?? []).map((r): FeedbackItem => ({
        id: r.id, kind: r.kind, message: r.message, contactEmail: r.contact_email, platform: r.platform, appVersion: r.app_version,
        fromUser: !!r.user_id, status: r.status, notes: r.admin_notes, createdAt: r.created_at,
      }));
    },
    async setFeedbackStatus(id, status, notes) {
      await call(supabase.rpc('admin_set_feedback_status', { p_id: id, p_status: status, p_notes: notes }));
    },
    async listTesters() {
      const rows = await call(supabase.from('tester_signups').select('*').order('created_at', { ascending: false }).limit(2000));
      return (rows ?? []).map((r): TesterSignup => ({
        id: r.id, email: r.email, name: r.name, platform: r.platform, device: r.device, city: r.city, motivation: r.motivation,
        status: r.status, notes: r.admin_notes, createdAt: r.created_at,
      }));
    },
    async setTesterStatus(id, status, notes) {
      await call(supabase.rpc('admin_set_tester_status', { p_id: id, p_status: status, p_notes: notes }));
    },
  },
};
