const mongoose = require('mongoose');

const cmsScenarioSchema = new mongoose.Schema(
  {
    scenarioId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    chapter: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'A',
      index: true
    },
    npcId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      default: 'arthur'
    },
    sceneVisual: {
      sceneName: { type: String, default: '' },
      themeColor: { type: String, default: '#1e3a5f' },
      ambience: { type: String, default: '' }
    },
    dramaticContext: {
      whyHere: { type: String, default: '' },
      currentMentalState: { type: String, default: '' },
      immediateGoal: { type: String, default: '' },
      hiddenSoftSpot: { type: String, default: '' }
    },
    openingLine: {
      type: String,
      default: ''
    },
    objectiveDescription: {
      type: String,
      default: ''
    },
    inventoryWeapons: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    tacticalRounds: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    smartSnapMatrix: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    ngPlusTwists: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    climaxThresholdRound: {
      type: Number,
      default: 2
    },
    endings: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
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

module.exports =
  mongoose.models.CmsScenario || mongoose.model('CmsScenario', cmsScenarioSchema);
