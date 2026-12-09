const mongoose = require('mongoose');

const adventureItemResultSchema = new mongoose.Schema(
  {
    word: { type: String, default: '' },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      default: null
    },
    status: { type: String, default: '' },
    isCorrect: { type: Boolean, default: null },
    selectedAnswer: { type: String, default: '' },
    correctAnswer: { type: String, default: '' }
  },
  { _id: false }
);

const adventureAttemptSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    chapter: {
      type: String,
      required: true,
      index: true
    },
    levelKey: {
      type: String,
      enum: ['wordP', 'spellP', 'listenP', 'customsP', 'coverP'],
      required: true
    },
    totalCount: {
      type: Number,
      default: 0
    },
    correctCount: {
      type: Number,
      default: 0
    },
    vagueCount: {
      type: Number,
      default: 0
    },
    unknownCount: {
      type: Number,
      default: 0
    },
    accuracy: {
      type: Number,
      default: 0
    },
    durationSeconds: {
      type: Number,
      default: 0
    },
    itemResults: {
      type: [adventureItemResultSchema],
      default: []
    },
    relatedSessionId: {
      type: String,
      default: ''
    },
    completedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

adventureAttemptSchema.index({ userId: 1, chapter: 1, levelKey: 1, completedAt: -1 });

module.exports =
  mongoose.models.AdventureAttempt ||
  mongoose.model('AdventureAttempt', adventureAttemptSchema);
