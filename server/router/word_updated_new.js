const express = require('express');
const router = express.Router();
const urlencodedParser = express.urlencoded({ extended: false });
const User = require('../modules/User');
const Word = require('../modules/Word');
const UserWord = require('../modules/UserWord');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { getWordFromApi } = require('./third_part/getword');
const { logger, logApiError, logUserAction, logDbError } = require('../utils/logger');
const http = require('http');
const { updateWordReviewStatus } = require('../utils/spacedRepetition');
const StudyRecordService = require('../modules/StudyRecordService');
const { generateAndSaveExample } = require('../ai/aliyunExampleGenerator_new');
const { getSceneWordBank, findSceneWord } = require('../config/sceneVocabularies');
const { ensureSceneWordDoc, buildFrontendWordPayload } = require('../utils/sceneWordSync');
const cmsContentService = require('../services/cmsContentService');
const MISSING_EXAMPLE_TEXT = '暂无例句';

function isUsableExample(example) {
  return Boolean(example && example.trim() && example.trim() !== MISSING_EXAMPLE_TEXT);
}

// 词汇库缓存
let vocabularyCache = null;
let vocabularyCacheTime = null;
const CACHE_DURATION = 30 * 60 * 1000; // 30分钟

/**
 * 从词汇库中获取单词释义
 * @param {string} word - 单词
 * @returns {string} 单词释义
 */
function getWordMeaningFromVocabulary(word) {
  try {
    const sceneMatch = findSceneWord(word);
    if (sceneMatch && sceneMatch.mean) {
      return sceneMatch.mean;
    }

    console.log(`[getWordMeaningFromVocabulary] 开始查找单词: ${word}`);

    // 如果缓存过期或不存在，重新加载词汇库
    if (!vocabularyCache || !vocabularyCacheTime || Date.now() - vocabularyCacheTime > CACHE_DURATION) {
      const vocabularyPath = path.join(__dirname, '..', 'word', 'CET-4.json');
      console.log(`[getWordMeaningFromVocabulary] 词汇库路径: ${vocabularyPath}`);
      console.log(`[getWordMeaningFromVocabulary] 文件是否存在: ${fs.existsSync(vocabularyPath)}`);

      if (fs.existsSync(vocabularyPath)) {
        vocabularyCache = JSON.parse(fs.readFileSync(vocabularyPath, 'utf-8'));
        vocabularyCacheTime = Date.now();
        console.log('[getWordMeaningFromVocabulary] 词汇库已加载到缓存');
        console.log(`[getWordMeaningFromVocabulary] 词汇库包含的字母: ${Object.keys(vocabularyCache).join(', ')}`);
      } else {
        console.error('[getWordMeaningFromVocabulary] 词汇库文件不存在:', vocabularyPath);
        return '';
      }
    }

    // 遍历所有字母分组查找单词
    const letters = Object.keys(vocabularyCache);
    console.log(`[getWordMeaningFromVocabulary] 开始遍历字母分组，共 ${letters.length} 个字母`);

    for (const letter of letters) {
      const words = vocabularyCache[letter];
      console.log(`[getWordMeaningFromVocabulary] 检查字母 ${letter}，共 ${words.length} 个单词`);

      const foundWord = words.find(w => w.word.toLowerCase() === word.toLowerCase());
      if (foundWord) {
        console.log(`[getWordMeaningFromVocabulary] 找到单词: ${foundWord.word}`);
        console.log(`[getWordMeaningFromVocabulary] 单词数据:`, foundWord);
        if (foundWord.mean) {
          console.log(`[getWordMeaningFromVocabulary] 找到释义: ${foundWord.mean}`);
          return foundWord.mean;
        } else {
          console.log(`[getWordMeaningFromVocabulary] 单词没有mean字段`);
        }
      }
    }

    console.log(`[getWordMeaningFromVocabulary] 未找到单词: ${word}`);
    return '';
  } catch (error) {
    console.error('[getWordMeaningFromVocabulary] 从词汇库获取词义失败:', error);
    return '';
  }
}

/**
 * 从词汇库中获取单词音标
 * @param {string} word - 单词
 * @returns {string} 单词音标
 */
function getPhoneticSymbolFromVocabulary(word) {
  try {
    const sceneMatch = findSceneWord(word);
    if (sceneMatch && sceneMatch.phonetic_symbol) {
      return sceneMatch.phonetic_symbol;
    }

    // 如果缓存过期或不存在，重新加载词汇库
    if (!vocabularyCache || !vocabularyCacheTime || Date.now() - vocabularyCacheTime > CACHE_DURATION) {
      const vocabularyPath = path.join(__dirname, '..', 'word', 'CET-4.json');
      if (fs.existsSync(vocabularyPath)) {
        vocabularyCache = JSON.parse(fs.readFileSync(vocabularyPath, 'utf-8'));
        vocabularyCacheTime = Date.now();
      } else {
        console.error('[getPhoneticSymbolFromVocabulary] 词汇库文件不存在:', vocabularyPath);
        return '';
      }
    }

    // 遍历所有字母分组查找单词
    const letters = Object.keys(vocabularyCache);
    for (const letter of letters) {
      const words = vocabularyCache[letter];
      const foundWord = words.find(w => w.word.toLowerCase() === word.toLowerCase());
      if (foundWord && foundWord.phonetic_symbol) {
        return foundWord.phonetic_symbol;
      }
    }

    return '';
  } catch (error) {
    console.error('[getPhoneticSymbolFromVocabulary] 从词汇库获取音标失败:', error);
    return '';
  }
}

// 更新用户单词状态
async function updateUserWordStatus(userId, wordId, status, isCorrect, sence = 'A', source = 'vocabulary') {
  try {
    // 查找用户是否已学习过该单词
    let userWord = await UserWord.findOne({
      userId: userId,
      wordId: wordId
    });

    if (!userWord) {
      // 首次学习该单词
      userWord = new UserWord({
        userId: userId,
        wordId: wordId,
        sence: sence || 'A',
        source: source || 'vocabulary',
        status: status || (isCorrect ? "learning" : "new"),
        reviewCounts: 1,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        nextReviewTime: new Date(Date.now() + 30), // 30秒后复习
        priority: isCorrect ? 1 : 0
      });
      await userWord.save();
    } else {
      // 使用遗忘算法更新单词状态
      const updatedData = updateWordReviewStatus(userWord.toObject(), status);

      // 更新数据库中的记录
      await UserWord.updateOne(
        { _id: userWord._id },
        {
          $set: {
            status: updatedData.status,
            reviewCounts: updatedData.reviewCounts,
            lastSeenAt: updatedData.lastSeenAt,
            nextReviewTime: updatedData.nextReviewTime,
            priority: updatedData.priority,
            ...(sence ? { sence } : {})
          }
        }
      );

      // 获取更新后的记录
      userWord = await UserWord.findById(userWord._id);
    }

    return userWord;
  } catch (error) {
    console.error('更新用户单词状态失败:', error);
    throw error;
  }
}

// 统一处理单条单词复习记录（供单个提交与关卡结束批量提交复用）
async function processSingleWordReview(userid, item = {}, defaults = {}) {
  const {
    wordId,
    word,
    newStatus,
    source = defaults.source,
    sence = defaults.sence,
    chapter = defaults.chapter
  } = item || {};
  let { isCorrect } = item || {};

  const submittedWord = typeof word === 'string' ? word.trim() : '';
  const submittedWordId = typeof wordId === 'string' ? wordId.trim() : wordId;
  const requestedChapter = (sence || chapter) ? String(sence || chapter).trim().toUpperCase() : '';
  const ALLOWED_WORD_SOURCES = new Set([
    'vocabulary',
    'spelling',
    'listening',
    'oral',
    'ai-speaking',
    'story',
    'avg_boss'
  ]);
  const validSource = ALLOWED_WORD_SOURCES.has(source) ? source : 'vocabulary';

  if (typeof isCorrect !== 'boolean' && newStatus) {
    isCorrect = ['know', 'mastered', 'learning'].includes(newStatus);
  }

  if ((!submittedWordId && !submittedWord) || typeof isCorrect !== 'boolean') {
    const err = new Error('参数不完整');
    err.statusCode = 400;
    throw err;
  }

  // 如果是直接传入单词字符串而不是wordId，需要先查找Word模型获取ID
  let actualWordId = submittedWordId || submittedWord;
  let resolvedWordDoc = null;
  if (typeof actualWordId === 'string' && !actualWordId.match(/^[0-9a-fA-F]{24}$/)) {
    const sceneMatch = findSceneWord(actualWordId, requestedChapter || null);
    if (sceneMatch) {
      resolvedWordDoc = await ensureSceneWordDoc(sceneMatch, sceneMatch.chapter);
      actualWordId = resolvedWordDoc._id.toString();
    } else {
      const wordDoc = await Word.findOne({ word: actualWordId });
      if (wordDoc) {
        resolvedWordDoc = wordDoc;
        actualWordId = wordDoc._id.toString();
      } else {
        // 如果找不到单词，创建一个新记录
        const newWord = new Word({
          word: actualWordId,
          chineseMeaning: '',
          chapter: requestedChapter || 'A',
          scenario: requestedChapter === 'A' ? 'hotel' : 'vocabulary'
        });
        await newWord.save();
        resolvedWordDoc = newWord;
        actualWordId = newWord._id.toString();
      }
    }
  } else if (actualWordId && !requestedChapter) {
    resolvedWordDoc = await Word.findById(actualWordId);
  }

  const resolvedSence = requestedChapter || resolvedWordDoc?.chapter || findSceneWord(submittedWord)?.chapter || 'A';

  // 确定状态
  let status = newStatus;
  if (!status) {
    status = isCorrect ? 'know' : 'unknown';
  }

  await updateUserWordStatus(userid, actualWordId, status, isCorrect, resolvedSence, validSource);

  return {
    wordId: String(actualWordId),
    word: submittedWord,
    isCorrect,
    status,
    sence: resolvedSence,
    source: validSource
  };
}

// 提交单词复习结果
router.post('/submitReview', async (req, res) => {
  try {
    const userid = req.session.userid;
    if (!userid) {
      return res.json({
        code: 401,
        message: '请先登录'
      });
    }

    const result = await processSingleWordReview(userid, req.body);

    logUserAction(req, 'SUBMIT_REVIEW', {
      userId: userid,
      wordId: result.wordId,
      word: result.word,
      isCorrect: result.isCorrect,
      status: result.status
    });

    res.json({
      code: 200,
      message: '提交成功'
    });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.json({
        code: 400,
        message: error.message || '参数不完整'
      });
    }
    logApiError(req, error, 500);
    res.status(500).json({
      code: 500,
      message: '提交复习结果失败',
      error: error.message
    });
  }
});

// 批量提交单词复习结果（关卡结束后一次性落库，减少频繁单条请求）
router.post('/submitBatchReview', async (req, res) => {
  try {
    const userid = req.session.userid;
    if (!userid) {
      return res.status(401).json({
        code: 401,
        message: '请先登录'
      });
    }

    const { items, source, sence, chapter } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        code: 400,
        message: '批量复习记录不能为空'
      });
    }
    if (items.length > 200) {
      return res.status(400).json({
        code: 400,
        message: '单次批量提交最多支持 200 条记录'
      });
    }

    const defaults = { source, sence, chapter };
    let processedCount = 0;
    const failures = [];

    for (let i = 0; i < items.length; i += 1) {
      const entry = items[i];
      try {
        await processSingleWordReview(userid, entry, defaults);
        processedCount += 1;
      } catch (itemError) {
        failures.push({
          index: i,
          word: entry?.word || entry?.wordId || '',
          message: itemError.message
        });
      }
    }

    if (processedCount === 0 && failures.length > 0) {
      return res.status(400).json({
        code: 400,
        message: failures[0].message || '批量提交参数无效',
        data: { total: items.length, processedCount: 0, failedCount: failures.length, failures }
      });
    }

    logUserAction(req, 'SUBMIT_BATCH_REVIEW', {
      userId: userid,
      total: items.length,
      processedCount,
      failedCount: failures.length,
      chapter: (sence || chapter || '').toString().toUpperCase(),
      source: source || 'vocabulary'
    });

    res.json({
      code: 200,
      message: failures.length > 0
        ? `批量提交完成（成功 ${processedCount}，失败 ${failures.length}）`
        : '批量提交成功',
      data: {
        total: items.length,
        processedCount,
        failedCount: failures.length,
        failures
      }
    });
  } catch (error) {
    logApiError(req, error, 500);
    res.status(500).json({
      code: 500,
      message: '批量提交复习结果失败',
      error: error.message
    });
  }
});

// 获取需要复习的单词
router.get('/getReviewWords', async (req, res) => {
  try {
    const userid = req.session.userid;
    if (!userid) {
      return res.json({
        code: 401,
        message: '请先登录'
      });
    }

    const requestedChapter = req.query.chapter ? String(req.query.chapter).trim().toUpperCase() : '';
    const sceneWordBank = requestedChapter ? await cmsContentService.getChapterWordsForLearning(requestedChapter) : null;

    // 获取今天需要复习的单词（nextReviewTime <= 当前时间）
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    let reviewWords = [];
    if (sceneWordBank) {
      const bankWordsLower = sceneWordBank.map(item => item.word.toLowerCase());
      const allowedWordDocs = await Word.find({
        $or: [
          { chapter: requestedChapter },
          { word: { $in: bankWordsLower } }
        ]
      });
      const allowedIds = allowedWordDocs.map(doc => doc._id.toString());

      // 优先提取今日到期的本场景单词（含模块 B 回流的高优先级单词）
      const dueSceneWords = await UserWord.find({
        userId: userid,
        sence: requestedChapter,
        wordId: { $in: allowedIds },
        nextReviewTime: { $lte: tomorrow }
      })
      .sort({ priority: -1, nextReviewTime: 1 })
      .limit(20);

      reviewWords = [...dueSceneWords];

      // 若到期单词不足，补充同场景已学/回流单词，保证第3关听力可立即练习本场景核心词
      if (reviewWords.length < 20) {
        const pickedIds = reviewWords.map(item => item._id);
        const extraSceneWords = await UserWord.find({
          userId: userid,
          sence: requestedChapter,
          wordId: { $in: allowedIds },
          _id: { $nin: pickedIds }
        })
        .sort({ priority: -1, lastSeenAt: -1 })
        .limit(20 - reviewWords.length);
        reviewWords = [...reviewWords, ...extraSceneWords];
      }
    } else {
      const baseQuery = {
        userId: userid,
        nextReviewTime: {
          $lte: tomorrow
        }
      };
      if (requestedChapter) {
        baseQuery.sence = requestedChapter;
      }
      // 查询需要复习的单词
      reviewWords = await UserWord.find(baseQuery)
      .sort({ nextReviewTime: 1 })
      .limit(20); // 限制每次复习的单词数量
    }

    // 获取单词详细信息
    const wordIds = reviewWords.map(item => item.wordId);
    const words = await Word.find({ _id: { $in: wordIds } });

    // 创建单词ID到单词对象的映射
    const wordMap = {};
    words.forEach(word => {
      wordMap[word._id.toString()] = word;
    });

    // 格式化返回数据
    const formattedWords = await Promise.all(reviewWords.map(async (item) => {
      const word = wordMap[item.wordId];

      // 获取释义 - 优先从词汇库获取
      let meaning = word ? word.chineseMeaning : '';
      console.log(`[getReviewWords] 处理单词: ${word ? word.word : item.wordId}`);
      console.log(`[getReviewWords] 数据库中的chineseMeaning: "${meaning}"`);
      console.log(`[getReviewWords] word对象存在: ${!!word}`);
      if (word) {
        console.log(`[getReviewWords] word.word: ${word.word}`);
        console.log(`[getReviewWords] word.chineseMeaning: ${word.chineseMeaning}`);
      }

      // 如果数据库中没有词义，尝试从词汇库获取
      if (!meaning && word && word.word) {
        console.log(`[getReviewWords] 数据库中没有词义，尝试从词汇库获取...`);
        meaning = getWordMeaningFromVocabulary(word.word);
        console.log(`[getReviewWords] 从词汇库获取词义: ${word.word} -> "${meaning}"`);

        // 如果从词汇库获取到词义，保存到数据库
        if (meaning) {
          console.log(`[getReviewWords] 成功从词汇库获取到词义，准备保存到数据库...`);
          word.chineseMeaning = meaning;
          try {
            await word.save();
            console.log(`[getReviewWords] 词义已保存到数据库: ${word.word}`);
          } catch (error) {
            console.error(`[getReviewWords] 保存词义到数据库失败:`, error);
          }
        } else {
          console.log(`[getReviewWords] 词汇库中也没有找到词义: ${word.word}`);
        }
      }

      console.log(`[getReviewWords] 检查word.meanings...`);
      if (word && !meaning && word.meanings && word.meanings.length > 0) {
        console.log(`[getReviewWords] word.meanings存在，长度: ${word.meanings.length}`);
        const firstMeaning = word.meanings[0];
        console.log(`[getReviewWords] firstMeaning:`, firstMeaning);
        if (firstMeaning.definitions && firstMeaning.definitions.length > 0) {
          meaning = firstMeaning.definitions[0].definition || '';
          console.log(`[getReviewWords] 从meanings获取释义: "${meaning}"`);
        }
      } else {
        console.log(`[getReviewWords] word.meanings不存在或为空`);
      }

      console.log(`[getReviewWords] 最终获取的词义: "${meaning}"`);

      // 获取音标信息
      let phonetic_symbol = '';
      if (word && word.phonetics && word.phonetics.length > 0) {
        phonetic_symbol = word.phonetics[0].text || '';
        console.log(`[getReviewWords] 从数据库获取音标: ${word.word} -> ${phonetic_symbol}`);
      }

      // 如果数据库中没有音标，尝试从词汇库获取
      if (!phonetic_symbol && word && word.word) {
        phonetic_symbol = getPhoneticSymbolFromVocabulary(word.word);
        console.log(`[getReviewWords] 从词汇库获取音标: ${word.word} -> ${phonetic_symbol}`);
      }

      console.log(`[getReviewWords] 最终获取的音标: "${phonetic_symbol}"`);

      // 获取例句信息（优先复用精选场景词库里的自然例句与语义角色）
      const catalogMeta = word && word.word
        ? findSceneWord(word.word, requestedChapter || null)
        : null;
      let example = '';
      if (word && word.meanings && word.meanings.length > 0 &&
          word.meanings[0].definitions && word.meanings[0].definitions.length > 0) {
        example = word.meanings[0].definitions[0].example || '';
      }

      if (!isUsableExample(example) && catalogMeta?.example) {
        example = catalogMeta.example;
      }

      if (!isUsableExample(example) && word) {
        try {
          console.log(`[getReviewWords] 单词 ${word.word} 缺少例句，尝试自动生成...`);
          example = await generateAndSaveExample(item.wordId);
          console.log(`[getReviewWords] 自动生成例句结果: ${example ? '成功' : '失败'}, 内容: ${example}`);
        } catch (error) {
          console.error(`[getReviewWords] 自动生成例句失败: ${word.word}`, error);
          example = '';
        }
      }

      return {
        id: item._id,
        wordId: item.wordId,
        word: word ? word.word : item.wordId,
        meaning: meaning,
        mean: meaning,
        definition: meaning,
        phonetic_symbol: phonetic_symbol,
        example: example || MISSING_EXAMPLE_TEXT,
        combatRole: catalogMeta?.combatRole || 'domain_chunk',
        chapter: catalogMeta?.chapter || requestedChapter || '',
        scenario: catalogMeta?.scenario || '',
        priority: item.priority,
        status: item.status,
        reviewCounts: item.reviewCounts,
        lastSeenAt: item.lastSeenAt,
        nextReviewTime: item.nextReviewTime
      };
    }));

    // 若场景复习池仍不足（如首次体验第3关），从精选场景词库自动水合补足
    if (sceneWordBank && formattedWords.length < 12) {
      const existingWordSet = new Set(formattedWords.map(item => String(item.word || '').toLowerCase()));
      for (const sceneItem of sceneWordBank) {
        if (formattedWords.length >= 20) break;
        if (existingWordSet.has(sceneItem.word.toLowerCase())) continue;
        const wordDoc = await ensureSceneWordDoc(sceneItem, requestedChapter);
        if (wordDoc) {
          formattedWords.push(buildFrontendWordPayload(wordDoc, sceneItem));
          existingWordSet.add(wordDoc.word.toLowerCase());
        }
      }
    }

    logUserAction(req, 'GET_REVIEW_WORDS', { userId: userid, count: formattedWords.length, chapter: requestedChapter || 'all' });

    // 记录返回给前端的数据
    console.log('返回给前端的复习单词数据:', formattedWords.map(w => ({
      word: w.word,
      meaning: w.meaning,
      phonetic_symbol: w.phonetic_symbol,
      example: w.example
    })));

    res.json({
      code: 200,
      data: {
        words: formattedWords,
        count: formattedWords.length
      }
    });
  } catch (error) {
    logApiError(req, error, 500);
    res.status(500).json({
      code: 500,
      message: '获取复习单词失败',
      error: error.message
    });
  }
});

// 生成单词例句
router.post('/generateExample', async (req, res) => {
  try {
    const { wordId } = req.body;
    if (!wordId) {
      return res.json({
        code: 400,
        message: '请提供单词ID'
      });
    }

    // 查找单词
    const word = await Word.findById(wordId);
    if (!word) {
      return res.json({
        code: 404,
        message: '单词不存在'
      });
    }

    // 检查是否已有例句
    let example = '';
    if (word.meanings && word.meanings.length > 0 && 
        word.meanings[0].definitions && word.meanings[0].definitions.length > 0) {
      example = word.meanings[0].definitions[0].example || '';
    }

    // 如果没有例句，使用AI生成并保存
    if (!isUsableExample(example)) {
      try {
        console.log(`[generateExample] 开始为单词 ${word.word} (ID: ${wordId}) 生成例句...`);
        example = await generateAndSaveExample(wordId);
        console.log(`[generateExample] 例句生成结果: ${example ? '成功' : '失败'}, 内容: ${example}`);
      } catch (error) {
        console.error('[generateExample] 生成例句失败:', error);
        return res.json({
          code: 500,
          message: '生成例句失败',
          error: error.message
        });
      }
    }

    res.json({
      code: 200,
      data: {
        wordId: wordId,
        word: word.word,
        example: example || MISSING_EXAMPLE_TEXT
      }
    });
  } catch (error) {
    logApiError(req, error, 500);
    res.status(500).json({
      code: 500,
      message: '生成例句失败',
      error: error.message
    });
  }
});

// 获取单词进度
router.get('/getWordProgress', async (req, res) => {
  try {
    const userid = req.session.userid;
    if (!userid) {
      return res.json({
        code: 401,
        message: '请先登录'
      });
    }

    const user = await User.findById(userid);
    if (!user) {
      return res.json({
        code: 404,
        message: '用户不存在'
      });
    }

    logUserAction(req, 'GET_WORD_PROGRESS', { userId: userid });

    res.json({
      code: 200,
      data: user.cet4.position
    });
  } catch (error) {
    logApiError(req, error, 500);
    res.json({
      code: 500,
      message: '获取学习进度失败'
    });
  }
});

// 获取单词列表
router.get('/getWordList', async (req, res) => {
  try {
    // 支持章节参数，优先使用章节参数
    const { chapter } = req.query; // 新增：章节参数 A, B, C...
    let letter = req.query.chapter;
    let index = req.query.index;

    const requestedChapter = chapter ? String(chapter).trim().toUpperCase() : '';
    const sceneWordBank = requestedChapter ? await cmsContentService.getChapterWordsForLearning(requestedChapter) : null;

    if (sceneWordBank) {
      const planStudyWord = 20;
      const rawStartIdx = index ? parseInt(index, 10) || 0 : 0;
      const startIdx = rawStartIdx >= sceneWordBank.length ? 0 : Math.max(0, rawStartIdx);
      const endIdx = Math.min(startIdx + planStudyWord, sceneWordBank.length);

      const wordsToReturn = await Promise.all(
        sceneWordBank.slice(startIdx, endIdx).map(async (sceneItem) => {
          const wordDoc = await ensureSceneWordDoc(sceneItem, requestedChapter);
          return buildFrontendWordPayload(wordDoc, sceneItem);
        })
      );

      console.log(`返回精选场景词库 (章节=${requestedChapter}): ${wordsToReturn.length}个单词`);

      return res.json({
        code: 200,
        data: {
          words: wordsToReturn,
          wordListLen: wordsToReturn.length,
          total: sceneWordBank.length,
          currentIndex: startIdx,
          hasMore: endIdx < sceneWordBank.length,
          chapter: requestedChapter,
          mode: 'scene'
        }
      });
    }

    console.log(`请求获取单词列表: 章节=${chapter}, 字母=${letter}, 索引=${index}`);
    console.log(`用户ID: ${req.session.userid}`);

    let vocabularyPath;
    let vocabulary;

    vocabularyPath = path.join(__dirname, '..', 'word', 'CET-4.json');
    console.log(vocabularyPath)
    if (!fs.existsSync(vocabularyPath)) {
      return res.json({
        code: 404,
        message: `章节 ${chapter} 的词汇表文件不存在`
      });
    }
    vocabulary = JSON.parse(fs.readFileSync(vocabularyPath, 'utf-8'));
    // 章节文件直接包含单词数组，不需要字母索引
    const wordList = vocabulary[letter];


    // 确定返回的单词范围
    const user = await User.findOne({ _id: req.session.userid });
    // const planStudyWord = user?.planStudyWords || 30;
    const planStudyWord = 20;
    console.log(`planStudyWord=${planStudyWord}`);

    const startIdx = index ? parseInt(index) : 0;
    const endIdx = Math.min(startIdx + planStudyWord, wordList.length);

    // 更新用户学习进度，无论是章节模式还是字母模式
    if (startIdx >= wordList.length) {
      // 如果当前章节的单词已学完，切换到下一章节或重置
      if (chapter) {
        // 章节模式：尝试切换到下一章节
        const chapters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];
        const currentChapterIndex = chapters.indexOf(chapter);

        if (currentChapterIndex !== -1 && currentChapterIndex < chapters.length - 1) {
          // 切换到下一章节
          const nextChapter = chapters[currentChapterIndex + 1];
          const userid = req.session.userid;
          const user = await User.findById(userid);
          user.cet4.position = `${nextChapter}:0`;
          await user.save();
          console.log(`章节${chapter}学习完成，切换到章节${nextChapter}`);
        }
      } else {
        // 字母模式：切换到下一个字母
        letter = String.fromCharCode(letter.charCodeAt(0) + 1);
        index = 0;
        const userid = req.session.userid;
        const user = await User.findById(userid);
        user.cet4.position = `${letter}:${index}`;
        await user.save();
      }
    }

    // 提取要返回的单词列表，并添加数据库中的ID
    const wordsToReturn = await Promise.all(
      wordList.slice(startIdx, endIdx).map(async (wordItem) => {
        const wordText = typeof wordItem === 'string' ? wordItem : wordItem.word;
        // 从数据库中查找单词，获取ID
        let wordDoc = await Word.findOne({ word: wordText });
        if (!wordDoc) {
          // 如果数据库中没有找到，创建一个新单词记录
          wordDoc = new Word({
            word: wordText,
            chapter: letter,
            scenario: 'vocabulary'
          });
          await wordDoc.save();
          console.log(`创建新单词记录: ${wordText}`);
        }
        return {
          word: wordText,
          _id: wordDoc._id.toString(),
          ...(typeof wordItem === 'object' ? wordItem : {})
        };
      })
    );

    console.log(`返回单词列表 (章节=${chapter || '字母模式'}): ${wordsToReturn.length}个单词`);

    return res.json({
      code: 200,
      data: {
        words: wordsToReturn,
        wordListLen: wordsToReturn.length,
        total: wordList.length,
        currentIndex: startIdx,
        hasMore: endIdx < wordList.length,
        chapter: chapter || null, // 返回章节信息
        mode: chapter ? 'chapter' : 'letter' // 返回模式信息
      }
    });
  } catch (error) {
    console.log(error);
    res.json({
      code: 500,
      message: '获取单词列表失败',
      error: error.message
    });
  }
});

// 更新单词进度
router.post('/updateWordProgress', async (req, res) => {
  try {
    const studyWords = req.body.studyWords || 0;
    const skipStudyRecord = req.body.skipStudyRecord === true;
    const userid = req.session.userid;

    if (!userid) {
      return res.json({
        code: 401,
        message: '请先登录'
      });
    }

    // 更新用户学习进度
    const user = await User.findById(userid);
    if (!user) {
      return res.json({
        code: 404,
        message: '用户不存在'
      });
    }

    // 更新CET-4词汇表位置
    if (studyWords > 0) {
      const currentPosition = user.cet4.position || 'A:0';
      const parts = currentPosition.split(':');
      const chapter = parts[0];
      let index = parseInt(parts[1]) || 0;

      // 增加索引
      index += studyWords;

      // 更新位置
      user.cet4.position = `${chapter}:${index}`;
      user.cet4.lastStudyTime = new Date();
    }

    // 更新今日学习单词数
    if (studyWords > 0) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // 检查今天是否已经有学习记录
      const todayStr = today.toISOString().split('T')[0];
      let foundToday = false;

      for (let i = 0; i < user.studyHistory.length; i++) {
        const recordDate = new Date(user.studyHistory[i].date);
        const recordDateStr = recordDate.toISOString().split('T')[0];

        if (recordDateStr === todayStr) {
          user.studyHistory[i].words += studyWords;
          foundToday = true;
          break;
        }
      }

      // 如果今天没有记录，添加新记录
      if (!foundToday) {
        user.studyHistory.push({
          date: today,
          words: studyWords
        });
      }

      // 更新连续学习天数
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];

      let hasYesterdayRecord = false;
      for (let i = 0; i < user.studyHistory.length; i++) {
        const recordDate = new Date(user.studyHistory[i].date);
        const recordDateStr = recordDate.toISOString().split('T')[0];

        if (recordDateStr === yesterdayStr) {
          hasYesterdayRecord = true;
          break;
        }
      }

      // 如果昨天有记录，连续天数+1
      if (hasYesterdayRecord) {
        user.streakDays = (user.streakDays || 0) + 1;
      } else {
        // 否则重置为1
        user.streakDays = 1;
      }

      // 更新总学习单词数
      user.totalWords = (user.totalWords || 0) + studyWords;
    }

    await user.save();

    // 兼容旧调用：如果调用方没有单独记录真实学习会话，才使用估算值兜底。
    if (!skipStudyRecord && studyWords > 0) {
      try {
        await StudyRecordService.recordStudyActivity(userid, 'vocabulary', {
          studyTime: Math.ceil(studyWords / 2), // 估算学习时间：每2个单词1分钟
          newWords: studyWords,
          reviewWords: 0,
          wordsCount: studyWords,
          accuracy: 0, // 兜底记录不代表真实辨认准确率
          startTime: new Date(Date.now() - Math.ceil(studyWords / 2) * 60 * 1000), // 估算开始时间
          endTime: new Date()
        });
      } catch (recordError) {
        logger.error('记录学习活动失败:', recordError);
        // 不影响主流程，继续返回成功
      }
    }

    logUserAction(req, 'UPDATE_WORD_PROGRESS', {
      userId: userid,
      studyWords
    });

    res.json({
      code: 200,
      message: '更新学习进度成功',
      data: {
        todayWords: studyWords,
        totalWords: user.totalWords,
        streakDays: user.streakDays
      }
    });
  } catch (error) {
    logApiError(req, error, 500);
    res.json({
      code: 500,
      message: '更新学习进度失败',
      error: error.message
    });
  }
});

// 获取单词或例句发音（有道词典原音 API，零 LLM Token 消耗）
router.get('/getWordAudio', async (req, res) => {
  const word = req.query.word;
  if (!word || !String(word).trim()) {
    return res.json({ code: 400, message: '请输入单词' });
  }
  try {
    const voiceType = 2; // 美式发音
    const encodedAudio = encodeURIComponent(String(word).trim());
    const youDaoUrl = `http://dict.youdao.com/dictvoice?audio=${encodedAudio}&type=${voiceType}`;
    res.json({
      code: 200,
      data: youDaoUrl
    });
  } catch (err) {
    console.error('API错误:', err.message);
    res.status(500).json({
      code: 500,
      message: '获取单词信息失败',
      error: err.message,
      suggestion: '请检查网络连接或代理设置'
    });
  }
});

module.exports = router;
