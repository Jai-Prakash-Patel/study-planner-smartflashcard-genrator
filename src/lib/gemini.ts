import { GoogleGenerativeAI, SchemaType, type Content, type GenerationConfig } from '@google/generative-ai';
import { getApiKey, ensureGeminiKeyAvailable } from './storage';
import { DEFAULT_MODELS, prioritizeModels } from './geminiModels';

let cachedSupportedModels: string[] | null = null;
let cachedModelsKeySignature: string | null = null;

async function executeGenerateContent(params: {
  modelName: string;
  contents: Content[];
  generationConfig?: GenerationConfig;
  systemInstruction?: string;
}): Promise<string> {
  const localKey = getApiKey();
  if (localKey) {
    const genAI = new GoogleGenerativeAI(localKey);
    const model = genAI.getGenerativeModel({
      model: params.modelName,
      ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
    });
    const result = await model.generateContent({
      contents: params.contents,
      ...(params.generationConfig ? { generationConfig: params.generationConfig } : {}),
    });
    return result.response.text();
  }

  const hasServerKey = await ensureGeminiKeyAvailable();
  if (!hasServerKey) {
    throw new Error('Gemini API Key is missing. Please set it in Settings or add GEMINI_API_KEY in .env.local.');
  }

  const res = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'generate',
      modelName: params.modelName,
      contents: params.contents,
      generationConfig: params.generationConfig,
      systemInstruction: params.systemInstruction,
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}: Failed to communicate with Gemini API.`) as Error & { status?: number };
    err.status = data?.status || res.status;
    throw err;
  }

  return data?.text || '';
}

/**
 * Dynamically discover supported models for the API key directly from Google.
 */
export async function getSupportedModels(apiKey?: string): Promise<string[]> {
  const key = (apiKey || getApiKey()).trim();
  const keySig = key ? `local:${key.slice(-6)}` : 'server';

  if (cachedSupportedModels && cachedSupportedModels.length > 0 && cachedModelsKeySignature === keySig) {
    return cachedSupportedModels;
  }

  if (key) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models)) {
          const supported = data.models
            .filter((m: { supportedGenerationMethods?: string[] }) =>
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes('generateContent')
            )
            .map((m: { name: string }) => m.name.replace(/^models\//, ''));

          if (supported.length > 0) {
            cachedSupportedModels = prioritizeModels(supported);
            cachedModelsKeySignature = keySig;
            console.log('[Gemini client] Discovered supported models:', cachedSupportedModels);
            return cachedSupportedModels;
          }
        }
      }
    } catch (e) {
      console.warn('[Gemini client] Failed to fetch dynamic model list, using fallback:', e);
    }
  } else if (await ensureGeminiKeyAvailable()) {
    try {
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'models' }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.models) && data.models.length > 0) {
          cachedSupportedModels = data.models;
          cachedModelsKeySignature = keySig;
          return data.models;
        }
      }
    } catch (e) {
      console.warn('[Gemini client] Failed to fetch server model list, using fallback:', e);
    }
  }

  return DEFAULT_MODELS;
}

interface GeminiError {
  message?: string;
  status?: number;
  statusCode?: number;
  response?: {
    status?: number;
  };
}

/**
 * Determine if an error is a quota / rate limit error (429).
 */
function isQuotaError(error: unknown): boolean {
  const err = error as GeminiError;
  const msg = err?.message ? String(err.message).toLowerCase() : '';
  const status = err?.status || err?.statusCode || err?.response?.status;

  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('limit: 0')
  );
}

/**
 * Determine if an error is transient (e.g. high demand, timeout, server error).
 */
function isTransientError(error: unknown): boolean {
  const err = error as GeminiError;
  const msg = err?.message ? String(err.message).toLowerCase() : '';
  const status = err?.status || err?.statusCode || err?.response?.status;
  
  if (status === 503 || status === 504 || status === 500) {
    return true;
  }
  
  if (
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('high demand') ||
    msg.includes('temporary') ||
    msg.includes('overloaded')
  ) {
    return true;
  }
  
  return false;
}

/**
 * Call Gemini API with retries (exponential backoff) and immediate model fallback on quota limits.
 */
export async function callGeminiWithRetryAndFallback<T>(
  apiCall: (modelName: string) => Promise<T>,
  maxRetriesPerModel: number = 2,
  initialDelayMs: number = 1000
): Promise<T> {
  let lastError: unknown = null;
  let hitQuotaError: unknown = null;

  const modelsToTry = await getSupportedModels();

  for (const modelName of modelsToTry) {
    let delay = initialDelayMs;
    for (let attempt = 0; attempt < maxRetriesPerModel; attempt++) {
      try {
        console.log(`[Gemini client] Attempting API call with model ${modelName} (attempt ${attempt + 1}/${maxRetriesPerModel})`);
        return await apiCall(modelName);
      } catch (error) {
        lastError = error;
        console.warn(`[Gemini client] Model ${modelName} attempt ${attempt + 1} failed. Error:`, error);

        // If it's a quota / rate limit error (429), immediately switch to the next model metric rather than waiting out retries
        if (isQuotaError(error)) {
          hitQuotaError = error;
          console.warn(`[Gemini client] Quota/Rate limit exceeded for model ${modelName}. Switching to fallback model...`);
          break; // Exit retry loop for current model, proceed to next model
        }

        if (!isTransientError(error)) {
          const err = error as GeminiError;
          const msg = err?.message ? String(err.message).toLowerCase() : '';
          const status = err?.status || err?.statusCode || err?.response?.status;
          const isModelError = status === 404 || msg.includes('404') || msg.includes('not found') || msg.includes('is not found') || msg.includes('not supported') || msg.includes('no longer available') || msg.includes('models/');
          
          if (isModelError) {
            console.warn(`[Gemini client] Model ${modelName} is not supported or no longer available. Trying next model...`);
            break; // Break the retry loop for this model, moving to next model
          }
          
          // Throw other non-transient errors (like invalid key, invalid parameters) immediately
          throw error;
        }

        // If it's the last attempt for this model, don't wait - move to fallback model
        if (attempt === maxRetriesPerModel - 1) {
          console.warn(`[Gemini client] All attempts failed for model ${modelName}. Trying fallback model if available...`);
          break;
        }

        console.log(`[Gemini client] Transient error detected. Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2;
      }
    }
  }

  // Format clean error message if any model hit quota
  const quotaErr = (hitQuotaError || (isQuotaError(lastError) ? lastError : null)) as GeminiError | null;
  if (quotaErr) {
    const retryMatch = String(quotaErr.message || '').match(/retry in ([\d.]+)(s|seconds)/i);
    let retryTime = '30 seconds';
    if (retryMatch) {
      const rawSecs = parseFloat(retryMatch[1]);
      retryTime = !isNaN(rawSecs) ? `${Math.round(rawSecs)} seconds` : `${retryMatch[1]} seconds`;
    }
    throw new Error(`Gemini API rate limit or free tier quota reached across available models. Please retry in ${retryTime} or update your API Key in Settings.`);
  }

  throw lastError || new Error('Failed to communicate with Gemini API after trying all available models.');
}

/**
 * Validate an API key by verifying it with Google's ModelService and testing generation.
 */
export async function validateApiKey(apiKey: string): Promise<boolean> {
  const cleanKey = apiKey ? apiKey.trim() : '';
  if (!cleanKey) {
    throw new Error('Please enter a Gemini API Key.');
  }

  try {
    // 1. Validate key and discover real available models from Google ModelService
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${cleanKey}`);
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const errMsg = errJson?.error?.message || `HTTP ${res.status}: Failed to authenticate API key.`;
      throw new Error(errMsg);
    }

    const data = await res.json();
    const modelsList: Array<{ name: string; supportedGenerationMethods?: string[] }> = Array.isArray(data.models) ? data.models : [];

    const supported = modelsList
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));

    if (supported.length === 0) {
      throw new Error('This API key is valid, but has no models enabled for text generation.');
    }

    // Cache the discovered models for this active key
    cachedSupportedModels = prioritizeModels(supported);
    cachedModelsKeySignature = `local:${cleanKey.slice(-6)}`;

    // 2. Perform test generation using top candidate models (with fallback if one is busy)
    const testCandidates = cachedSupportedModels.length > 0 ? cachedSupportedModels : DEFAULT_MODELS;
    const genAI = new GoogleGenerativeAI(cleanKey);
    let lastErr: unknown = null;

    for (const testModel of testCandidates.slice(0, 4)) {
      try {
        const model = genAI.getGenerativeModel({ model: testModel });
        const result = await model.generateContent('Respond with exactly one word: OK.');
        const text = result.response.text();
        if (text) {
          console.log(`[validateApiKey] Successfully verified with model: ${testModel}`);
          return true;
        }
      } catch (err: unknown) {
        lastErr = err;
        console.warn(`[validateApiKey] Candidate model ${testModel} failed:`, (err as Error)?.message || err);
        // Continue to next candidate model
      }
    }

    // If Google already authenticated the key via /v1beta/models and test failed only due to temporary 429 quota, treat key as valid
    if (lastErr && isQuotaError(lastErr)) {
      return true;
    }
    if (lastErr) {
      throw lastErr;
    }
    return true;
  } catch (error) {
    console.error('API Key validation failed:', error);
    throw error;
  }
}

/**
 * Generate flashcards using the Gemini API.
 */
export async function generateFlashcards(
  sourceText: string,
  topic: string,
  count: number = 10
): Promise<Array<{ question: string; answer: string; hint?: string }>> {
  const prompt = `
You are an expert academic tutor. Generate exactly ${count} high-quality study flashcards based on the provided topic and reference text.

CRITICAL FORMATTING RULES — FOLLOW EXACTLY:
1. MATH EXPRESSIONS: ALWAYS wrap every mathematical expression, variable, formula, equation, or identity inside inline code backticks. This includes single variables like \`x\`, expressions like \`(b/2)²\`, full equations like \`F = ma\`, and identities like \`sin²θ + cos²θ = 1\`. NEVER write a formula or equation without backticks.
2. MARKDOWN: Use **bold** for key terms and definitions. Use bullet lists (- item) when listing multiple steps or properties. Use plain readable text otherwise.
3. FOCUS: For math/physics/chemistry/engineering topics, prioritize core formulas, trigonometric identities, laws, derivations, and theorems essential for memorization.
4. HINT: Write a concise mnemonic or memory aid hint for every card using markdown.

EXAMPLE OF CORRECT CARD:
- question: "What is Newton's Second Law?"
- answer: "**Force equals mass times acceleration:** \`F = ma\`\nWhere \`F\` is force in Newtons, \`m\` is mass in kg, \`a\` is acceleration in m/s²."
- hint: "Think: **F**ast **M**oving **A**irplane — \`F = ma\`"

Topic: ${topic}
Reference Text/Notes:
${sourceText || 'No reference text provided. Generate high-quality study flashcards focusing on formulas, identities, and core concepts for this topic.'}
`;

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const responseText = await executeGenerateContent({
        modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                question: { type: SchemaType.STRING, description: 'The question displayed on the front of the flashcard.' },
                answer: { type: SchemaType.STRING, description: 'The answer displayed on the back of the flashcard.' },
                hint: { type: SchemaType.STRING, description: 'A subtle clue or contextual helper to guide the student.' }
              },
              required: ['question', 'answer']
            }
          }
        }
      });

      if (!responseText) {
        throw new Error('Empty response from Gemini AI.');
      }
      return JSON.parse(responseText);
    });
  } catch (error) {
    console.error('Gemini Flashcard Generation Error:', error);
    throw new Error((error as Error).message || 'Failed to generate flashcards. Please check your API key.');
  }
}

/**
 * Generate study plan schedules using the Gemini API.
 */
export interface GeneratedStudyWeek {
  week: number;
  goal: string;
  days: {
    day: number;
    topics: string[];
    durationMin: number;
    actions: string[];
  }[];
}

export async function generateStudyPlan(
  subject: string,
  difficulty: string,
  durationWeeks: number,
  dailyHours: number,
  focusTopics?: string
): Promise<GeneratedStudyWeek[]> {
  const prompt = `
You are a master academic advisor and cognitive scientist. Create a structured, highly personalized study plan for the subject: "${subject}".
Difficulty/Current Level: ${difficulty}
Duration: ${durationWeeks} weeks
Study Time: ${dailyHours} hours per day
Focus Topics or Constraints: ${focusTopics || 'Comprehensive overview of the subject.'}

Create exactly ${durationWeeks} weeks of structure. For each week, provide a central goal.
For each study day of the week (usually 5 to 7 days depending on consistency), outline specific topics, session duration in minutes (based on daily hours of ${dailyHours}h), and actionable milestones/tasks.
Make the instructions extremely actionable.
`;

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const responseText = await executeGenerateContent({
        modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                week: { type: SchemaType.INTEGER, description: 'Week number (e.g., 1, 2, ...)' },
                goal: { type: SchemaType.STRING, description: 'The overarching milestone/goal for this week.' },
                days: {
                  type: SchemaType.ARRAY,
                  items: {
                    type: SchemaType.OBJECT,
                    properties: {
                      day: { type: SchemaType.INTEGER, description: 'Day of the week (1 to 7).' },
                      topics: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description: 'Specific subtopics to cover on this day.'
                      },
                      durationMin: { type: SchemaType.INTEGER, description: 'Total study duration in minutes.' },
                      actions: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description: 'Action items like "Read page X", "Write custom summary", "Attempt 10 practice questions".'
                      }
                    },
                    required: ['day', 'topics', 'durationMin', 'actions']
                  }
                }
              },
              required: ['week', 'goal', 'days']
            }
          }
        }
      });

      if (!responseText) {
        throw new Error('Empty response from Gemini AI.');
      }
      return JSON.parse(responseText);
    });
  } catch (error) {
    console.error('Gemini Study Plan Generation Error:', error);
    throw new Error((error as Error).message || 'Failed to generate study plan. Please check your API key.');
  }
}

/**
 * Ask a question to the Study Buddy chat assistant.
 */
export async function askStudyBuddy(
  message: string,
  history: Array<{ role: 'user' | 'model'; parts: string }>,
  context?: string
): Promise<string> {
  const systemInstruction = `
You are a warm, helpful, and extremely smart AI Study Buddy named "Zen". Your purpose is to help the student succeed.
Explain academic concepts in simple, clear terms, give encouragement, or generate mini-quizzes upon request.
${context ? `Use the following context to answer questions if relevant: \n${context}` : ''}
Keep your answers engaging, well-formatted (use bullet points or bold text), and clear. Do not write extremely long paragraphs.
`;

  // Gemini's startChat API requires the first message in the history to have the 'user' role.
  // If the initial greeting or system welcome is a 'model' message, we skip it.
  const firstUserIdx = history.findIndex(h => h.role === 'user');
  const validHistory = firstUserIdx !== -1 ? history.slice(firstUserIdx) : [];

  const formattedHistory = validHistory.map(h => ({
    role: h.role,
    parts: [{ text: h.parts }]
  }));

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      return await executeGenerateContent({
        modelName,
        systemInstruction: systemInstruction.trim(),
        contents: [
          ...formattedHistory,
          { role: 'user', parts: [{ text: message }] },
        ],
      });
    });
  } catch (error) {
    console.error('Gemini Chat Error:', error);
    throw new Error((error as Error).message || 'Failed to send message. Please check your API key.');
  }
}

// ── YouTube Transcript to Quiz & Flashcards ─────────────────

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface VideoStudyMaterial {
  title: string;
  summary: string;
  keyTakeaways: string[];
  quiz: QuizQuestion[];
  flashcards: {
    question: string;
    answer: string;
    hint?: string;
  }[];
}

export async function generateStudyMaterialFromTranscript(
  transcriptText: string,
  videoTitle: string,
  quizCount: number = 5,
  cardCount: number = 8
): Promise<VideoStudyMaterial> {
  const truncatedTranscript = transcriptText.slice(0, 25000);

  const prompt = `
You are an expert educator and cognitive learning specialist.
Analyze the following video transcript for the video titled "${videoTitle}".

Your task:
1. Provide a concise, highly insightful summary of the video (2-3 paragraphs).
2. List 4 to 6 key takeaways/core concepts explained in the video.
3. Create exactly ${quizCount} multiple-choice quiz questions based on the key facts, principles, and concepts taught in the video:
   - Each question must have exactly 4 plausible options.
   - correctIndex must be the index (0, 1, 2, or 3) of the correct option.
   - explanation must clearly explain WHY that answer is correct, directly referencing the video content.
4. Create exactly ${cardCount} active-recall flashcards:
   - Each card must have a precise question on the front and a comprehensive, easy-to-understand answer on the back.
   - Provide a helpful hint for each card.

Video Transcript:
"""
${truncatedTranscript}
"""
`;

  try {
    return await callGeminiWithRetryAndFallback(async (modelName) => {
      const responseText = await executeGenerateContent({
        modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: SchemaType.OBJECT,
            properties: {
              title: { type: SchemaType.STRING },
              summary: { type: SchemaType.STRING },
              keyTakeaways: {
                type: SchemaType.ARRAY,
                items: { type: SchemaType.STRING }
              },
              quiz: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    id: { type: SchemaType.STRING },
                    question: { type: SchemaType.STRING },
                    options: {
                      type: SchemaType.ARRAY,
                      items: { type: SchemaType.STRING }
                    },
                    correctIndex: { type: SchemaType.INTEGER },
                    explanation: { type: SchemaType.STRING }
                  },
                  required: ['id', 'question', 'options', 'correctIndex', 'explanation']
                }
              },
              flashcards: {
                type: SchemaType.ARRAY,
                items: {
                  type: SchemaType.OBJECT,
                  properties: {
                    question: { type: SchemaType.STRING },
                    answer: { type: SchemaType.STRING },
                    hint: { type: SchemaType.STRING }
                  },
                  required: ['question', 'answer']
                }
              }
            },
            required: ['title', 'summary', 'keyTakeaways', 'quiz', 'flashcards']
          }
        }
      });

      if (!responseText) {
        throw new Error('Empty response from Gemini AI.');
      }
      return JSON.parse(responseText);
    });
  } catch (error) {
    console.error('Gemini Transcript Material Error:', error);
    throw new Error((error as Error).message || 'Failed to generate study materials from video transcript.');
  }
}

// ── AI Mock Exam Simulator ──────────────────────────────────

export interface MockExamData {
  topic: string;
  difficulty: string;
  questions: QuizQuestion[];
}

export async function generateMockExam(
  topic: string,
  questionCount: number = 10,
  difficulty: string = 'Medium',
  contextNotes?: string
): Promise<MockExamData> {
  const prompt = `
You are a senior university professor and curriculum evaluator.
Create an authentic, high-yield practice mock examination for students on the topic: "${topic}".
Difficulty level: ${difficulty}.
Number of questions: exactly ${questionCount}.

CRITICAL REQUIREMENTS:
1. Provide exactly ${questionCount} multiple-choice questions.
2. Each question must have exactly 4 distinct, plausible options.
3. Indicate correctIndex (0, 1, 2, or 3) for the correct option.
4. Provide a thorough, educational explanation explaining WHY that answer is correct and why other choices are misconceptions.
5. If formulas, variables, or math are relevant, wrap them in inline backticks like \`E = mc²\`.
6. Match questions to the "${difficulty}" difficulty level (Easy = fundamental definitions/concepts; Medium = standard university exam problem solving; Hard = advanced multi-step reasoning and tricky edge cases).

${contextNotes ? `Reference Material / Deck Content:\n"""\n${contextNotes.slice(0, 6000)}\n"""` : ''}
`;

  return await callGeminiWithRetryAndFallback(async (modelName) => {
    const responseText = await executeGenerateContent({
      modelName,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            topic: { type: SchemaType.STRING },
            difficulty: { type: SchemaType.STRING },
            questions: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  id: { type: SchemaType.STRING },
                  question: { type: SchemaType.STRING },
                  options: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING }
                  },
                  correctIndex: { type: SchemaType.INTEGER },
                  explanation: { type: SchemaType.STRING }
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation']
              }
            }
          },
          required: ['topic', 'difficulty', 'questions']
        }
      }
    });

    if (!responseText) throw new Error('Empty response from Gemini AI.');
    return JSON.parse(responseText);
  });
}


