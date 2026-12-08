import { z } from 'zod';
import { CaseValidationResultSchema, DialogueResponseSchema } from '../game/core/schemas';
import type {
  CaseValidationResult,
  DialogueRequest,
  DialogueResponse,
  GroundTruth,
} from '../game/core/types';

export interface BackendCapabilities {
  aiAvailable: boolean;
  activeModel: string | null;
  offlineFallbackActive: boolean;
  remainingSessionQuota?: number;
}

const CapabilitiesSchema = z.object({
  aiAvailable: z.boolean().optional(),
  ai_available: z.boolean().optional(),
  activeModel: z.string().nullable().optional(),
  active_model: z.string().nullable().optional(),
  offlineFallbackActive: z.boolean().optional(),
  offline_fallback_active: z.boolean().optional(),
  remainingSessionQuota: z.number().optional(),
  remaining_session_quota: z.number().optional(),
});

export const ConnectionCheckSchema = z.object({
  status: z.enum([
    'ready',
    'missing_key',
    'invalid_key',
    'model_unavailable',
    'rate_limited',
    'unavailable',
    'offline_only',
  ]),
  model: z.string(),
  message: z.string(),
});
export type ConnectionCheck = z.infer<typeof ConnectionCheckSchema>;

function getBrowserSessionId(): string {
  const key = 'paradox-api-session';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

const SAFE_CASE_ID_REGEX = /^[a-z0-9][a-z0-9_-]{2,63}$/;

export interface ApiClientConfig {
  baseUrl?: string;
  offlineOnly?: boolean;
  timeoutMs?: number;
}

/**
 * Deterministic local fallback responder used whenever backend AI enhancement
 * is disabled, offline, rate-limited, or unreachable.
 */
export function buildOfflineDialogueResponse(request: DialogueRequest): DialogueResponse {
  const normalizedQuestion = request.playerQuestion.toLowerCase();
  const presentedIds = new Set(request.presentedEvidence.map((e) => e.id));

  const eligibleFacts = request.permittedFacts.filter((fact) => {
    if (fact.alreadyDisclosed) return false;
    const trustOk = fact.minTrust === undefined || request.characterProfile.trust >= fact.minTrust;
    const stressOk =
      fact.minStress === undefined || request.characterProfile.stress >= fact.minStress;
    const evidenceOk =
      !fact.requiredEvidenceIds ||
      fact.requiredEvidenceIds.length === 0 ||
      fact.requiredEvidenceIds.some((id) => presentedIds.has(id));
    return trustOk && stressOk && evidenceOk;
  });

  const prioritizedFact =
    eligibleFacts.find((fact) => fact.requiredEvidenceIds?.some((id) => presentedIds.has(id))) ??
    eligibleFacts.find((fact) =>
      normalizedQuestion
        .split(/\s+/)
        .some((token) => token.length > 4 && fact.statement.toLowerCase().includes(token)),
    ) ??
    eligibleFacts[0];

  if (prioritizedFact) {
    return {
      dialogue_text: prioritizedFact.statement,
      disclosed_fact_ids: [prioritizedFact.factId],
      emotional_tone: request.presentedEvidence.length > 0 ? 'defensive' : 'guarded',
      suggested_expression: request.presentedEvidence.length > 0 ? 'wide_eyed' : 'frown',
      animation_cue: request.presentedEvidence.length > 0 ? 'lean_back' : 'glances_away',
      trust_delta: request.presentedEvidence.length > 0 ? -4 : 3,
      stress_delta: request.presentedEvidence.length > 0 ? 10 : 4,
      cooperation_delta: 2,
      provider: 'rule_based',
      fallback_used: true,
    };
  }

  return {
    dialogue_text:
      request.presentedEvidence.length > 0
        ? `I see what you brought forward regarding ${request.presentedEvidence[0]?.name ?? 'that evidence'}, yet I have nothing further to add beyond my statement.`
        : `Stick to verified facts, Detective. I have already told you what I witnessed.`,
    disclosed_fact_ids: [],
    emotional_tone: 'guarded',
    suggested_expression: 'neutral',
    animation_cue: 'idle_breathe',
    trust_delta: -1,
    stress_delta: 2,
    cooperation_delta: 0,
    provider: 'rule_based',
    fallback_used: true,
  };
}

export class ParadoxApiClient {
  private readonly baseUrl: string;
  private readonly offlineOnly: boolean;
  private readonly sessionId = getBrowserSessionId();
  private readonly timeoutMs: number;

  constructor(config: ApiClientConfig = {}) {
    const envBase =
      typeof import.meta !== 'undefined' && import.meta.env
        ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
        : undefined;
    const envOffline =
      typeof import.meta !== 'undefined' && import.meta.env
        ? import.meta.env.VITE_OFFLINE_ONLY === 'true'
        : false;

    this.baseUrl = (config.baseUrl ?? envBase ?? '').replace(/\/+$/, '');
    this.offlineOnly = config.offlineOnly ?? envOffline;
    this.timeoutMs = config.timeoutMs ?? 6000;
  }

  private buildUrl(path: string): string {
    if (!this.baseUrl) return path;
    return `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }

  private async fetchWithTimeout(
    path: string,
    init: RequestInit = {},
    timeoutOverrideMs?: number,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutOverrideMs ?? this.timeoutMs);

    try {
      return await fetch(this.buildUrl(path), {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(init.headers ?? {}),
        },
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async checkHealth(): Promise<{ online: boolean; version?: string }> {
    if (this.offlineOnly) {
      return { online: false };
    }
    try {
      const response = await this.fetchWithTimeout('/health', { method: 'GET' }, 3000);
      if (!response.ok) return { online: false };
      const data = (await response.json()) as { version?: string };
      return { online: true, version: data.version };
    } catch {
      return { online: false };
    }
  }

  async getCapabilities(): Promise<BackendCapabilities> {
    if (this.offlineOnly) {
      return { aiAvailable: false, activeModel: null, offlineFallbackActive: true };
    }
    try {
      const response = await this.fetchWithTimeout(
        `/api/v1/capabilities?session_id=${encodeURIComponent(this.sessionId)}`,
        { method: 'GET' },
        3500,
      );
      if (!response.ok) {
        return { aiAvailable: false, activeModel: null, offlineFallbackActive: true };
      }
      const raw: unknown = await response.json();
      const parsed = CapabilitiesSchema.safeParse(raw);
      if (!parsed.success) {
        return { aiAvailable: false, activeModel: null, offlineFallbackActive: true };
      }
      const data = parsed.data;
      return {
        aiAvailable: data.aiAvailable ?? data.ai_available ?? false,
        activeModel: data.activeModel ?? data.active_model ?? null,
        offlineFallbackActive: data.offlineFallbackActive ?? data.offline_fallback_active ?? true,
        remainingSessionQuota: data.remainingSessionQuota ?? data.remaining_session_quota,
      };
    } catch {
      return { aiAvailable: false, activeModel: null, offlineFallbackActive: true };
    }
  }

  async checkAiConnection(): Promise<ConnectionCheck> {
    if (this.offlineOnly)
      return {
        status: 'offline_only',
        model: '',
        message:
          'This build is in offline-only mode. Start the normal local server to check optional dialogue.',
      };
    try {
      const response = await this.fetchWithTimeout('/api/v1/ai/check', { method: 'POST' }, 10_000);
      if (response.status === 429)
        return {
          status: 'rate_limited',
          model: '',
          message: 'Too many checks. Wait a minute and try again.',
        };
      if (!response.ok) throw new Error('Unavailable');
      return ConnectionCheckSchema.parse(await response.json());
    } catch {
      return {
        status: 'unavailable',
        model: '',
        message:
          'Cannot reach the local dialogue server. Start the frontend and backend together; offline play still works.',
      };
    }
  }

  async requestDialogue(request: DialogueRequest): Promise<DialogueResponse> {
    if (this.offlineOnly) {
      return buildOfflineDialogueResponse(request);
    }
    try {
      const response = await this.fetchWithTimeout(
        '/api/v1/dialogue/respond',
        {
          method: 'POST',
          body: JSON.stringify({ ...request, sessionId: request.sessionId ?? this.sessionId }),
        },
        15_000,
      );
      if (!response.ok) {
        return buildOfflineDialogueResponse(request);
      }
      const raw: unknown = await response.json();
      const parsed = DialogueResponseSchema.safeParse(raw);
      if (!parsed.success) {
        return buildOfflineDialogueResponse(request);
      }
      return parsed.data as DialogueResponse;
    } catch {
      return buildOfflineDialogueResponse(request);
    }
  }

  async validateCase(caseData: GroundTruth): Promise<CaseValidationResult | null> {
    if (this.offlineOnly) return null;
    try {
      const response = await this.fetchWithTimeout('/api/v1/cases/validate', {
        method: 'POST',
        body: JSON.stringify({ caseData, strictGraphChecks: true }),
      });
      if (!response.ok) return null;
      const raw: unknown = await response.json();
      const parsed = CaseValidationResultSchema.safeParse(raw);
      return parsed.success ? (parsed.data as CaseValidationResult) : null;
    } catch {
      return null;
    }
  }

  async enhanceNarrative(
    text: string,
    tone = 'neo-noir',
  ): Promise<{ text: string; enhanced: boolean }> {
    if (this.offlineOnly) {
      return { text, enhanced: false };
    }
    try {
      const response = await this.fetchWithTimeout('/api/v1/narrative/enhance', {
        method: 'POST',
        body: JSON.stringify({ text, tone, sessionId: this.sessionId }),
      });
      if (!response.ok) {
        return { text, enhanced: false };
      }
      const data = (await response.json()) as { enhanced_text?: string; text?: string };
      const enhancedText = data.enhanced_text ?? data.text;
      return enhancedText ? { text: enhancedText, enhanced: true } : { text, enhanced: false };
    } catch {
      return { text, enhanced: false };
    }
  }

  async fetchCasePack(caseId: string): Promise<unknown | null> {
    if (this.offlineOnly || !SAFE_CASE_ID_REGEX.test(caseId)) {
      return null;
    }
    try {
      const response = await this.fetchWithTimeout(
        `/api/v1/case-packs/${encodeURIComponent(caseId)}`,
        { method: 'GET' },
      );
      if (!response.ok) return null;
      return (await response.json()) as unknown;
    } catch {
      return null;
    }
  }
}

export const apiClient = new ParadoxApiClient();
