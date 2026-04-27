import "dotenv/config";
import cors from "cors";
import express from "express";
import { createDb } from "./db";

type DeepSeekResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
};

const app = express();
const port = Number(process.env.PORT ?? 8787);
const model = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash";
const deepSeekBaseUrl = process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const db = createDb();

const fallbackTerms = [
  "暖调颗粒",
  "纸感留白",
  "低饱和层次",
  "宝丽来边框",
  "柔边阴影",
  "手写注记",
  "琥珀色调",
  "拼贴秩序"
];

app.use(cors());
app.use(express.json({ limit: "18mb" }));

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
    model,
    postgres: Boolean(db)
  });
});

app.post("/api/analyze", async (request, response) => {
  const image = String(request.body?.image ?? "");
  const parsed = parseDataUrl(image);

  if (!parsed) {
    response.status(400).json({ error: "Expected a base64 image data URL." });
    return;
  }

  if (!process.env.DEEPSEEK_API_KEY) {
    response.json({ terms: fallbackTerms, source: "mock" });
    return;
  }

  try {
    const terms = await generateTermsWithDeepSeek(parsed.mimeType);
    response.json({ terms, source: "deepseek" });
  } catch (error) {
    console.error(error);
    response.json({ terms: fallbackTerms, source: "fallback" });
  }
});

app.listen(port, () => {
  console.log(`Moodboard API listening on http://localhost:${port}`);
});

function parseDataUrl(value: string) {
  const match = value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

async function generateTermsWithDeepSeek(mimeType: string) {
  const result = await fetch(`${deepSeekBaseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content:
            "你是资深视觉设计编辑。请输出短、具体、有画面感的中文设计术语，只返回 JSON。"
        },
        {
          role: "user",
          content:
            `用户上传了一张 ${mimeType} 设计截图。DeepSeek Chat API 当前按文本对话处理，不能直接读取图片像素。` +
            "请为 AI 情绪板应用生成 5 到 10 个适合贴在截图旁的中文设计术语关键词。返回格式必须是 {\"terms\":[\"关键词\"]}。"
        }
      ],
      response_format: { type: "json_object" },
      temperature: 0.75,
      stream: false
    })
  });

  if (!result.ok) {
    throw new Error(`DeepSeek request failed: ${result.status} ${result.statusText}`);
  }

  const data = (await result.json()) as DeepSeekResponse;
  const content = data.choices?.[0]?.message?.content ?? "";
  return normalizeTerms(content);
}

function normalizeTerms(text = "") {
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return cleanTerms(parsed);
    }

    if (Array.isArray(parsed.terms)) {
      return cleanTerms(parsed.terms);
    }
  } catch {
    const loose = text
      .replace(/```json|```/g, "")
      .split(/[,，\n]/)
      .map((item) => item.replace(/["[\]-]/g, "").trim());
    const terms = cleanTerms(loose);
    return terms.length ? terms : fallbackTerms;
  }

  return fallbackTerms;
}

function cleanTerms(values: unknown[]) {
  return values
    .map((item) => String(item).trim())
    .filter(Boolean)
    .slice(0, 10);
}
