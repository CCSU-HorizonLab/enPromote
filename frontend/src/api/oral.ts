
import request from '../utils/request';
import { blobToPCM16kMono } from '../utils/audioPcm';

/**
 * 口语评测接口
 */
export interface OralEvaluationRequest {
  audio: Blob;
  text: string;
  category?: 'word' | 'sentence' | 'paragraph' | 'free';
  level?: 'primary' | 'junior' | 'senior' | 'college';
  chapter?: string;
  practiceMode?: 'word' | 'sentence' | 'paragraph' | 'free' | 'coach_retry';
  source?: 'oral_page' | 'review_ai_chat' | 'avg_speak' | 'batch';
  parentRecordId?: string;
}

/**
 * 评测维度
 */
export interface EvaluationDimensions {
  accuracy: number;    // 发音准确度
  fluency: number;     // 流利度
  integrity: number;    // 完整度
  pronunciation: number; // 发音
  speed?: number;      // 语速
  intonation?: number; // 声调/语调
}

/**
 * 评测建议
 */
export interface EvaluationAdvice {
  overall: string;
  accuracy: string;
  fluency: string;
  integrity: string;
  pronunciation: string;
  speed?: string;
  intonation?: string;
}

/**
 * 评测结果
 */
export interface OralEvaluationResult {
  recordId?: string;
  overallScore: number;
  dimensions: EvaluationDimensions;
  details: {
    words: Array<{
      text: string;
      score: number;
      timeLen: number;
      phonemes?: Array<{
        text: string;
        score: number;
      }>;
    }>;
    phonemes: Array<{
      text: string;
      score: number;
    }>;
  };
  advice: EvaluationAdvice;
}

/**
 * API响应
 */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export type EvaluationCategory = 'word' | 'sentence' | 'paragraph' | 'free';
export type EvaluationLevel = 'primary' | 'junior' | 'senior' | 'college';

/**
 * 单次口语评测
 */
export const evaluatePronunciation = async (
  params: OralEvaluationRequest
): Promise<ApiResponse<OralEvaluationResult>> => {
  // 检查音频是否已经是 PCM 格式
  let pcmAudio = params.audio;

  // 只有当音频不是 PCM 格式时才进行转换
  // 录音时已经生成了正确的 PCM 格式音频 (audio/l16)
  const audioName = params.audio instanceof File ? params.audio.name : '';
  if (params.audio.type !== 'audio/l16' && !audioName.endsWith('.pcm')) {
    // MediaRecorder 输出往往不是 raw PCM，而讯飞后端配置 aue=raw，
    // 所以这里先转成 16kHz/16-bit/mono 的 Int16 little-endian bytes。
    pcmAudio = await blobToPCM16kMono(params.audio);
  }

  const formData = new FormData();
  formData.append('audio', pcmAudio, 'recording.pcm');
  formData.append('text', params.text);
  if (params.category) {
    formData.append('category', params.category);
  }
  if (params.level) {
    formData.append('level', params.level);
  }
  if (params.chapter) {
    formData.append('chapter', params.chapter);
  }
  if (params.practiceMode) {
    formData.append('practiceMode', params.practiceMode);
  }
  if (params.source) {
    formData.append('source', params.source);
  }
  if (params.parentRecordId) {
    formData.append('parentRecordId', params.parentRecordId);
  }

  const response = await request.post<ApiResponse<OralEvaluationResult>>('/oral/evaluate', formData);
  return response.data;
};

/**
 * 批量口语评测
 */
export const batchEvaluatePronunciation = async (
  params: {
    audio: Blob;
    texts: string[];
    category?: EvaluationCategory;
    level?: EvaluationLevel;
    chapter?: string;
    practiceMode?: EvaluationCategory | 'coach_retry';
    source?: 'oral_page' | 'review_ai_chat' | 'avg_speak' | 'batch';
    parentRecordId?: string;
  }
): Promise<ApiResponse<OralEvaluationResult[]>> => {
  const pcmAudio = params.audio.type === 'audio/l16'
    ? params.audio
    : await blobToPCM16kMono(params.audio);

  const formData = new FormData();
  formData.append('audio', pcmAudio, 'recording.pcm');
  formData.append('texts', JSON.stringify(params.texts));
  if (params.category) {
    formData.append('category', params.category);
  }
  if (params.level) {
    formData.append('level', params.level);
  }
  if (params.chapter) {
    formData.append('chapter', params.chapter);
  }
  if (params.practiceMode) {
    formData.append('practiceMode', params.practiceMode);
  }
  if (params.source) {
    formData.append('source', params.source);
  }
  if (params.parentRecordId) {
    formData.append('parentRecordId', params.parentRecordId);
  }

  const response = await request.post<ApiResponse<OralEvaluationResult[]>>('/oral/batch-evaluate', formData);
  return response.data;
};

export interface OralPracticeHistoryItem {
  _id: string;
  chapter?: string;
  practiceMode: string;
  evalLevel: string;
  source: string;
  targetText: string;
  overallScore: number;
  dimensions: EvaluationDimensions;
  weakWords: Array<{ text: string; score: number }>;
  advice?: EvaluationAdvice | null;
  coachFeedback?: {
    generated: boolean;
    useEnglish: boolean;
    feedback: string;
    nextAction: 'retry' | 'next' | '';
    retryText: string;
    nextPrompt: string;
    nextTargetText: string;
    aiModelId?: string;
    generatedAt?: string | null;
  };
  createdAt: string;
}

export interface OralHistoryResponse {
  success: boolean;
  data: {
    records: OralPracticeHistoryItem[];
    stats: {
      totalCount: number;
      avgScore: number;
      recentWeakWords: Array<{ text: string; count: number; latestScore: number }>;
    };
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

/**
 * 获取用户口语评测与 AI 教练历史记录
 */
export const getOralHistory = async (params?: {
  page?: number;
  limit?: number;
  practiceMode?: string;
  source?: string;
}): Promise<OralHistoryResponse> => {
  const response = await request.get<OralHistoryResponse>('/oral/history', { params });
  return response.data;
};

/**
 * 获取单条口语评测详情（含逐词/音素打分与教练反馈）
 */
export const getOralHistoryDetail = async (id: string) => {
  const response = await request.get(`/oral/history/${encodeURIComponent(id)}`);
  return response.data;
};

/**
 * 获取评测配置
 */
export const getEvaluationConfig = async (): Promise<
  ApiResponse<{
    categories: Record<string, string>;
    levels: Record<string, string>;
  }>
> => {
  const response = await request.get<
    ApiResponse<{
      categories: Record<string, string>;
      levels: Record<string, string>;
    }>
  >('/oral/config');
  return response.data;
};
