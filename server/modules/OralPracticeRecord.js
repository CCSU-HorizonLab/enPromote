const mongoose = require('mongoose');

const oralPracticeRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    chapter: {
      type: String,
      default: ''
    },
    practiceMode: {
      type: String,
      enum: ['word', 'sentence', 'paragraph', 'free', 'coach_retry'],
      default: 'sentence'
    },
    evalLevel: {
      type: String,
      enum: ['primary', 'junior', 'senior', 'college'],
      default: 'senior'
    },
    source: {
      type: String,
      enum: ['oral_page', 'review_ai_chat', 'avg_speak', 'batch'],
      default: 'oral_page'
    },
    batchGroupId: {
      type: String,
      default: '',
      index: true
    },
    parentRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OralPracticeRecord',
      default: null
    },
    targetText: {
      type: String,
      required: true
    },
    audioFormat: {
      type: String,
      default: ''
    },
    audioSizeBytes: {
      type: Number,
      default: 0
    },
    durationSeconds: {
      type: Number,
      default: 0
    },
    engine: {
      type: String,
      enum: ['xunfei_ise', 'mock_ise'],
      default: 'xunfei_ise'
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    dimensions: {
      accuracy: { type: Number, default: 0 },
      fluency: { type: Number, default: 0 },
      integrity: { type: Number, default: 0 },
      pronunciation: { type: Number, default: 0 },
      speed: { type: Number, default: 0 },
      intonation: { type: Number, default: 0 }
    },
    weakWords: [
      {
        text: String,
        score: Number
      }
    ],
    wordDetails: [
      {
        text: String,
        score: Number,
        timeLen: Number,
        phonemes: [
          {
            text: String,
            phoneme: String,
            score: Number
          }
        ]
      }
    ],
    advice: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    coachFeedback: {
      generated: { type: Boolean, default: false },
      useEnglish: { type: Boolean, default: false },
      feedback: { type: String, default: '' },
      nextAction: { type: String, enum: ['retry', 'next', ''], default: '' },
      retryText: { type: String, default: '' },
      nextPrompt: { type: String, default: '' },
      nextTargetText: { type: String, default: '' },
      aiModelId: { type: String, default: '' },
      generatedAt: { type: Date, default: null }
    }
  },
  {
    timestamps: true
  }
);

oralPracticeRecordSchema.index({ userId: 1, createdAt: -1 });
oralPracticeRecordSchema.index({ userId: 1, practiceMode: 1, createdAt: -1 });

module.exports =
  mongoose.models.OralPracticeRecord ||
  mongoose.model('OralPracticeRecord', oralPracticeRecordSchema);
