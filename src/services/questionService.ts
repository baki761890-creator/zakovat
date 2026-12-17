import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';
import { CURATED_ZAKOVAT_QUESTIONS } from '../constants/questionBank';
import {
  AppLanguage,
  Difficulty,
  FullQuestion,
  FullQuestionTranslation,
  QuestionAnswerItem,
  QuestionAnswerTranslation,
  QuestionItem,
  QuestionTextTranslation,
  RoomDifficulty,
} from '../types';

const LANG_KEYS: AppLanguage[] = ['uz', 'ru', 'en'];

export function splitQuestionTranslations(
  input?: Partial<Record<AppLanguage, FullQuestionTranslation>>
): {
  questionTranslations?: Partial<Record<AppLanguage, QuestionTextTranslation>>;
  answerTranslations?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>;
} {
  if (!input) return {};
  const questionTranslations: Partial<Record<AppLanguage, QuestionTextTranslation>> = {};
  const answerTranslations: Partial<Record<AppLanguage, QuestionAnswerTranslation>> = {};

  for (const lang of LANG_KEYS) {
    const entry = input[lang];
    if (!entry) continue;
    const qText = entry.questionText?.trim().slice(0, 1000) || '';
    const ans = entry.answer?.trim().slice(0, 200) || '';
    const exp = entry.explanation?.trim().slice(0, 1200) || '';
    const accepted = Array.isArray(entry.acceptedAnswers)
      ? entry.acceptedAnswers
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 20)
      : [];

    if (qText) {
      questionTranslations[lang] = { questionText: qText };
    }
    if (ans || exp || accepted.length > 0) {
      answerTranslations[lang] = {
        ...(ans ? { answer: ans } : {}),
        ...(accepted.length > 0 ? { acceptedAnswers: accepted } : {}),
        ...(exp ? { explanation: exp } : {}),
      };
    }
  }

  return {
    questionTranslations:
      Object.keys(questionTranslations).length > 0 ? questionTranslations : undefined,
    answerTranslations:
      Object.keys(answerTranslations).length > 0 ? answerTranslations : undefined,
  };
}

export function getLocalizedQuestionText(
  q: { questionText: string; translations?: Partial<Record<AppLanguage, QuestionTextTranslation>> },
  lang: AppLanguage
): string {
  const translated = q.translations?.[lang]?.questionText?.trim();
  return translated || q.questionText;
}

export function getLocalizedAnswerFields(
  ans: {
    answer: string;
    acceptedAnswers?: string[];
    explanation: string;
    translations?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>;
  },
  lang: AppLanguage
): {
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  isTranslated: boolean;
} {
  const tEntry = ans.translations?.[lang];
  const answer = tEntry?.answer?.trim() || ans.answer;
  const explanation = tEntry?.explanation?.trim() || ans.explanation;
  const acceptedAnswers =
    tEntry?.acceptedAnswers && tEntry.acceptedAnswers.length > 0
      ? tEntry.acceptedAnswers
      : ans.acceptedAnswers ?? [];
  const isTranslated = Boolean(
    tEntry?.answer?.trim() || tEntry?.explanation?.trim()
  );
  return { answer, acceptedAnswers, explanation, isTranslated };
}

export function collectAllAcceptedAnswers(ans: {
  answer: string;
  acceptedAnswers?: string[];
  translations?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>;
}): string[] {
  const items = new Set<string>();
  if (ans.answer) items.add(ans.answer);
  for (const a of ans.acceptedAnswers ?? []) {
    if (a) items.add(a);
  }
  if (ans.translations) {
    for (const lang of LANG_KEYS) {
      const tEntry = ans.translations[lang];
      if (!tEntry) continue;
      if (tEntry.answer) items.add(tEntry.answer);
      for (const a of tEntry.acceptedAnswers ?? []) {
        if (a) items.add(a);
      }
    }
  }
  return Array.from(items);
}

export async function listApprovedQuestions(maxLimit = 100): Promise<QuestionItem[]> {
  try {
    const q = query(
      collection(db, 'questions'),
      where('isApproved', '==', true),
      orderBy('createdAt', 'desc'),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QuestionItem);
  } catch {
    // Fallback if composite index is still building
    try {
      const q = query(
        collection(db, 'questions'),
        where('isApproved', '==', true),
        limit(maxLimit)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as QuestionItem);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'questions');
    }
  }
}

export async function listAllQuestionsAdmin(maxLimit = 250): Promise<QuestionItem[]> {
  try {
    const q = query(collection(db, 'questions'), orderBy('createdAt', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QuestionItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'questions');
  }
}

export async function getQuestionAnswer(questionId: string): Promise<QuestionAnswerItem | null> {
  try {
    const snap = await getDoc(doc(db, 'questionAnswers', questionId));
    return snap.exists() ? (snap.data() as QuestionAnswerItem) : null;
  } catch {
    return null;
  }
}

export async function createQuestion(params: {
  questionText: string;
  category: string;
  difficulty: Difficulty;
  answer: string;
  acceptedAnswers: string[];
  explanation: string;
  imageURL?: string;
  translations?: Partial<Record<AppLanguage, FullQuestionTranslation>>;
  createdBy: string;
  autoApprove: boolean;
}): Promise<string> {
  const questionRef = doc(collection(db, 'questions'));
  const questionId = questionRef.id;
  const batch = writeBatch(db);
  const { questionTranslations, answerTranslations } = splitQuestionTranslations(params.translations);

  const payload: Record<string, unknown> = {
    questionId,
    questionText: params.questionText.trim().slice(0, 1000),
    category: params.category.trim().slice(0, 64),
    difficulty: params.difficulty,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    isApproved: params.autoApprove,
    status: params.autoApprove ? 'approved' : 'pending',
    reportCount: 0,
  };
  if (params.imageURL && params.imageURL.trim()) {
    payload.imageURL = params.imageURL.trim().slice(0, 512);
  }
  if (questionTranslations) {
    payload.translations = questionTranslations;
  }

  const answerPayload: Record<string, unknown> = {
    questionId,
    answer: params.answer.trim().slice(0, 200),
    acceptedAnswers: params.acceptedAnswers
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 20),
    explanation: params.explanation.trim().slice(0, 1200),
    createdBy: params.createdBy,
    isApproved: params.autoApprove,
    createdAt: serverTimestamp(),
  };
  if (answerTranslations) {
    answerPayload.translations = answerTranslations;
  }

  batch.set(questionRef, payload);
  batch.set(doc(db, 'questionAnswers', questionId), answerPayload);

  try {
    await batch.commit();
    return questionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `questions/${questionId}`);
  }
}

export async function approveOrRejectQuestion(
  questionId: string,
  approve: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'questions', questionId), {
    isApproved: approve,
    status: approve ? 'approved' : 'rejected',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'questionAnswers', questionId), {
    isApproved: approve,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `questions/${questionId}`);
  }
}

export async function updateQuestionAdmin(
  questionId: string,
  updates: {
    questionText: string;
    category: string;
    difficulty: Difficulty;
    answer: string;
    acceptedAnswers: string[];
    explanation: string;
    isApproved: boolean;
    translations?: Partial<Record<AppLanguage, FullQuestionTranslation>>;
  }
): Promise<void> {
  const batch = writeBatch(db);
  const { questionTranslations, answerTranslations } = splitQuestionTranslations(updates.translations);

  const questionUpdate: Record<string, unknown> = {
    questionText: updates.questionText.trim().slice(0, 1000),
    category: updates.category.trim().slice(0, 64),
    difficulty: updates.difficulty,
    isApproved: updates.isApproved,
    status: updates.isApproved ? 'approved' : 'pending',
    updatedAt: serverTimestamp(),
  };
  if (questionTranslations) {
    questionUpdate.translations = questionTranslations;
  }

  const answerUpdate: Record<string, unknown> = {
    answer: updates.answer.trim().slice(0, 200),
    acceptedAnswers: updates.acceptedAnswers
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 20),
    explanation: updates.explanation.trim().slice(0, 1200),
    isApproved: updates.isApproved,
  };
  if (answerTranslations) {
    answerUpdate.translations = answerTranslations;
  }

  batch.update(doc(db, 'questions', questionId), questionUpdate);
  batch.update(doc(db, 'questionAnswers', questionId), answerUpdate);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `questions/${questionId}`);
  }
}

export async function deleteQuestionAdmin(questionId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'questions', questionId));
  batch.delete(doc(db, 'questionAnswers', questionId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `questions/${questionId}`);
  }
}

export async function seedStarterQuestionsAdmin(adminUid: string): Promise<number> {
  let count = 0;
  // Batch in chunks of 10 questions (20 writes per batch)
  for (let i = 0; i < CURATED_ZAKOVAT_QUESTIONS.length; i += 10) {
    const chunk = CURATED_ZAKOVAT_QUESTIONS.slice(i, i + 10);
    const batch = writeBatch(db);
    for (const q of chunk) {
      batch.set(doc(db, 'questions', q.questionId), {
        questionId: q.questionId,
        questionText: q.questionText,
        category: q.category,
        difficulty: q.difficulty,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        isApproved: true,
        status: 'approved',
        reportCount: 0,
      });
      batch.set(doc(db, 'questionAnswers', q.questionId), {
        questionId: q.questionId,
        answer: q.answer,
        acceptedAnswers: q.acceptedAnswers,
        explanation: q.explanation,
        createdBy: adminUid,
        isApproved: true,
        createdAt: serverTimestamp(),
      });
      count += 1;
    }
    await batch.commit();
  }
  return count;
}

export async function reportQuestion(
  reporterUid: string,
  questionId: string,
  reason: string,
  details: string
): Promise<void> {
  const reportRef = doc(collection(db, 'reports'));
  const reportId = reportRef.id;
  const batch = writeBatch(db);

  batch.set(reportRef, {
    reportId,
    reporterUid,
    targetType: 'question',
    targetId: questionId,
    reason: reason.trim().slice(0, 120),
    details: details.trim().slice(0, 600),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Only increment reportCount if question doc exists in Firestore
  const qSnap = await getDoc(doc(db, 'questions', questionId));
  if (qSnap.exists()) {
    batch.update(doc(db, 'questions', questionId), {
      reportCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

function mergeQuestionTranslations(
  qTrans?: Partial<Record<AppLanguage, QuestionTextTranslation>>,
  aTrans?: Partial<Record<AppLanguage, QuestionAnswerTranslation>>
): Partial<Record<AppLanguage, FullQuestionTranslation>> | undefined {
  if (!qTrans && !aTrans) return undefined;
  const merged: Partial<Record<AppLanguage, FullQuestionTranslation>> = {};
  for (const lang of LANG_KEYS) {
    const q = qTrans?.[lang];
    const a = aTrans?.[lang];
    if (q || a) {
      merged[lang] = {
        ...(q?.questionText ? { questionText: q.questionText } : {}),
        ...(a?.answer ? { answer: a.answer } : {}),
        ...(a?.acceptedAnswers ? { acceptedAnswers: a.acceptedAnswers } : {}),
        ...(a?.explanation ? { explanation: a.explanation } : {}),
      };
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export async function exportQuestionsAdmin(): Promise<FullQuestion[]> {
  const questions = await listAllQuestionsAdmin(250);
  const full: FullQuestion[] = [];
  for (const q of questions) {
    const ans = await getQuestionAnswer(q.questionId);
    const mergedTranslations = mergeQuestionTranslations(q.translations, ans?.translations);
    full.push({
      ...q,
      answer: ans?.answer ?? '',
      acceptedAnswers: ans?.acceptedAnswers ?? [],
      explanation: ans?.explanation ?? '',
      ...(mergedTranslations ? { translations: mergedTranslations } : {}),
    });
  }
  return full;
}

export async function importQuestionsAdmin(
  adminUid: string,
  items: Array<{
    questionText: string;
    category: string;
    difficulty: Difficulty;
    answer: string;
    acceptedAnswers?: string[];
    explanation?: string;
    translations?: Partial<Record<AppLanguage, FullQuestionTranslation>>;
  }>
): Promise<number> {
  let imported = 0;
  for (const item of items.slice(0, 50)) {
    if (!item.questionText || !item.answer) continue;
    await createQuestion({
      questionText: item.questionText,
      category: item.category || 'General Knowledge',
      difficulty: item.difficulty || 'medium',
      answer: item.answer,
      acceptedAnswers: item.acceptedAnswers || [item.answer.toLowerCase()],
      explanation: item.explanation || '',
      translations: item.translations,
      createdBy: adminUid,
      autoApprove: true,
    });
    imported += 1;
  }
  return imported;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function getGameQuestions(
  category: string,
  difficulty: RoomDifficulty,
  count: number
): Promise<FullQuestion[]> {
  const approved = await listApprovedQuestions(120);
  const filtered = approved.filter((q) => {
    const catOk = category === 'Mixed' || category === 'All' || q.category === category;
    const diffOk = difficulty === 'mixed' || q.difficulty === difficulty;
    return catOk && diffOk;
  });

  const shuffled = shuffleArray(filtered).slice(0, count);
  const result: FullQuestion[] = [];

  for (const q of shuffled) {
    const ans = await getQuestionAnswer(q.questionId);
    if (ans && ans.answer) {
      const mergedTranslations = mergeQuestionTranslations(q.translations, ans.translations);
      result.push({
        ...q,
        answer: ans.answer,
        acceptedAnswers: ans.acceptedAnswers,
        explanation: ans.explanation,
        ...(mergedTranslations ? { translations: mergedTranslations } : {}),
      });
    }
  }

  // Fallback supplementation from curated Firestore starter bank if fewer than count approved in DB
  if (result.length < count) {
    const existingIds = new Set(result.map((r) => r.questionId));
    let fallbackPool = CURATED_ZAKOVAT_QUESTIONS.filter((q) => {
      if (existingIds.has(q.questionId)) return false;
      const catOk = category === 'Mixed' || category === 'All' || q.category === category;
      const diffOk = difficulty === 'mixed' || q.difficulty === difficulty;
      return catOk && diffOk;
    });

    if (fallbackPool.length < count - result.length) {
      fallbackPool = CURATED_ZAKOVAT_QUESTIONS.filter((q) => !existingIds.has(q.questionId));
    }

    const needed = shuffleArray(fallbackPool).slice(0, count - result.length);
    for (const fq of needed) {
      result.push({
        questionId: fq.questionId,
        questionText: fq.questionText,
        category: fq.category,
        difficulty: fq.difficulty,
        createdBy: 'system',
        createdAt: null as unknown as QuestionItem['createdAt'],
        updatedAt: null as unknown as QuestionItem['updatedAt'],
        isApproved: true,
        status: 'approved',
        reportCount: 0,
        answer: fq.answer,
        acceptedAnswers: fq.acceptedAnswers,
        explanation: fq.explanation,
      });
    }
  }

  return result.slice(0, count);
}
