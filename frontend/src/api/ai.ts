import request from '@/utils/request';

interface ApiResponse<T = any> {
    data: {
        code: number;
        message: string;
        data: T;
    };
}

function getHistoryMessages(): Promise<ApiResponse> {
    return request.get('/aiApi/history_messages');
}

function restartConversation(): Promise<ApiResponse> {
    return request.post('/aiApi/restartConversation');
}

interface PracticeWord {
    id: string;
    word: string;
    chineseMeaning: string;
    phonetic: string;
    status: string;
    priority: number;
    reviewCounts: number;
}

interface PracticeWordsResponse {
    words: PracticeWord[];
    total: number;
}

function getPracticeWords(): Promise<ApiResponse<PracticeWordsResponse>> {
    return request.get('/aiApi/practice_words');
}

interface OralCoachFeedbackRequest {
    targetText: string;
    evaluation: unknown;
    mode?: string;
    useEnglish?: boolean;
    practiceWords?: string[];
    recordId?: string;
}

interface OralCoachFeedback {
    feedback: string;
    nextAction: 'retry' | 'next';
    retryText: string;
    nextPrompt: string;
    nextTargetText: string;
    aiModelId?: string;
}

function getOralCoachFeedback(data: OralCoachFeedbackRequest): Promise<ApiResponse<OralCoachFeedback>> {
    return request.post('/aiApi/oralCoachFeedback', data);
}

interface FreeChatSessionSummary {
    id: string;
    sessionId: string;
    title: string;
    character: string;
    scene: string;
    status: 'active' | 'archived';
    useEnglish: boolean;
    aiModelId?: string;
    messageCount: number;
    lastMessage: string;
    createdAt: string;
    updatedAt: string;
    archivedAt?: string | null;
}

function getFreeChatSessions(limit = 20): Promise<ApiResponse<{ sessions: FreeChatSessionSummary[] }>> {
    return request.get('/aiApi/freeChatSessions', { params: { limit } });
}

function getFreeChatSessionDetail(sessionId: string): Promise<ApiResponse> {
    return request.get(`/aiApi/freeChatSessions/${encodeURIComponent(sessionId)}`);
}

export {
    getHistoryMessages,
    restartConversation,
    getPracticeWords,
    getOralCoachFeedback,
    getFreeChatSessions,
    getFreeChatSessionDetail
};
export type { PracticeWord, PracticeWordsResponse, FreeChatSessionSummary };
