# AI 情绪板术语手账

一个按周组织的灵感剪切板应用：粘贴或拖入截图后，后端调用 DeepSeek 生成 5-10 个设计术语，前端以手账周历方式保存和展示。

## 运行

```bash
npm.cmd install
npm.cmd run dev
```

前端默认运行在 `http://localhost:5173`，后端默认运行在 `http://localhost:8787`。

## 环境变量

复制 `.env.example` 为 `.env`：

```bash
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_MODEL=deepseek-v4-flash
DEEPSEEK_BASE_URL=https://api.deepseek.com
DATABASE_URL=postgres://postgres:postgres@localhost:5432/moodboard
PORT=8787
```

没有 `DEEPSEEK_API_KEY` 时，`/api/analyze` 会返回 mock 术语，方便先看完整界面。

注意：DeepSeek Chat API 是文本对话接口，当前实现会用 DeepSeek 生成适合情绪板的设计术语，但不会真正读取截图像素。若要严格实现「图片 → 术语」，需要在 DeepSeek 前面再接一个视觉模型或图片描述服务，把图片 caption 传给 DeepSeek 做术语提炼。

Drizzle schema 已放在 `server/db/schema.ts`，需要落库时运行：

```bash
npm.cmd run db:push
```
