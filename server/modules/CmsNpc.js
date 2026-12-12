const mongoose = require('mongoose');

const cmsNpcSchema = new mongoose.Schema(
  {
    npcId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    title: {
      type: String,
      trim: true,
      default: ''
    },
    age: {
      type: Number,
      default: 30
    },
    ttsVoice: {
      type: String,
      trim: true,
      default: 'Charon'
    },
    persona: {
      type: String,
      default: ''
    },
    tonePreference: {
      type: String,
      default: ''
    },
    tabooTone: {
      type: String,
      default: ''
    },
    avatarEmoji: {
      type: String,
      default: '👔'
    },
    avatarAssets: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    status: {
      type: String,
      enum: ['active', 'disabled'],
      default: 'active'
    },
    updatedByUsername: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

module.exports =
  mongoose.models.CmsNpc || mongoose.model('CmsNpc', cmsNpcSchema);
