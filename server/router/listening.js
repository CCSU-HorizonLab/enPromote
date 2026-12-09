
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const ListeningExerciseRecord = require('../modules/ListeningExerciseRecord');
const { generateAiText } = require('../services/aiGateway');

async function persistListeningExercise({ req, chapter, scene, difficulty, targetWords, aiModelId, listeningText, questions, isFallback }) {
  const userid = req.session?.userid;
  if (!userid || mongoose.connection.readyState !== 1) return null;
  try {
    const normalizedQuestions = Array.isArray(questions)
      ? questions.map((q) => ({
          question: String(q.question || ''),
          options: Array.isArray(q.options) ? q.options.map(String) : [],
          correctAnswer: Number.isInteger(q.correctAnswer) ? q.correctAnswer : (parseInt(q.correctAnswer, 10) || 0),
          explanation: String(q.explanation || '')
        }))
      : [];
    const doc = await ListeningExerciseRecord.create({
      userId: userid,
      chapter: chapter ? String(chapter).trim().toUpperCase() : 'A',
      scene: String(scene || ''),
      difficulty: String(difficulty || '中级'),
      targetWords: Array.isArray(targetWords) ? targetWords.map(String) : [],
      aiModelId: aiModelId || '',
      isFallback: Boolean(isFallback),
      listeningText: String(listeningText || ''),
      questions: normalizedQuestions,
      status: 'generated',
      totalCount: normalizedQuestions.length
    });
    return doc._id;
  } catch (err) {
    console.warn('保存听力练习记录失败:', err.message);
    return null;
  }
}

/**
 * 生成听力材料和问题
 * POST /api/listening/generate
 */
router.post('/generate', async (req, res) => {
  try {
    const {
      scene,          // 场景描述，如"机场入境"
      chapter = 'A',  // 关联章节
      targetWords,    // 目标词汇数组
      difficulty,     // 难度级别，如"初级"、"中级"、"高级"
      questionCount   // 问题数量，默认3个
    } = req.body;

    // 参数验证
    if (!scene || !targetWords || !Array.isArray(targetWords) || targetWords.length === 0) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数: scene 和 targetWords'
      });
    }

    const numQuestions = questionCount || 3;
    const difficultyLevel = difficulty || '中级';

    // 构建AI提示词
    const prompt = `你是一名专业的英语教育专家，擅长为ESL（英语作为第二语言）学习者创建听力练习材料。

当前场景：${scene}
目标词汇：${targetWords.join(', ')}
难度级别：${difficultyLevel}

请根据以上信息生成以下听力材料：

1. **听力材料文本**：
   - 创建一个${scene}场景的对话或短文
   - 内容长度在80-120词
   - 包含至少${Math.min(targetWords.length, 3)}个目标词汇
   - 语言自然流畅，符合${difficultyLevel}水平

2. **听力理解问题**：
   - 根据听力材料生成${numQuestions}道理解题
   - 每题包含4个选项（A, B, C, D）
   - 提供详细的答案解析

请严格按照以下JSON格式输出，不要有任何额外的解释或Markdown代码块标记：

{
  "listeningText": "听力材料文本",
  "questions": [
    {
      "question": "问题内容",
      "options": ["选项A", "选项B", "选项C", "选项D"],
      "correctAnswer": 0,
      "explanation": "答案解析"
    }
  ]
}`;

    // 统一通过 aiGateway 调用当前激活的 AI 模型
    const completion = await generateAiText({
      system: '你是一名专业的英语教育专家，擅长为ESL学习者创建听力练习材料。',
      prompt,
      temperature: 0.7,
      maxOutputTokens: 2000
    });

    // 解析AI返回的JSON
    let listeningContent;
    try {
      const aiResponse = completion.text;
      // 尝试从响应中提取JSON
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        listeningContent = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('无法从AI响应中提取有效的JSON');
      }
    } catch (error) {
      console.error('解析AI响应失败:', error);
      return res.status(500).json({
        success: false,
        message: '生成听力材料失败，请重试'
      });
    }

    // 验证返回的数据结构
    if (!listeningContent.listeningText || !listeningContent.questions || !Array.isArray(listeningContent.questions)) {
      return res.status(500).json({
        success: false,
        message: '生成的听力材料格式不正确'
      });
    }

    const exerciseId = await persistListeningExercise({
      req,
      chapter: req.body?.chapter || 'A',
      scene,
      difficulty: difficultyLevel,
      targetWords,
      aiModelId: completion.modelId || '',
      listeningText: listeningContent.listeningText,
      questions: listeningContent.questions,
      isFallback: false
    });

    // 返回生成的听力材料
    res.json({
      success: true,
      data: {
        listeningText: listeningContent.listeningText,
        questions: listeningContent.questions,
        targetWords: targetWords,
        difficulty: difficultyLevel,
        ...(exerciseId ? { exerciseId: String(exerciseId) } : {})
      }
    });

  } catch (error) {
    console.error('生成听力材料失败:', error);

    // 返回测试数据作为后备方案
    const testData = {
      listeningText: `Welcome to the airport. Please listen carefully to the following instructions. 
      All passengers must declare any prohibited items at customs. Items such as weapons, drugs, and certain food products are not allowed. 
      You must also declare any items that exceed the duty-free limit. 
      Our customs officers will inspect your luggage if necessary. 
      If you have any questions about the declaration process, please ask an officer for assistance. 
      Thank you for your cooperation.`,
      questions: [
        {
          question: "What items are prohibited at customs?",
          options: ["Weapons and drugs", "Books and clothes", "Electronics", "Medicine"],
          correctAnswer: 0,
          explanation: "Weapons, drugs, and certain food products are prohibited items that must be declared."
        },
        {
          question: "What should you do if you have questions?",
          options: ["Ask a fellow passenger", "Ask a customs officer", "Call the police", "Ignore them"],
          correctAnswer: 1,
          explanation: "If you have questions about the declaration process, you should ask a customs officer for assistance."
        },
        {
          question: "What will happen to your luggage?",
          options: ["It will be destroyed", "It will be inspected if necessary", "It will be returned", "It will be lost"],
          correctAnswer: 1,
          explanation: "Customs officers will inspect your luggage if necessary."
        }
      ]
    };

    const exerciseId = await persistListeningExercise({
      req,
      chapter: req.body?.chapter || 'A',
      scene: req.body?.scene || 'airport',
      difficulty: difficultyLevel,
      targetWords,
      aiModelId: 'fallback',
      listeningText: testData.listeningText,
      questions: testData.questions,
      isFallback: true
    });

    res.json({
      success: true,
      data: {
        listeningText: testData.listeningText,
        questions: testData.questions,
        targetWords: targetWords,
        difficulty: difficultyLevel,
        ...(exerciseId ? { exerciseId: String(exerciseId) } : {})
      }
    });
  }
});

/**
 * 提交听力作答结果
 * POST /api/listening/:id/submit
 */
router.post('/:id/submit', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ success: false, message: '请先登录' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: '无效的听力记录 ID' });
    }

    const doc = await ListeningExerciseRecord.findOne({ _id: req.params.id, userId: userid });
    if (!doc) {
      return res.status(404).json({ success: false, message: '听力练习记录不存在' });
    }

    const { answers = [], timeSpentSeconds = 0 } = req.body || {};
    let correctCount = 0;
    doc.questions.forEach((q, idx) => {
      const selected = Array.isArray(answers) && answers[idx] !== undefined ? Number(answers[idx]) : null;
      q.userSelected = Number.isInteger(selected) ? selected : null;
      q.isCorrect = q.userSelected !== null && q.userSelected === q.correctAnswer;
      if (q.isCorrect) correctCount += 1;
    });

    doc.totalCount = doc.questions.length;
    doc.correctCount = correctCount;
    doc.accuracy = doc.totalCount > 0 ? Math.round((correctCount / doc.totalCount) * 100) : 0;
    doc.timeSpentSeconds = Math.max(0, Number(timeSpentSeconds) || 0);
    doc.status = 'completed';
    doc.completedAt = new Date();
    await doc.save();

    res.json({
      success: true,
      data: doc
    });
  } catch (error) {
    console.error('提交听力作答失败:', error);
    res.status(500).json({ success: false, message: '提交听力作答失败' });
  }
});

/**
 * 查询用户的 AI 听力练习历史
 * GET /api/listening/history
 */
router.get('/history', async (req, res) => {
  try {
    const userid = req.session?.userid;
    if (!userid) {
      return res.status(401).json({ success: false, message: '请先登录' });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const filter = { userId: userid };
    if (req.query.chapter) {
      filter.chapter = String(req.query.chapter).trim().toUpperCase();
    }
    if (req.query.status && ['generated', 'completed'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [records, total] = await Promise.all([
      ListeningExerciseRecord.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ListeningExerciseRecord.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: {
        records,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1
        }
      }
    });
  } catch (error) {
    console.error('查询听力历史失败:', error);
    res.status(500).json({ success: false, message: '查询听力历史失败' });
  }
});

module.exports = router;
