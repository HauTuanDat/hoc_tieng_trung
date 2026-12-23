import { Platform } from 'react-native';
import {
  sendAiChatMessage,
  uploadPronunciationRecording,
} from './aiAndArenaApi';
import {
  ensureAuthHydrated,
  getCachedToken,
  getServerUrl,
} from './storageAndClient';

export interface FreeSpeechTranscriptResult {
  ok: boolean;
  transcript: string;
  status: string;
  message?: string;
}

export interface SentenceAiEvaluation {
  score10: number;
  score10Text: string;
  tier: 'excellent' | 'good' | 'improve';
  tierLabel: string;
  feedbackVi: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestedHanzi: string;
  suggestedPinyin?: string;
  suggestedVi: string;
  usedAiModel: boolean;
}

const HANZI_CHAR_RE = /[\u4e00-\u9fff]/;
const HANZI_TOKEN_RE = /[\u4e00-\u9fff]{1,8}/g;

function uploadToTranscribeEndpoint(
  url: string,
  token: string,
  recordingUri: string
): Promise<{ httpStatus: number; payload: any }> {
  const formData = new FormData();

  if (Platform.OS === 'web') {
    return (async () => {
      const blobResp = await fetch(recordingUri);
      const blob = await blobResp.blob();
      formData.append('recording', blob, 'speech.webm');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 22000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: formData,
          signal: controller.signal,
        });
        let payload: any = null;
        try {
          payload = await res.json();
        } catch {
          payload = null;
        }
        return { httpStatus: res.status, payload };
      } finally {
        clearTimeout(timer);
      }
    })();
  }

  const cleanUri = recordingUri.split('?')[0];
  const extMatch = cleanUri.match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.m4a';
  const mimeType =
    ext === '.wav'
      ? 'audio/wav'
      : ext === '.3gp'
        ? 'audio/3gpp'
        : ext === '.caf'
          ? 'audio/x-caf'
          : 'audio/mp4';

  formData.append('recording', {
    uri: recordingUri,
    name: `mobile-stt${ext}`,
    type: mimeType,
  } as any);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 22000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.onload = () => {
      let payload: any = null;
      if (xhr.responseText) {
        try {
          payload = JSON.parse(xhr.responseText);
        } catch {
          payload = null;
        }
      }
      resolve({ httpStatus: xhr.status, payload });
    };
    xhr.onerror = () =>
      reject(
        new Error(
          'Chưa gửi được âm thanh tới máy chủ. Vui lòng kiểm tra Wi-Fi.'
        )
      );
    xhr.ontimeout = () =>
      reject(new Error('Máy chủ nhận diện giọng nói phản hồi quá thời gian.'));

    xhr.send(formData);
  });
}

/**
 * Pure Mandarin Speech-to-Text for free conversation, roleplay, dictionary, and translation.
 * Uses `/api/mobile/speech/transcribe` (FunASR ONNX without fixed-phrase scoring cutoff),
 * and seamlessly falls back to extracting `preferredTranscript` on older server builds.
 */
export async function transcribeFreeChineseSpeech(
  recordingUri: string
): Promise<FreeSpeechTranscriptResult> {
  await ensureAuthHydrated();
  const token = getCachedToken();
  if (!token) {
    return {
      ok: false,
      transcript: '',
      status: 'unauthorized',
      message:
        'Bạn cần đăng nhập tài khoản đồng bộ để nhận diện giọng nói AI trên thiết bị.',
    };
  }

  const url = `${getServerUrl()}/api/mobile/speech/transcribe`;
  try {
    const { httpStatus, payload } = await uploadToTranscribeEndpoint(
      url,
      token,
      recordingUri
    );

    if (httpStatus >= 200 && httpStatus < 300 && payload) {
      const transcript = String(payload.transcript || '').trim();
      if (transcript.length > 0) {
        return {
          ok: true,
          transcript,
          status: payload.status || 'ok',
        };
      }
      return {
        ok: false,
        transcript: '',
        status: payload.status || 'no_speech',
        message:
          payload.message ||
          'Chưa nghe rõ câu tiếng Trung. Hãy giữ mic cách miệng 15–20 cm rồi nói lại nhé.',
      };
    }

    // Fallback for un-restarted legacy server binary without /speech/transcribe route:
    // extract FunASR preferredTranscript WITHOUT enforcing any totalScore >= 40 cutoff!
    if (httpStatus === 404 || httpStatus === 405) {
      const legacy = await uploadPronunciationRecording(
        '你好',
        'nǐ hǎo',
        recordingUri,
        'HSK 1',
        true
      );
      const transcript = (legacy.preferredTranscript || '').trim();
      if (transcript.length > 0) {
        return {
          ok: true,
          transcript,
          status: 'ok',
        };
      }
      return {
        ok: false,
        transcript: '',
        status: legacy.status || 'no_speech',
        message:
          legacy.message ||
          'Chưa nghe rõ câu tiếng Trung. Hãy nói rõ từng âm tiết hơn nhé.',
      };
    }

    return {
      ok: false,
      transcript: '',
      status: 'http_error',
      message: payload?.message || `Lỗi nhận diện giọng nói (${httpStatus}).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      transcript: '',
      status: 'network_error',
      message:
        err?.message ||
        'Chưa kết nối được bộ nhận diện giọng nói AI. Hãy kiểm tra Wi-Fi.',
    };
  }
}

function extractChecklistKeywords(checklist?: string): string[] {
  if (!checklist) return [];
  const rawMatches = checklist.match(HANZI_TOKEN_RE) || [];
  const cleaned = rawMatches
    .map((t) => t.replace(/\.+/g, '').trim())
    .filter((t) => t.length >= 1);
  return Array.from(new Set(cleaned));
}

function classifySentenceTier(score10: number): {
  tier: 'excellent' | 'good' | 'improve';
  tierLabel: string;
} {
  if (score10 >= 8.5) return { tier: 'excellent', tierLabel: 'Rất tốt' };
  if (score10 >= 6.0) return { tier: 'good', tierLabel: 'Khá' };
  return { tier: 'improve', tierLabel: 'Cần cải thiện' };
}

function buildLocalSentenceRubric(params: {
  userSentence: string;
  checklistHint?: string;
  sampleHanzi: string;
  sampleVi: string;
}): SentenceAiEvaluation {
  const cleanUser = (params.userSentence || '').trim();
  const userCjkChars = Array.from(cleanUser).filter((c) =>
    HANZI_CHAR_RE.test(c)
  );
  const sampleCjkChars = Array.from(params.sampleHanzi || '').filter((c) =>
    HANZI_CHAR_RE.test(c)
  );

  if (userCjkChars.length === 0) {
    return {
      score10: 2.0,
      score10Text: '2.0',
      tier: 'improve',
      tierLabel: 'Cần cải thiện',
      feedbackVi:
        'Câu trả lời chưa có chữ Hán. Bạn hãy viết hoặc nói câu bằng chữ Hán theo gợi ý từ khóa nhé!',
      matchedKeywords: [],
      missingKeywords: extractChecklistKeywords(params.checklistHint),
      suggestedHanzi: params.sampleHanzi,
      suggestedVi: params.sampleVi,
      usedAiModel: false,
    };
  }

  const keywords = extractChecklistKeywords(params.checklistHint);
  const matchedKeywords = keywords.filter((kw) => cleanUser.includes(kw));
  const missingKeywords = keywords.filter((kw) => !cleanUser.includes(kw));

  const sampleSet = new Set(sampleCjkChars);
  const overlapCount = userCjkChars.filter((ch) => sampleSet.has(ch)).length;
  const overlapRatio =
    sampleSet.size > 0
      ? Math.min(1, overlapCount / Math.max(3, Math.round(sampleSet.size * 0.65)))
      : 0.6;

  const hasKeywordBonus =
    keywords.length === 0
      ? 1
      : matchedKeywords.length > 0
        ? Math.min(1, 0.72 + 0.28 * (matchedKeywords.length / keywords.length))
        : 0.35;

  const lenFactor =
    userCjkChars.length >= 4
      ? 1
      : userCjkChars.length >= 2
        ? 0.72
        : 0.45;

  let rawScore =
    3.4 + 3.2 * hasKeywordBonus + 2.2 * overlapRatio + 1.1 * lenFactor;
  if (
    cleanUser.replace(/[，。！？、\s.!?]/g, '') ===
    (params.sampleHanzi || '').replace(/[，。！？、\s.!?]/g, '')
  ) {
    rawScore = 9.6;
  }
  const score10 = Math.round(Math.max(2.5, Math.min(9.8, rawScore)) * 10) / 10;
  const { tier, tierLabel } = classifySentenceTier(score10);

  let feedbackVi = '';
  if (score10 >= 8.5) {
    feedbackVi =
      matchedKeywords.length > 0
        ? `Câu trả lời đúng trọng tâm tình huống và vận dụng chuẩn từ khóa (${matchedKeywords.join(', ')})!`
        : 'Cấu trúc câu rõ ràng, tự nhiên và sát ngữ cảnh giao tiếp của bài học!';
  } else if (score10 >= 6.0) {
    feedbackVi =
      missingKeywords.length > 0
        ? `Ý câu đã hiểu được, bạn thử bổ sung từ khóa «${missingKeywords[0]}» để câu sát ngữ cảnh hơn nhé.`
        : 'Câu có ý đúng nhưng hơi ngắn; bạn tham khảo thêm mẫu câu đầy đủ bên dưới nhé.';
  } else {
    feedbackVi =
      keywords.length > 0
        ? `Câu còn thiếu cấu trúc/từ khóa trọng tâm (${keywords.join(' / ')}). Hãy xem mẫu gợi ý rồi viết lại câu hoàn chỉnh hơn.`
        : 'Câu chưa hoàn chỉnh ngữ pháp cho tình huống này. Hãy tham khảo mẫu gợi ý bên dưới nhé.';
  }

  return {
    score10,
    score10Text: score10.toFixed(1),
    tier,
    tierLabel,
    feedbackVi,
    matchedKeywords,
    missingKeywords,
    suggestedHanzi: params.sampleHanzi,
    suggestedVi: params.sampleVi,
    usedAiModel: false,
  };
}

function parseAiGradingReply(
  reply: string,
  fallback: SentenceAiEvaluation
): SentenceAiEvaluation | null {
  const clean = (reply || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return null;

  const scoreMatch = clean.match(
    /(?:ĐIỂM|DIEM|SCORE)\s*[:：]\s*(\d+(?:[.,]\d+)?)/i
  );
  const commentMatch = clean.match(
    /(?:NHẬN[_\s]*XÉT|NHAN[_\s]*XET)\s*[:：]\s*([^\n]+)/i
  );
  const zhMatch = clean.match(
    /(?:GỢI[_\s]*Ý[_\s]*ZH|GOI[_\s]*Y[_\s]*ZH|CÂU[_\s]*GỢI[_\s]*Ý)\s*[:：]\s*([^\n]+)/i
  );
  const pyMatch = clean.match(
    /(?:GỢI[_\s]*Ý[_\s]*PY|PINYIN)\s*[:：]\s*([^\n]+)/i
  );
  const viMatch = clean.match(
    /(?:GỢI[_\s]*Ý[_\s]*VI|NGHĨA)\s*[:：]\s*([^\n]+)/i
  );

  if (!scoreMatch && !commentMatch) return null;

  let parsedScore = fallback.score10;
  if (scoreMatch) {
    const n = parseFloat(scoreMatch[1].replace(',', '.'));
    if (Number.isFinite(n)) {
      const norm = n > 10 ? n / 10 : n;
      // Blend 65% LLM + 35% deterministic lexical rubric to prevent tiny-LLM hallucinated extremes
      parsedScore =
        Math.round(
          Math.max(1, Math.min(10, norm * 0.65 + fallback.score10 * 0.35)) * 10
        ) / 10;
    }
  }

  const { tier, tierLabel } = classifySentenceTier(parsedScore);
  const sugZh = (zhMatch?.[1] || '').trim();
  const validSugZh = HANZI_CHAR_RE.test(sugZh) ? sugZh : fallback.suggestedHanzi;

  return {
    score10: parsedScore,
    score10Text: parsedScore.toFixed(1),
    tier,
    tierLabel,
    feedbackVi: (commentMatch?.[1] || '').trim() || fallback.feedbackVi,
    matchedKeywords: fallback.matchedKeywords,
    missingKeywords: fallback.missingKeywords,
    suggestedHanzi: validSugZh,
    suggestedPinyin: (pyMatch?.[1] || '').trim() || undefined,
    suggestedVi: (viMatch?.[1] || '').trim() || fallback.suggestedVi,
    usedAiModel: true,
  };
}

/**
 * Grades a learner's free-form Chinese response on a /10 scale (Grammar + Vocabulary + Naturalness),
 * combining deterministic checklist verification with live Ollama AI tutor feedback (8.5s timeout).
 */
export async function evaluateLearnerChineseSentence(params: {
  userSentence: string;
  questionPrompt: string;
  checklistHint?: string;
  sampleHanzi: string;
  sampleVi: string;
  isOffline?: boolean;
}): Promise<SentenceAiEvaluation> {
  const baseline = buildLocalSentenceRubric(params);
  const hasCjk = HANZI_CHAR_RE.test(params.userSentence || '');
  if (!hasCjk || params.isOffline) {
    return baseline;
  }

  await ensureAuthHydrated();
  if (!getCachedToken()) {
    return baseline;
  }

  const gradingPrompt = [
    'Chấm ngắn gọn câu tiếng Trung của học viên theo thang điểm 10.',
    `Yêu cầu đề bài: ${params.questionPrompt}`,
    params.checklistHint ? `Từ khóa nên có: ${params.checklistHint}` : '',
    `Câu mẫu tham khảo: ${params.sampleHanzi} (${params.sampleVi})`,
    `Câu học viên viết: ${params.userSentence.trim()}`,
    'Bắt buộc trả lời ĐÚNG 5 dòng theo mẫu sau (không chào hỏi):',
    'ĐIỂM: <số từ 0 đến 10, ví dụ 8.5>',
    'NHẬN_XÉT: <1 câu tiếng Việt nhận xét ngữ pháp và cách dùng từ>',
    'GỢI_Ý_ZH: <1 câu tiếng Trung tự nhiên nhất>',
    'GỢI_Ý_PY: <Pinyin có dấu thanh>',
    'GỢI_Ý_VI: <Nghĩa tiếng Việt>',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const aiRes = await Promise.race([
      sendAiChatMessage(gradingPrompt, []),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 8500)),
    ]);
    if (aiRes && aiRes.status === 'ok' && aiRes.reply) {
      const parsed = parseAiGradingReply(aiRes.reply, baseline);
      if (parsed) return parsed;
    }
  } catch {
    // Seamless fallback to deterministic rubric when offline or LLM busy
  }

  return baseline;
}
