const mongoose = require('mongoose');
const { ProxyAgent, fetch: undiciFetch } = require('undici');
const {
  getProxyUrl,
  baseUrl: envDeepSeekBaseUrl,
  apiKey: envDeepSeekApiKey,
  aliyunBaseUrl: envAliyunBaseUrl,
  aliyunApiKey: envAliyunApiKey
} = require('../config/serve');
const AiConfig = require('../modules/AiConfig');

const PROVIDER_IDS = ['deepseek', 'aliyun', 'google', 'custom'];

const PROVIDER_CATALOG = {
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner']
  },
  aliyun: {
    id: 'aliyun',
    label: '阿里云百炼 (Qwen)',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-turbo',
    models: ['qwen-turbo', 'qwen-plus', 'qwen-max']
  },
  google: {
    id: 'google',
    label: 'Google Gemini',
    defaultBaseUrl: '',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro']
  },
  custom: {
    id: 'custom',
    label: '自定义 OpenAI 兼容接口',
    defaultBaseUrl: '',
    defaultModel: '',
    models: []
  }
};

class AiConfigError extends Error {
  constructor(message, statusCode = 503, code = 'AI_CONFIG_ERROR') {
    super(message);
    this.name = 'AiConfigError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

let sdkLoadPromise = null;
let cachedProxyUrl = '';
let cachedProxyDispatcher = null;
let cachedDbConfig = null;
let cachedDbLoadedAt = 0;
const DB_CACHE_TTL_MS = 5000;

async function loadAiSdk() {
  if (!sdkLoadPromise) {
    sdkLoadPromise = Promise.all([
      import('ai'),
      import('@ai-sdk/google'),
      import('@ai-sdk/openai-compatible')
    ]).then(([ai, googlePkg, compatPkg]) => ({
      ai,
      googlePkg,
      compatPkg
    }));
  }
  return sdkLoadPromise;
}

function getGoogleProxyDispatcher() {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) {
    return null;
  }
  if (!cachedProxyDispatcher || cachedProxyUrl !== proxyUrl) {
    cachedProxyUrl = proxyUrl;
    cachedProxyDispatcher = new ProxyAgent(proxyUrl);
  }
  return cachedProxyDispatcher;
}

/**
 * Isolate outbound proxy solely to Google Gemini HTTP requests so domestic
 * providers (DeepSeek / Aliyun) never route through a local Clash/VPN proxy.
 */
async function googleFetch(url, options = {}) {
  const dispatcher = getGoogleProxyDispatcher();
  if (dispatcher) {
    return undiciFetch(url, { ...options, dispatcher });
  }
  return undiciFetch(url, options);
}

function normalizeBaseUrl(rawUrl) {
  return typeof rawUrl === 'string' ? rawUrl.trim().replace(/\/+$/, '') : '';
}

function validateBaseUrl(rawUrl) {
  const cleaned = normalizeBaseUrl(rawUrl);
  if (!cleaned) {
    return '';
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new AiConfigError(`无效的 Base URL: ${rawUrl}`, 400, 'INVALID_BASE_URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AiConfigError('Base URL 仅支持 http:// 或 https:// 协议', 400, 'INVALID_BASE_URL');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.startsWith('169.254.')
  ) {
    throw new AiConfigError('禁止配置内网元数据地址作为 AI Base URL', 400, 'INVALID_BASE_URL');
  }
  return cleaned;
}

function isUsableApiKey(rawKey) {
  const val = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!val || val.length < 8) {
    return false;
  }
  const lower = val.toLowerCase();
  if (
    lower.startsWith('your-') ||
    lower.startsWith('your_') ||
    lower.includes('api-key-here') ||
    lower.includes('api_key_here') ||
    lower === 'sk-xxx' ||
    lower === 'changeme' ||
    val.includes('****')
  ) {
    return false;
  }
  return true;
}

function maskApiKey(rawKey) {
  const val = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!val) return '';
  if (val.length <= 8) return '****';
  const prefix = val.slice(0, Math.min(3, val.length - 4));
  return `${prefix}****${val.slice(-4)}`;
}

function invalidateAiConfigCache() {
  cachedDbConfig = null;
  cachedDbLoadedAt = 0;
}

async function loadStoredAiConfig() {
  if (mongoose.connection.readyState !== 1) {
    return null;
  }
  const now = Date.now();
  if (cachedDbLoadedAt > 0 && now - cachedDbLoadedAt < DB_CACHE_TTL_MS) {
    return cachedDbConfig;
  }
  const doc = await AiConfig.findOne({ key: 'default' })
    .select(
      '+providers.deepseek.apiKey +providers.aliyun.apiKey +providers.google.apiKey +providers.custom.apiKey'
    )
    .lean();
  cachedDbConfig = doc || null;
  cachedDbLoadedAt = now;
  return cachedDbConfig;
}

function getEnvProviderDefaults() {
  return {
    deepseek: {
      label: PROVIDER_CATALOG.deepseek.label,
      baseUrl: normalizeBaseUrl(process.env.AI_BASE_URL || envDeepSeekBaseUrl || PROVIDER_CATALOG.deepseek.defaultBaseUrl),
      defaultModel: (process.env.AI_MODEL || PROVIDER_CATALOG.deepseek.defaultModel).trim(),
      apiKey: (process.env.AI_API_KEY ?? envDeepSeekApiKey ?? '').trim()
    },
    aliyun: {
      label: PROVIDER_CATALOG.aliyun.label,
      baseUrl: normalizeBaseUrl(
        process.env.ALIYUN_BASE_URL ||
          process.env.DASHSCOPE_BASE_URL ||
          envAliyunBaseUrl ||
          PROVIDER_CATALOG.aliyun.defaultBaseUrl
      ),
      defaultModel: (process.env.ALIYUN_MODEL || PROVIDER_CATALOG.aliyun.defaultModel).trim(),
      apiKey: (
        process.env.ALIYUN_API_KEY ??
        process.env.DASHSCOPE_API_KEY ??
        envAliyunApiKey ??
        ''
      ).trim()
    },
    google: {
      label: PROVIDER_CATALOG.google.label,
      baseUrl: normalizeBaseUrl(process.env.GOOGLE_GENERATIVE_AI_BASE_URL || ''),
      defaultModel: (process.env.GOOGLE_MODEL || PROVIDER_CATALOG.google.defaultModel).trim(),
      apiKey: (process.env.GOOGLE_GENERATIVE_AI_API_KEY || '').trim()
    },
    custom: {
      label: PROVIDER_CATALOG.custom.label,
      baseUrl: normalizeBaseUrl(process.env.CUSTOM_AI_BASE_URL || ''),
      defaultModel: (process.env.CUSTOM_AI_MODEL || '').trim(),
      apiKey: (process.env.CUSTOM_AI_API_KEY || '').trim()
    }
  };
}

async function getResolvedConfigState() {
  const dbDoc = await loadStoredAiConfig();
  const envDefaults = getEnvProviderDefaults();
  const providers = {};

  for (const id of PROVIDER_IDS) {
    const envP = envDefaults[id];
    const dbP = dbDoc?.providers?.[id] || {};
    const dbKey = typeof dbP.apiKey === 'string' ? dbP.apiKey.trim() : '';
    const envKey = envP.apiKey;
    const effectiveKey = isUsableApiKey(dbKey) ? dbKey : envKey;
    const keySource = isUsableApiKey(dbKey) ? 'admin' : isUsableApiKey(envKey) ? 'env' : 'none';

    providers[id] = {
      id,
      label: (dbP.label || '').trim() || envP.label,
      baseUrl: normalizeBaseUrl(dbP.baseUrl) || envP.baseUrl,
      defaultModel: (dbP.defaultModel || '').trim() || envP.defaultModel,
      apiKey: effectiveKey,
      configured: isUsableApiKey(effectiveKey) && (id !== 'custom' || Boolean(normalizeBaseUrl(dbP.baseUrl) || envP.baseUrl)),
      keySource,
      maskedKey: isUsableApiKey(effectiveKey) ? maskApiKey(effectiveKey) : '',
      models: PROVIDER_CATALOG[id].models
    };
  }

  return {
    dbDoc,
    defaultModelId: (dbDoc?.defaultModelId || '').trim(),
    avgTextModelId: (dbDoc?.avgTextModelId || '').trim(),
    providers
  };
}

function inferProviderFromBareModel(modelName) {
  const lower = String(modelName || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.startsWith('deepseek')) return 'deepseek';
  if (lower.startsWith('qwen')) return 'aliyun';
  if (lower.startsWith('gemini')) return 'google';
  return '';
}

function parseModelId(rawModelId, fallbackProvider = '') {
  const cleaned = String(rawModelId || '').trim();
  if (!cleaned) {
    return null;
  }
  const sepIndex = cleaned.indexOf(':');
  if (sepIndex > 0) {
    const provider = cleaned.slice(0, sepIndex).trim().toLowerCase();
    const modelName = cleaned.slice(sepIndex + 1).trim();
    if (!PROVIDER_IDS.includes(provider)) {
      throw new AiConfigError(`不支持的 AI 提供商: ${provider}`, 400, 'UNSUPPORTED_PROVIDER');
    }
    return { provider, modelName };
  }
  const inferred = fallbackProvider || inferProviderFromBareModel(cleaned) || 'deepseek';
  return { provider: inferred, modelName: cleaned };
}

function pickFirstConfiguredProvider(providers) {
  for (const id of PROVIDER_IDS) {
    const p = providers[id];
    if (p && p.configured && (p.defaultModel || PROVIDER_CATALOG[id].defaultModel)) {
      return id;
    }
  }
  return '';
}

async function resolveSelection(options = {}, state = null) {
  const resolvedState = state || (await getResolvedConfigState());
  const { providers, defaultModelId, avgTextModelId } = resolvedState;

  let provider = '';
  let modelName = '';

  if (options.modelId) {
    const parsed = parseModelId(options.modelId, options.provider || '');
    provider = parsed.provider;
    modelName = parsed.modelName;
  } else if (options.provider) {
    const reqProvider = String(options.provider).trim().toLowerCase();
    if (!PROVIDER_IDS.includes(reqProvider)) {
      throw new AiConfigError(`不支持的 AI 提供商: ${options.provider}`, 400, 'UNSUPPORTED_PROVIDER');
    }
    provider = reqProvider;
    modelName =
      (options.model || '').trim() ||
      providers[provider].defaultModel ||
      PROVIDER_CATALOG[provider].defaultModel;
  } else if (options.target === 'avg') {
    const candidateId = avgTextModelId || (process.env.AVG_AI_MODEL || '').trim();
    if (candidateId) {
      const parsed = parseModelId(candidateId);
      provider = parsed.provider;
      modelName = parsed.modelName || providers[provider].defaultModel;
    } else if (providers.google.configured) {
      provider = 'google';
      modelName = providers.google.defaultModel || 'gemini-2.5-flash';
    }
  }

  if (!provider) {
    const envDefault = (process.env.DEFAULT_AI_MODEL || '').trim();
    const configuredId = defaultModelId || envDefault;
    if (configuredId) {
      const parsed = parseModelId(configuredId);
      provider = parsed.provider;
      modelName = parsed.modelName || providers[provider].defaultModel;
    } else {
      const autoProvider = pickFirstConfiguredProvider(providers);
      if (!autoProvider) {
        throw new AiConfigError(
          '未检测到任何有效的 AI 模型 API Key，请检查环境变量 (AI_API_KEY / ALIYUN_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY) 或在管理后台配置',
          503,
          'NO_AI_PROVIDER_CONFIGURED'
        );
      }
      provider = autoProvider;
      modelName = providers[autoProvider].defaultModel || PROVIDER_CATALOG[autoProvider].defaultModel;
    }
  }

  const providerCfg = providers[provider];
  if (!providerCfg || !isUsableApiKey(providerCfg.apiKey)) {
    throw new AiConfigError(
      `AI 提供商 [${provider}] 未配置有效 API Key，请在管理后台切换模型或配置对应环境变量`,
      503,
      'PROVIDER_NOT_CONFIGURED'
    );
  }
  if (provider === 'custom' && !providerCfg.baseUrl) {
    throw new AiConfigError('自定义 AI 接口未配置 Base URL', 503, 'CUSTOM_BASE_URL_MISSING');
  }
  if (!modelName) {
    throw new AiConfigError(`AI 提供商 [${provider}] 未指定有效模型名称`, 503, 'MODEL_NAME_MISSING');
  }

  return {
    provider,
    modelName,
    modelId: `${provider}:${modelName}`,
    providerConfig: providerCfg
  };
}

async function buildRegistryFromState(state) {
  const { ai, googlePkg, compatPkg } = await loadAiSdk();
  const registryProviders = {};

  for (const id of ['deepseek', 'aliyun', 'custom']) {
    const cfg = state.providers[id];
    if (!cfg || !isUsableApiKey(cfg.apiKey) || !cfg.baseUrl) {
      continue;
    }
    registryProviders[id] = compatPkg.createOpenAICompatible({
      name: id,
      apiKey: cfg.apiKey,
      baseURL: cfg.baseUrl,
      fetch: undiciFetch,
      supportsStructuredOutputs: false
    });
  }

  const googleCfg = state.providers.google;
  if (googleCfg && isUsableApiKey(googleCfg.apiKey)) {
    registryProviders.google = googlePkg.createGoogleGenerativeAI({
      apiKey: googleCfg.apiKey,
      ...(googleCfg.baseUrl ? { baseURL: googleCfg.baseUrl } : {}),
      fetch: googleFetch
    });
  }

  const registry = ai.createProviderRegistry(registryProviders, { separator: ':' });
  return { ai, registry };
}

async function resolveLanguageModel(options = {}) {
  const state = await getResolvedConfigState();
  const selection = await resolveSelection(options, state);
  const { ai, registry } = await buildRegistryFromState(state);
  const model = registry.languageModel(selection.modelId);
  return {
    ai,
    model,
    selection,
    state
  };
}

function buildCallInput(options = {}) {
  const hasMessages = Array.isArray(options.messages) && options.messages.length > 0;
  const maxOutputTokens = options.maxOutputTokens ?? options.maxTokens;
  const base = {};

  if (options.system) {
    base.system = String(options.system);
  }
  if (hasMessages) {
    base.messages = options.messages;
  } else {
    const promptText = options.prompt != null ? String(options.prompt).trim() : '';
    base.prompt = promptText || 'Please generate the requested output strictly according to the system instructions.';
  }

  if (typeof options.temperature === 'number') {
    base.temperature = options.temperature;
  }
  if (typeof maxOutputTokens === 'number' && maxOutputTokens > 0) {
    base.maxOutputTokens = maxOutputTokens;
  }
  return base;
}

function extractJsonText(rawText) {
  let cleaned = String(rawText || '').trim();
  if (!cleaned) return cleaned;
  cleaned = cleaned.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  const firstObj = cleaned.indexOf('{');
  const firstArr = cleaned.indexOf('[');
  let start = -1;
  let endChar = '}';
  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    endChar = '}';
  } else if (firstArr !== -1) {
    start = firstArr;
    endChar = ']';
  }
  const end = cleaned.lastIndexOf(endChar);
  if (start !== -1 && end > start) {
    cleaned = cleaned.slice(start, end + 1);
  }
  return cleaned;
}

async function generateAiText(options = {}) {
  const { ai, model, selection } = await resolveLanguageModel(options);
  const callInput = buildCallInput(options);
  const result = await ai.generateText({
    model,
    ...callInput
  });

  return {
    text: result.text,
    usage: result.usage,
    finishReason: result.finishReason,
    provider: selection.provider,
    modelName: selection.modelName,
    modelId: selection.modelId
  };
}

async function streamAiText(options = {}) {
  const { ai, model, selection } = await resolveLanguageModel(options);
  const callInput = buildCallInput(options);
  const result = ai.streamText({
    model,
    ...callInput
  });

  return {
    result,
    textStream: result.textStream,
    provider: selection.provider,
    modelName: selection.modelName,
    modelId: selection.modelId
  };
}

async function generateAiObject(options = {}) {
  const { schema } = options;
  if (!schema) {
    throw new AiConfigError('generateAiObject 需要提供 Zod schema', 500, 'SCHEMA_REQUIRED');
  }
  const { ai, model, selection } = await resolveLanguageModel(options);
  const callInput = buildCallInput(options);

  try {
    const result = await ai.generateObject({
      model,
      schema,
      ...callInput
    });
    return {
      object: result.object,
      usage: result.usage,
      finishReason: result.finishReason,
      provider: selection.provider,
      modelName: selection.modelName,
      modelId: selection.modelId
    };
  } catch (primaryError) {
    if (options.jsonFallback === false) {
      throw primaryError;
    }
    const fallbackSystem = [
      callInput.system || '',
      'Output ONLY a single valid JSON object matching the required fields. Do not include markdown fences or extra prose.'
    ]
      .filter(Boolean)
      .join('\n\n');

    const textResult = await ai.generateText({
      model,
      ...callInput,
      system: fallbackSystem
    });

    const jsonText = extractJsonText(textResult.text);
    const parsed = JSON.parse(jsonText);
    const validated = schema.parse(parsed);
    return {
      object: validated,
      usage: textResult.usage,
      finishReason: textResult.finishReason,
      provider: selection.provider,
      modelName: selection.modelName,
      modelId: selection.modelId
    };
  }
}

/**
 * Resolve public-safe snapshot for the Admin Panel configuration endpoint.
 */
async function getAdminAiConfig() {
  const state = await getResolvedConfigState();
  let effectiveDefault = null;
  let effectiveAvg = null;

  try {
    const sel = await resolveSelection({ target: 'default' }, state);
    effectiveDefault = {
      modelId: sel.modelId,
      provider: sel.provider,
      modelName: sel.modelName
    };
  } catch {
    effectiveDefault = null;
  }

  try {
    const avgSel = await resolveSelection({ target: 'avg' }, state);
    effectiveAvg = {
      modelId: avgSel.modelId,
      provider: avgSel.provider,
      modelName: avgSel.modelName
    };
  } catch {
    effectiveAvg = null;
  }

  const providersSummary = {};
  for (const id of PROVIDER_IDS) {
    const p = state.providers[id];
    providersSummary[id] = {
      id: p.id,
      label: p.label,
      baseUrl: p.baseUrl,
      defaultModel: p.defaultModel,
      configured: p.configured,
      keySource: p.keySource,
      maskedKey: p.maskedKey,
      models: p.models
    };
  }

  return {
    configuredDefaultModelId: state.defaultModelId,
    configuredAvgTextModelId: state.avgTextModelId,
    effectiveDefault,
    effectiveAvg,
    envDefaultModel: (process.env.DEFAULT_AI_MODEL || '').trim(),
    proxyUrl: getProxyUrl(),
    providers: providersSummary,
    catalog: PROVIDER_IDS.map((id) => PROVIDER_CATALOG[id]),
    updatedByUsername: state.dbDoc?.updatedByUsername || '',
    updatedAt: state.dbDoc?.updatedAt || null
  };
}

function validateModelReference(rawModelId, label) {
  const cleaned = typeof rawModelId === 'string' ? rawModelId.trim() : '';
  if (!cleaned) {
    return '';
  }
  const parsed = parseModelId(cleaned);
  if (!parsed.modelName) {
    throw new AiConfigError(`${label} 必须包含模型名称，例如 deepseek:deepseek-chat`, 400, 'INVALID_MODEL_ID');
  }
  return `${parsed.provider}:${parsed.modelName}`;
}

async function updateAdminAiConfig(payload = {}, operator = {}) {
  const existing = await AiConfig.findOne({ key: 'default' }).select(
    '+providers.deepseek.apiKey +providers.aliyun.apiKey +providers.google.apiKey +providers.custom.apiKey'
  );

  const nextDoc = existing || new AiConfig({ key: 'default' });

  if (payload.defaultModelId !== undefined) {
    nextDoc.defaultModelId = validateModelReference(payload.defaultModelId, '默认文本模型');
  }
  if (payload.avgTextModelId !== undefined) {
    nextDoc.avgTextModelId = validateModelReference(payload.avgTextModelId, 'AVG 剧情模型');
  }

  if (payload.providers && typeof payload.providers === 'object') {
    for (const id of PROVIDER_IDS) {
      const incoming = payload.providers[id];
      if (!incoming || typeof incoming !== 'object') {
        continue;
      }
      const current = nextDoc.providers?.[id] ? nextDoc.providers[id].toObject?.() || { ...nextDoc.providers[id] } : {};

      if (incoming.label !== undefined) {
        current.label = String(incoming.label || '').trim().slice(0, 60);
      }
      if (incoming.baseUrl !== undefined) {
        current.baseUrl = validateBaseUrl(incoming.baseUrl);
      }
      if (incoming.defaultModel !== undefined) {
        current.defaultModel = String(incoming.defaultModel || '').trim().slice(0, 120);
      }
      if (incoming.clearApiKey === true) {
        current.apiKey = '';
      } else if (incoming.apiKey !== undefined) {
        const rawKey = String(incoming.apiKey || '').trim();
        if (rawKey) {
          if (!isUsableApiKey(rawKey)) {
            throw new AiConfigError(`提供商 [${id}] 的 API Key 格式无效或包含占位符`, 400, 'INVALID_API_KEY');
          }
          current.apiKey = rawKey;
        }
      }

      nextDoc.providers[id] = current;
    }
    nextDoc.markModified('providers');
  }

  nextDoc.updatedBy = operator.userid || operator.userId || null;
  nextDoc.updatedByUsername = operator.username || '';

  // Validate against merged state before saving if a default model was selected
  const envDefaults = getEnvProviderDefaults();
  for (const field of [
    { id: nextDoc.defaultModelId, label: '默认文本模型' },
    { id: nextDoc.avgTextModelId, label: 'AVG 剧情模型' }
  ]) {
    if (!field.id) continue;
    const { provider } = parseModelId(field.id);
    const mergedKey = isUsableApiKey(nextDoc.providers?.[provider]?.apiKey)
      ? nextDoc.providers[provider].apiKey
      : envDefaults[provider].apiKey;
    const mergedBase =
      normalizeBaseUrl(nextDoc.providers?.[provider]?.baseUrl) || envDefaults[provider].baseUrl;
    if (!isUsableApiKey(mergedKey)) {
      throw new AiConfigError(
        `${field.label} [${field.id}] 对应的提供商 [${provider}] 尚无有效 API Key`,
        400,
        'PROVIDER_KEY_REQUIRED'
      );
    }
    if (provider === 'custom' && !mergedBase) {
      throw new AiConfigError('选择 custom 模型时必须配置 Base URL', 400, 'CUSTOM_BASE_URL_REQUIRED');
    }
  }

  await nextDoc.save();
  invalidateAiConfigCache();
  return getAdminAiConfig();
}

async function getGoogleRuntimeSettings() {
  const state = await getResolvedConfigState();
  const googleCfg = state.providers.google;
  return {
    apiKey: googleCfg.apiKey,
    configured: googleCfg.configured,
    baseUrl: googleCfg.baseUrl,
    defaultModel: googleCfg.defaultModel,
    fetch: googleFetch
  };
}

module.exports = {
  AiConfigError,
  PROVIDER_IDS,
  PROVIDER_CATALOG,
  googleFetch,
  getGoogleRuntimeSettings,
  isUsableApiKey,
  maskApiKey,
  invalidateAiConfigCache,
  getResolvedConfigState,
  resolveSelection,
  resolveLanguageModel,
  generateAiText,
  streamAiText,
  generateAiObject,
  getAdminAiConfig,
  updateAdminAiConfig,
  extractJsonText
};
