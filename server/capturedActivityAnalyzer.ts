import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import { AiGenerationError } from './aiReportGenerator.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

export interface CapturedActivityPromptItem {
  providerId: string;
  sourceType: string;
  capturePhase: string;
  sourceTitle: string;
  capturedAtIso: string;
  metadataSummary?: string;
  content: string;
}

export interface AnalyzeCapturedActivityInput {
  studentName: string;
  subject: 'Mathematics' | 'Technology';
  topic: string;
  sessionDate: string;
  durationMinutes?: number;
  activities: CapturedActivityPromptItem[];
}

export interface GeneratedLessonDraftFromCapture {
  topicsCovered: string;
  conceptsExplained: string;
  activitiesPerformed: string;
  examplesAndExercisesCompleted: string;
  studentContributionsAndResponses: string;
  evidenceOfUnderstanding: string;
  areasRequiringFurtherAttention: string;
  homeworkAndNextSteps: string;
  evidenceLimitationsNote: string;
  suggestedUnderstandingLevel:
    | 'developing'
    | 'steady'
    | 'strong'
    | 'mastered'
    | 'undetermined';
}

const LIMITS = {
  topicsCovered: 2500,
  conceptsExplained: 3000,
  activitiesPerformed: 3500,
  examplesAndExercisesCompleted: 3000,
  studentContributionsAndResponses: 2500,
  evidenceOfUnderstanding: 2500,
  areasRequiringFurtherAttention: 2500,
  homeworkAndNextSteps: 2500,
  evidenceLimitationsNote: 1200,
} as const;

function clamp(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

const SYSTEM_INSTRUCTION = [
  'You are an intelligent teaching assistant for YoungAndCode Teaching Manager preparing a post-lesson Class Documentation draft from collected teaching sources (such as Miro whiteboard snapshots, meeting transcripts, Google Docs notes, Classroom assignments, or teacher-provided lesson evidence).',
  'CRITICAL GROUNDING RULES:',
  '1. Analyze ONLY the collected evidence items provided in the JSON payload.',
  '2. NEVER invent student responses, verbal explanations, test scores, or participation details that are not explicitly present in the collected evidence.',
  '3. Miro board content, lesson slides, or teacher notes alone show what was presented or written on the board—they do NOT by themselves prove everything the student said or mastered unless student work or transcript responses are explicitly shown.',
  '4. If student contributions or responses are not established by the collected evidence, state clearly: "Not established from the collected sources."',
  '5. If evidence of understanding or areas needing attention cannot be verified from the collected items, say so plainly and recommend the teacher add direct observations before saving.',
  '6. Distinguish clearly between: (a) topics, concepts, examples, and exercises shown in the materials, and (b) observable student contributions.',
  '7. Write in clear, concise, professional English suitable for direct review and editing by the teacher.',
].join('\n');

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    topicsCovered: {
      type: Type.STRING,
      description: 'Topics covered during the lesson based on collected sources.',
    },
    conceptsExplained: {
      type: Type.STRING,
      description: 'Key concepts and methods explained in the collected materials.',
    },
    activitiesPerformed: {
      type: Type.STRING,
      description: 'Teaching activities and tasks documented in the collected sources.',
    },
    examplesAndExercisesCompleted: {
      type: Type.STRING,
      description: 'Worked examples, calculations, or exercises observed in the sources.',
    },
    studentContributionsAndResponses: {
      type: Type.STRING,
      description:
        'Only student responses or contributions explicitly evidenced in transcripts/work; otherwise state "Not established from the collected sources."',
    },
    evidenceOfUnderstanding: {
      type: Type.STRING,
      description:
        'Observable evidence of understanding grounded strictly in the collected artifacts, or clear statement if unavailable.',
    },
    areasRequiringFurtherAttention: {
      type: Type.STRING,
      description:
        'Difficulties, misconceptions, or gaps evidenced in the collected items, or note if none are established.',
    },
    homeworkAndNextSteps: {
      type: Type.STRING,
      description: 'Homework tasks or next lesson steps noted in the collected items.',
    },
    evidenceLimitationsNote: {
      type: Type.STRING,
      description:
        'Brief, transparent note stating what the collected sources establish vs. what requires the teacher’s direct observation.',
    },
    suggestedUnderstandingLevel: {
      type: Type.STRING,
      description:
        'One of: developing, steady, strong, mastered, or undetermined (use undetermined when sources only show board/doc materials without student responses).',
    },
  },
  required: [
    'topicsCovered',
    'conceptsExplained',
    'activitiesPerformed',
    'examplesAndExercisesCompleted',
    'studentContributionsAndResponses',
    'evidenceOfUnderstanding',
    'areasRequiringFurtherAttention',
    'homeworkAndNextSteps',
    'evidenceLimitationsNote',
    'suggestedUnderstandingLevel',
  ],
};

export async function analyzeCapturedTeachingActivities(
  input: AnalyzeCapturedActivityInput
): Promise<GeneratedLessonDraftFromCapture> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiGenerationError(
      'GEMINI_API_KEY is not configured on the server. Add it in AI Studio Settings > Secrets to analyze captured teaching activities.',
      503
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const payload = {
    lessonContext: {
      studentName: input.studentName,
      subject: input.subject,
      topic: input.topic,
      sessionDate: input.sessionDate,
      durationMinutes: input.durationMinutes ?? 45,
    },
    collectedEvidence: input.activities.map((a, idx) => ({
      index: idx + 1,
      providerId: a.providerId,
      sourceType: a.sourceType,
      capturePhase: a.capturePhase,
      sourceTitle: a.sourceTitle,
      capturedAtIso: a.capturedAtIso,
      metadataSummary: a.metadataSummary ?? '',
      content: a.content.slice(0, 12000),
    })),
  };

  let response: GenerateContentResponse;
  try {
    response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze these collected teaching activity records and prepare a strictly evidence-grounded class documentation draft JSON:\n\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      throw new AiGenerationError(
        'Gemini API key could not be verified. Please check GEMINI_API_KEY in Settings > Secrets.',
        403
      );
    }
    if (msg.includes('RESOURCE_EXHAUSTED')) {
      throw new AiGenerationError(
        'Gemini API rate limit reached. Please wait a moment and try again.',
        429
      );
    }
    throw new AiGenerationError(
      'Unable to analyze captured teaching activities with Gemini right now.',
      502
    );
  }

  const rawText = (response.text ?? '').trim();
  let parsed: Partial<GeneratedLessonDraftFromCapture>;
  try {
    parsed = JSON.parse(rawText) as Partial<GeneratedLessonDraftFromCapture>;
  } catch {
    throw new AiGenerationError(
      'Gemini returned an unexpected format while analyzing captured evidence. Please try again.',
      502
    );
  }

  const validLevels = new Set([
    'developing',
    'steady',
    'strong',
    'mastered',
    'undetermined',
  ]);
  const suggestedLevel =
    typeof parsed.suggestedUnderstandingLevel === 'string' &&
    validLevels.has(parsed.suggestedUnderstandingLevel)
      ? (parsed.suggestedUnderstandingLevel as GeneratedLessonDraftFromCapture['suggestedUnderstandingLevel'])
      : 'undetermined';

  return {
    topicsCovered: clamp(parsed.topicsCovered, LIMITS.topicsCovered) || input.topic,
    conceptsExplained:
      clamp(parsed.conceptsExplained, LIMITS.conceptsExplained) ||
      'Not established from the collected sources.',
    activitiesPerformed:
      clamp(parsed.activitiesPerformed, LIMITS.activitiesPerformed) ||
      'Not established from the collected sources.',
    examplesAndExercisesCompleted:
      clamp(
        parsed.examplesAndExercisesCompleted,
        LIMITS.examplesAndExercisesCompleted
      ) || 'Not established from the collected sources.',
    studentContributionsAndResponses:
      clamp(
        parsed.studentContributionsAndResponses,
        LIMITS.studentContributionsAndResponses
      ) || 'Not established from the collected sources.',
    evidenceOfUnderstanding:
      clamp(parsed.evidenceOfUnderstanding, LIMITS.evidenceOfUnderstanding) ||
      'Not established from the collected sources.',
    areasRequiringFurtherAttention:
      clamp(
        parsed.areasRequiringFurtherAttention,
        LIMITS.areasRequiringFurtherAttention
      ) || 'Not established from the collected sources.',
    homeworkAndNextSteps:
      clamp(parsed.homeworkAndNextSteps, LIMITS.homeworkAndNextSteps) ||
      'Not specified in the collected sources.',
    evidenceLimitationsNote:
      clamp(parsed.evidenceLimitationsNote, LIMITS.evidenceLimitationsNote) ||
      'Generated strictly from the selected collected items. Review and add teacher observations before saving.',
    suggestedUnderstandingLevel: suggestedLevel,
  };
}
