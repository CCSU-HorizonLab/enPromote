const mongoose = require('mongoose');
let conversationSchema = new mongoose.Schema({
    userid: {
        type: String,
        required: true,
        index: true
    },
    sessionId: {
        type: String,
        default: function () {
            return `free_${this.userid || 'user'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        },
        index: true
    },
    title: {
        type: String,
        default: 'AI 自由对话'
    },
    status: {
        type: String,
        enum: ['active', 'archived'],
        default: 'active',
        index: true
    },
    character: {
        type: String,
        default: 'general'
    },
    scene: {
        type: String,
        default: 'general'
    },
    message: [{
        role: String,
        content: String,
        timestamp: Date
    }],
    useEnglish: {
        type: Boolean,
        default: false
    },
    engilsh: {
        type: Boolean,
        default: false
    },
    aiModelId: {
        type: String,
        default: ''
    },
    archivedAt: {
        type: Date,
        default: null
    },
    createTime: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});
conversationSchema.index({ userid: 1, status: 1, updatedAt: -1 });
const Conver = mongoose.model('conversation', conversationSchema);
module.exports = Conver;