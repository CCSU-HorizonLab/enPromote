// 配置服务器（敏感信息从 .env 读取，参考 .env.example）
const port = parseInt(process.env.PORT, 10) || 3000;
const host = process.env.HOST || 'localhost';
const dbUrl = process.env.DB_URL || 'mongodb://localhost:27017/EnglishMastery';
const proxyurl = process.env.PROXY_HOST || '127.0.0.1';
const proxyProt = parseInt(process.env.PROXY_PORT, 10) || 7897;

// 仅在显式配置代理环境变量时返回代理地址，避免无代理的服务器/容器环境默认请求 127.0.0.1:7897
function getProxyUrl() {
  const explicit = (process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '').trim();
  if (explicit) return explicit;

  const host = (process.env.PROXY_HOST || '').trim();
  if (!host) return '';

  const port = parseInt(process.env.PROXY_PORT, 10) || 7897;
  return `http://${host}:${port}`;
}

const baseUrl = process.env.AI_BASE_URL || 'https://api.deepseek.com';
const apiKey = process.env.AI_API_KEY || '';

// 兼容三种常见写法：域名、/openai、/openai/v1/chat/completions
function normalizeAiBaseUrl(rawBaseUrl) {
  let url = String(rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (!url) {
    return DEFAULT_AI_BASE_URL;
  }

  if (url.endsWith('/chat/completions')) {
    url = url.slice(0, -'/chat/completions'.length);
  }
  if (/^https?:\/\/[^/]+$/.test(url)) {
    url += '/openai/v1';
  } else if (url.endsWith('/openai')) {
    url += '/v1';
  }
  return url;
}

const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL || process.env.MAAS_BASE_URL);
const apiKey = process.env.AI_API_KEY || process.env.MAAS_API_KEY || '';
// 华为云 MaaS 的模型参数值，可在控制台预置模型“API调用”中查看
const aiModel = process.env.AI_MODEL || process.env.MAAS_MODEL || 'deepseek-v4.1-flash-1017';
// DeepSeek 默认开启深度思考；本项目对话/出题只需要最终 content，默认关闭以降低延迟和 token 消耗
const aiThinking = String(process.env.AI_THINKING || 'false').toLowerCase() === 'true';

// 阿里云百炼 API 配置，和通用 AI 配置分开，避免把华为云/OpenAI 地址误拼成 DashScope 地址。
const aliyunBaseUrl = process.env.ALIYUN_BASE_URL || process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const aliyunApiKey = process.env.ALIYUN_API_KEY || process.env.DASHSCOPE_API_KEY || '';

if (!apiKey && process.env.NODE_ENV === 'production') {
  console.warn('警告: 生产环境未配置 AI_API_KEY（华为云 MaaS API Key），AI 对话与出题功能将不可用');
}

if (!aliyunApiKey && process.env.NODE_ENV === 'production') {
  console.warn('警告: 生产环境未配置 ALIYUN_API_KEY，阿里云百炼功能可能不可用');
}

// 邮件服务配置
const email = {
  host: process.env.EMAIL_HOST || 'smtp.qq.com',
  port: parseInt(process.env.EMAIL_PORT, 10) || 465,
  secure: process.env.EMAIL_SECURE === 'true',
  user: process.env.EMAIL_USER || '',
  pass: process.env.EMAIL_PASS || ''
};

module.exports = {
  port,
  host,
  dbUrl,
  proxyurl,
  proxyProt,
  getProxyUrl,
  baseUrl,
  apiKey,
  aiModel,
  aiThinking,
  normalizeAiBaseUrl,
  aliyunBaseUrl,
  aliyunApiKey,
  email
};
