const mongoose = require('mongoose');

const cmsChapterSchema = new mongoose.Schema(
  {
    chapterId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    shortName: {
      type: String,
      trim: true,
      default: ''
    },
    category: {
      type: String,
      enum: ['travel', 'food', 'work', 'life'],
      default: 'travel'
    },
    categoryLabel: {
      type: String,
      trim: true,
      default: '旅行出行'
    },
    scenario: {
      type: String,
      trim: true,
      default: 'hotel'
    },
    scenarioLabel: {
      type: String,
      trim: true,
      default: ''
    },
    description: {
      type: String,
      default: ''
    },
    storyTitle: {
      type: String,
      trim: true,
      default: ''
    },
    avgScenarioId: {
      type: String,
      trim: true,
      default: ''
    },
    bossName: {
      type: String,
      trim: true,
      default: 'Arthur'
    },
    bossRole: {
      type: String,
      trim: true,
      default: ''
    },
    bossAvatar: {
      type: String,
      trim: true,
      default: '🛎️'
    },
    color: {
      type: String,
      trim: true,
      default: '#4A90E2'
    },
    previewVocabulary: {
      type: [String],
      default: []
    },
    aiPrompt: {
      type: String,
      default: ''
    },
    sortOrder: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ['published', 'draft'],
      default: 'published',
      index: true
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

cmsChapterSchema.index({ sortOrder: 1, chapterId: 1 });

module.exports =
  mongoose.models.CmsChapter || mongoose.model('CmsChapter', cmsChapterSchema);
