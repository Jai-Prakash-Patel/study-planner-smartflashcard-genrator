import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_MODELS, prioritizeModels } from '@/lib/geminiModels';

function getServerGeminiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    ''
  ).trim();
}

export async function GET() {
  const configured = Boolean(getServerGeminiKey());
  return NextResponse.json({
    configured,
    canPersistToEnv: process.env.NODE_ENV === 'development',
  });
}

async function persistKeyToEnvLocal(apiKey: string): Promise<void> {
  const envPath = path.join(process.cwd(), '.env.local');
  let content = '';
  try {
    content = await fs.readFile(envPath, 'utf8');
  } catch {
    content = '';
  }

  const lines = content ? content.split(/\r?\n/) : [];
  let updated = false;
  const nextLines = lines.map((line) => {
    if (/^\s*GEMINI_API_KEY\s*=/.test(line)) {
      updated = true;
      return `GEMINI_API_KEY=${apiKey}`;
    }
    return line;
  });

  if (!updated) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1].trim() !== '') {
      nextLines.push('');
    }
    nextLines.push('# Gemini AI');
    nextLines.push(`GEMINI_API_KEY=${apiKey}`);
  }

  await fs.writeFile(envPath, nextLines.join('\n').replace(/\n*$/, '\n'), 'utf8');
  process.env.GEMINI_API_KEY = apiKey;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === 'persist') {
      if (process.env.NODE_ENV !== 'development') {
        return NextResponse.json(
          { error: 'Persisting API key to .env.local is only available in local development.' },
          { status: 403 }
        );
      }

      const rawKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
      if (!rawKey || /[\r\n\s]/.test(rawKey) || rawKey.length < 20) {
        return NextResponse.json(
          { error: 'Invalid Gemini API key format.' },
          { status: 400 }
        );
      }

      await persistKeyToEnvLocal(rawKey);
      return NextResponse.json({ persisted: true, configured: true });
    }

    const serverKey = getServerGeminiKey();
    if (!serverKey) {
      return NextResponse.json(
        { error: 'Gemini API Key is not configured on the server (.env.local).' },
        { status: 400 }
      );
    }

    if (action === 'models') {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${serverKey}`
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.models)) {
            const supported = data.models
              .filter(
                (m: { supportedGenerationMethods?: string[] }) =>
                  Array.isArray(m.supportedGenerationMethods) &&
                  m.supportedGenerationMethods.includes('generateContent')
              )
              .map((m: { name: string }) => m.name.replace(/^models\//, ''));

            if (supported.length > 0) {
              return NextResponse.json({ models: prioritizeModels(supported) });
            }
          }
        }
      } catch (e) {
        console.warn('[API /gemini] Failed to fetch dynamic model list:', e);
      }
      return NextResponse.json({ models: DEFAULT_MODELS });
    }

    if (action === 'generate') {
      const modelName = body?.modelName;
      const contents = body?.contents;
      const generationConfig = body?.generationConfig;
      const systemInstruction = body?.systemInstruction;

      if (typeof modelName !== 'string' || !modelName.trim() || !Array.isArray(contents)) {
        return NextResponse.json(
          { error: 'Invalid Gemini generation payload.' },
          { status: 400 }
        );
      }

      const genAI = new GoogleGenerativeAI(serverKey);
      const model = genAI.getGenerativeModel({
        model: modelName,
        ...(systemInstruction ? { systemInstruction } : {}),
      });

      const result = await model.generateContent({
        contents,
        ...(generationConfig ? { generationConfig } : {}),
      });

      return NextResponse.json({ text: result.response.text() });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (error: unknown) {
    const err = error as {
      message?: string;
      status?: number;
      statusCode?: number;
      response?: { status?: number };
    };
    const status = err?.status || err?.statusCode || err?.response?.status || 500;
    const message = err?.message || 'Failed to communicate with Gemini API.';
    return NextResponse.json({ error: message, status }, { status });
  }
}
