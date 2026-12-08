const mongoose = require('mongoose');

const providerConfigSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      trim: true,
      default: ''
    },
    baseUrl: {
      type: String,
      trim: true,
      default: ''
    },
    defaultModel: {
      type: String,
      trim: true,
      default: ''
    },
    apiKey: {
      type: String,
      trim: true,
      default: '',
      select: false
    }
  },
  { _id: false }
);

const aiConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default'
    },
    defaultModelId: {
      type: String,
      trim: true,
      default: ''
    },
    avgTextModelId: {
      type: String,
      trim: true,
      default: ''
    },
    providers: {
      deepseek: { type: providerConfigSchema, default: () => ({}) },
      aliyun: { type: providerConfigSchema, default: () => ({}) },
      google: { type: providerConfigSchema, default: () => ({}) },
      custom: { type: providerConfigSchema, default: () => ({}) }
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    updatedByUsername: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.models.AiConfig || mongoose.model('AiConfig', aiConfigSchema);
