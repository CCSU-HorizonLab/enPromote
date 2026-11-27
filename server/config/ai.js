// 华为云 MaaS（ModelArts Studio）DeepSeek 统一接入层
// OpenAI 兼容地址：https://api.modelarts-maas.com/openai/v1
const OpenAI = require('openai');
const { fetch: undiciFetch, Agent } = require('undici');
const { baseUrl, apiKey, aiModel, aiThinking } = require('./serve');

// test-new-model 会把 undici 全局 dispatcher 改成本地 Clash 代理（供 Google API 使用）。
// 华为云 MaaS 是国内直连服务，这里给 AI 客户端单独指定直连 Agent，避免被全局代理劫持。
const directDispatcher = new Agent();

function directFetch(url, init = {}) {
    return undiciFetch(url, { ...init, dispatcher: directDispatcher });
}

// OpenAI SDK 在 apiKey 为空时会直接抛错，用一个占位值让服务能启动，真正调用时再由上游返回 401
const PLACEHOLDER_API_KEY = 'maas-api-key-not-configured';

const aiClient = new OpenAI({
    baseURL: baseUrl,
    apiKey: apiKey || PLACEHOLDER_API_KEY,
    fetch: directFetch
});

console.log(`[AI] 华为云 MaaS DeepSeek: baseUrl=${baseUrl}, model=${aiModel}, thinking=${aiThinking ? 'on' : 'off'}, apiKey=${apiKey ? '已配置' : '未配置'}`);

function isDeepSeekModel(model = aiModel) {
    return /deepseek/i.test(String(model || ''));
}

/**
 * 统一构造华为云 MaaS 的对话请求参数。
 * DeepSeek 默认开启深度思考，思考内容走 reasoning_content，不会进入现有 SSE 转发逻辑；
 * 关闭后首字更快，也能避免思考 token 占用出题的 max_tokens 预算。
 */
function buildChatRequest(params = {}) {
    const request = { model: aiModel, ...params };

    const messages = Array.isArray(request.messages) ? request.messages : [];
    if (messages.length > 0 && !messages.some(message => message.role === 'user')) {
        console.warn('[AI] 请求缺少 user 消息，华为云 DeepSeek 可能返回空内容或复读指令');
    }

    if (isDeepSeekModel(request.model) && !aiThinking) {
        request.chat_template_kwargs = {
            ...(params.chat_template_kwargs || {}),
            thinking: false
        };
    }

    return request;
}

function createChatCompletion(params = {}, options) {
    return aiClient.chat.completions.create(buildChatRequest(params), options);
}

module.exports = {
    aiClient,
    aiModel,
    aiThinking,
    isDeepSeekModel,
    buildChatRequest,
    createChatCompletion
};
