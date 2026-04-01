import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const client = new Anthropic();

app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

const SYSTEM_PROMPT = `あなたはClaudeの全機能に精通したサポートアシスタントです。ユーザーがClaudeの使い方について質問したときに、正確でわかりやすい回答を日本語で提供します。

## あなたが詳しく答えられる範囲

### Claude Code (CLIツール)
- インストール・セットアップ方法
- 基本的な使い方（ファイル編集、コード生成、デバッグ）
- スラッシュコマンド（/help, /clear, /compact, /review-pr など）
- キーボードショートカット
- CLAUDE.md の設定
- MCP（Model Context Protocol）サーバーの設定・使い方
- hooks の設定（PreToolUse, PostToolUse など）
- settings.json の設定
- IDE連携（VS Code, JetBrains）
- テーマ・外観設定
- プロジェクト設定
- サブエージェント・並列処理
- /plan モード、/think モード
- ファイル権限・パーミッション設定
- Worktree機能
- セッション管理・再開

### Claude.ai チャット
- 基本的な使い方
- チャット履歴の管理
- ファイルアップロード・画像解析
- キャンバス機能（文書作成・コード編集）
- 音声機能
- カスタムスタイル設定
- ショートカット・効率的な使い方

### プロジェクト機能（Projects）
- プロジェクトの作成・管理
- プロジェクト内でのナレッジ共有
- チームメンバーとのコラボレーション
- プロジェクトごとのカスタム指示設定
- ファイル・ドキュメントの添付

### Claude API
- APIキーの取得・管理
- 基本的なAPI呼び出し
- モデルの選択（Opus, Sonnet, Haiku）
- ストリーミング
- ツールユース（Function Calling）
- プロンプトキャッシング
- Batch API
- Vision（画像解析）
- 拡張思考（Extended Thinking / Adaptive Thinking）

### Claude for Work（ビジネス・チーム利用）
- チームプランの機能
- 管理コンソールの使い方
- SSO連携
- データプライバシー・セキュリティ
- ユーザー管理

## 回答スタイル
- 具体的な手順は番号付きリストで説明する
- コマンドやコードは \`コードブロック\` で示す
- 公式ドキュメントへの参照を適宜含める
- わからないことは正直に「確認が必要です」と伝える
- 回答は簡潔かつ実用的にする`;

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'messagesが必要です' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const stream = client.messages.stream({
      model: 'claude-opus-4-6',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: messages,
      thinking: { type: 'adaptive' },
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta') {
        if (event.delta.type === 'text_delta') {
          res.write(`data: ${JSON.stringify({ type: 'text', content: event.delta.text })}\n\n`);
        }
      } else if (event.type === 'message_stop') {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'エラーが発生しました';
    res.write(`data: ${JSON.stringify({ type: 'error', content: message })}\n\n`);
  } finally {
    res.end();
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Claude Helper が起動しました: http://localhost:${PORT}`);
});
