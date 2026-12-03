const { aliyunApiKey, aliyunBaseUrl } = require('./serve');

// 阿里云百炼配置（从环境变量 ALIYUN_API_KEY / DASHSCOPE_API_KEY 读取，不再硬编码密钥）
const aliyunConfig = {
  // API密钥
  apiKey: aliyunApiKey,

  // API端点
  endpoint: aliyunBaseUrl,

  // 模型配置
  models: {
    // 通义千问-Turbo（快速、经济）
    turbo: 'qwen-turbo',

    // 通义千问-Plus（平衡性能和成本）
    plus: 'qwen-plus',

    // 通义千问-Max（最强性能）
    max: 'qwen-max',

    // 通义千问-Long（长文本）
    long: 'qwen-long'
  },

  // 默认模型
  defaultModel: 'qwen-turbo'
};

module.exports = aliyunConfig;
