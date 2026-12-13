export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-lightning:free';

export function readAIConfig(env = process.env) {
  const baseURL = (env.AI_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const url = new URL(baseURL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash) {
    throw new Error('AI_BASE_URL must be an HTTPS API base URL, or a local HTTP endpoint.');
  }
  const openRouter = url.origin === 'https://openrouter.ai' && url.pathname === '/api/v1';
  const freeOnly = env.AI_FREE_ONLY !== 'false';
  const model = env.AI_MODEL?.trim() || DEFAULT_MODEL;
  const fallbackModel = env.AI_FALLBACK_MODEL?.trim() ?? (openRouter && freeOnly ? (model === 'openrouter/free' ? DEFAULT_MODEL : 'openrouter/free') : '');
  if (freeOnly && (!openRouter || [model, fallbackModel].filter(Boolean).some(id => id !== 'openrouter/free' && !id.endsWith(':free')))) {
    throw new Error('AI_FREE_ONLY requires OpenRouter and only :free models or openrouter/free.');
  }
  const timeZone = env.APP_TIMEZONE || 'Asia/Singapore';
  new Intl.DateTimeFormat('en-GB', { timeZone }).format(new Date());
  return { baseURL, apiKey: env.AI_API_KEY?.trim() || '', model, fallbackModel, freeOnly, openRouter, timeZone, timeoutMs: 60_000 };
}

export class AIError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function providerError(status) {
  if (status === 429) return new AIError(429, 'The free AI service is at its usage limit. Please wait and try again.');
  if ([401, 403].includes(status)) return new AIError(503, 'The AI provider rejected the API key or access settings. Check the backend configuration.');
  if (status === 402) return new AIError(503, 'The AI provider requires credits or a different account configuration. No paid fallback was attempted.');
  return new AIError(502, 'The AI provider is currently unavailable. Please try again later.');
}

function answerText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n');
}

export async function completeChat(messages, { config, fetchAI = fetch, now = new Date() }) {
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: config.timeZone, dateStyle: 'full' }).format(now);
  const context = { role: 'system', content: `You are EchoAI, a helpful personal assistant. Today's date is ${date} (${config.timeZone}). Use this date for questions about today. Do not claim to access stored files or external services unless their actual content is provided.` };
  const models = [config.model, config.fallbackModel].filter(Boolean);
  const signal = AbortSignal.timeout(config.timeoutMs);
  for (let attempt = 0; attempt < models.length; attempt++) {
    const model = models[attempt];
    const canFallback = attempt + 1 < models.length;
    try {
      const body = {
        model,
        messages: [context, ...messages.map(({ role, content }) => ({ role, content }))],
        max_tokens: attempt ? 8192 : 4096,
        stream: false,
      };
      // This verified model supports disabling reasoning. Do not disable mandatory
      // reasoning on the free router, which can select a different model each time.
      if (config.openRouter && model === DEFAULT_MODEL) body.reasoning = { enabled: false, exclude: true };

      const response = await fetchAI(`${config.baseURL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify(body),
        signal,
        redirect: 'error',
      });
      const data = await response.json().catch(() => null);
      const choice = data?.choices?.[0];
      const error = data?.error ?? choice?.error;
      if (!response.ok || error) {
        const status = response.ok ? Number(error?.code) || 502 : response.status;
        // Account-wide quotas and authentication failures are not fixed by retrying.
        // A shared upstream model pool can be bypassed by another configured free model.
        const upstreamLimited = config.openRouter && status === 429 && error?.metadata?.limit_source === 'upstream_provider_shared_pool';
        if (canFallback && (upstreamLimited || status === 404 || status >= 500)) continue;
        throw providerError(status);
      }
      if (choice?.finish_reason === 'content_filter' || choice?.message?.refusal) {
        throw new AIError(422, 'The AI provider declined this request. Try rephrasing it.');
      }
      const content = answerText(choice?.message?.content);
      if (content.trim()) return { choices: [{ message: { role: 'assistant', content } }] };
      if (canFallback) continue;
      throw new AIError(502, 'The free AI models could not finish an answer. Please wait a moment and try again.');
    } catch (error) {
      if (error instanceof AIError) throw error;
      if (signal.aborted || ['AbortError', 'TimeoutError'].includes(error.name)) {
        throw new AIError(504, 'The AI provider took too long to respond. Please try again.');
      }
      if (canFallback) continue;
      throw new AIError(502, 'Unable to reach the AI provider. Please try again later.');
    }
  }
}
