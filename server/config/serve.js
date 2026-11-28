// 配置服务器（敏感信息从 .env 读取，参考 .env.example）
const port = parseInt(process.env.PORT, 10) || 3000;
const host = process.env.HOST || 'localhost';
const dbUrl = process.env.DB_URL || 'mongodb://localhost:27017/EnglishMastery';
const proxyurl = process.env.PROXY_HOST || '127.0.0.1';
const proxyProt = parseInt(process.env.PROXY_PORT, 10) || 7897;

<<<<<<< HEAD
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
||||||| be62374 (把ai改成华为云deepseek模型)
// 华为云 MaaS（ModelArts Studio）OpenAI 兼容接口默认地址。
// OpenAI SDK 会在 baseURL 后拼接 /chat/completions，所以这里只写到 /openai/v1。
const DEFAULT_AI_BASE_URL = 'https://api.modelarts-maas.com/openai/v1';
=======
const baseUrl = process.env.AI_BASE_URL || 'https://api.deepseek.com';
const apiKey = process.env.AI_API_KEY || '';
>>>>>>> parent of be62374 (把ai改成华为云deepseek模型)

// 阿里云百炼 API 配置，和通用 AI 配置分开，避免把 DeepSeek/OpenAI 地址误拼成 DashScope 地址。
const aliyunBaseUrl = process.env.ALIYUN_BASE_URL || process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const aliyunApiKey = process.env.ALIYUN_API_KEY || process.env.DASHSCOPE_API_KEY || process.env.AI_API_KEY || '';

if (!apiKey && process.env.NODE_ENV === 'production') {
  console.warn('警告: 生产环境未配置 AI_API_KEY，AI 功能可能不可用');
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
  aliyunBaseUrl,
  aliyunApiKey,
  email
};
