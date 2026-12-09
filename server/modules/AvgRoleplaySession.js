const mongoose = require('mongoose');

const avgRoleplayTurnSchema = new mongoose.Schema(
  {
    round: {
      type: Number,
      required: true,
      min: 1
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true
    },
    content: {
      type: String,
      required: true
    },
    inputMode: {
      type: String,
      enum: ['voice', 'typing', 'cards'],
      default: 'typing'
    },
    isVoiceInput: {
      type: Boolean,
      default: false
    },
    emotion: {
      type: String,
      enum: ['neutral', 'skeptical', 'annoyed', 'pleased'],
      default: 'neutral'
    },
    evaluation: {
      toneScore: { type: Number, min: 0, max: 30, default: null },
      toneFeedback: { type: String, default: '' },
      dynamicTag: { type: String, default: '' },
      antiOtkTriggered: { type: Boolean, default: false },
      twistAddressed: { type: Boolean, default: true },
      weaponsHitInTurn: [{ type: String }]
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const avgRoleplaySessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    sessionGroupKey: {
      type: String,
      required: true,
      index: true
    },
    sessionKey: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    chapter: {
      type: String,
      default: 'A',
      index: true
    },
    scenarioId: {
      type: String,
      required: true,
      default: 'scenario_hotel_01',
      index: true
    },
    npcId: {
      type: String,
      required: true,
      default: 'arthur'
    },
    runMode: {
      type: String,
      enum: ['standard', 'ng_plus'],
      default: 'standard'
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'abandoned'],
      default: 'active',
      index: true
    },
    round: {
      type: Number,
      default: 0
    },
    activeTwist: {
      twistId: { type: String, default: '' },
      title: { type: String, default: '' },
      phoneContextHint: { type: String, default: '' },
      twistKeywords: [{ type: String }]
    },
    twistAddressed: {
      type: Boolean,
      default: true
    },
    subtitleRevealedCount: {
      type: Number,
      default: 0
    },
    revealedIndices: [{ type: String }],
    cluePeekCount: {
      type: Number,
      default: 0
    },
    peekedClueKeys: [{ type: String }],
    usedCardsMode: {
      type: Boolean,
      default: false
    },
    usedFullScaffold: {
      type: Boolean,
      default: false
    },
    factsVerified: [{ type: String }],
    allWeaponsHit: [{ type: String }],
    toneScores: [{ type: Number }],
    penaltyPoints: {
      type: Number,
      default: 0
    },
    history: {
      type: [avgRoleplayTurnSchema],
      default: []
    },
    settlement: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    syncedWords: [{ type: String }],
    aiModelId: {
      type: String,
      default: ''
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

avgRoleplaySessionSchema.index({ userId: 1, createdAt: -1 });
avgRoleplaySessionSchema.index({ userId: 1, scenarioId: 1, status: 1 });
avgRoleplaySessionSchema.index({ sessionGroupKey: 1, createdAt: -1 });

module.exports =
  mongoose.models.AvgRoleplaySession ||
  mongoose.model('AvgRoleplaySession', avgRoleplaySessionSchema);
