const mongoose = require('mongoose');

const listeningQuestionSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    options: [{ type: String }],
    correctAnswer: { type: Number, required: true },
    explanation: { type: String, default: '' },
    userSelected: { type: Number, default: null },
    isCorrect: { type: Boolean, default: null }
  },
  { _id: false }
);

const listeningExerciseRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    chapter: {
      type: String,
      default: 'A',
      index: true
    },
    scene: {
      type: String,
      required: true
    },
    difficulty: {
      type: String,
      default: '中级'
    },
    targetWords: [{ type: String }],
    aiModelId: {
      type: String,
      default: ''
    },
    isFallback: {
      type: Boolean,
      default: false
    },
    listeningText: {
      type: String,
      required: true
    },
    questions: {
      type: [listeningQuestionSchema],
      default: []
    },
    status: {
      type: String,
      enum: ['generated', 'completed'],
      default: 'generated'
    },
    correctCount: {
      type: Number,
      default: 0
    },
    totalCount: {
      type: Number,
      default: 0
    },
    accuracy: {
      type: Number,
      default: 0
    },
    timeSpentSeconds: {
      type: Number,
      default: 0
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

listeningExerciseRecordSchema.index({ userId: 1, createdAt: -1 });
listeningExerciseRecordSchema.index({ userId: 1, chapter: 1, status: 1 });

module.exports =
  mongoose.models.ListeningExerciseRecord ||
  mongoose.model('ListeningExerciseRecord', listeningExerciseRecordSchema);
