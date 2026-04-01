import json
import os
from flask import Flask, request, Response, send_from_directory
import anthropic

app = Flask(__name__, static_folder='public')
client = anthropic.Anthropic()

SYSTEM_PROMPT = """あなたはClaudeの全機能に精通したサポートアシスタントです。ユーザーがClaudeの使い方について質問したときに、正確でわかりやすい回答を日本語で提供します。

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
- コマンドやコードは `コードブロック` で示す
- わからないことは正直に「確認が必要です」と伝える
- 回答は簡潔かつ実用的にする"""


@app.route('/')
def index():
    return send_from_directory('public', 'index.html')


@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.get_json()
    messages = data.get('messages', [])

    if not messages:
        return {'error': 'messagesが必要です'}, 400

    def generate():
        try:
            with client.messages.stream(
                model='claude-opus-4-6',
                max_tokens=4096,
                system=SYSTEM_PROMPT,
                messages=messages,
                thinking={'type': 'adaptive'},
            ) as stream:
                for event in stream:
                    if (hasattr(event, 'type') and
                            event.type == 'content_block_delta' and
                            hasattr(event.delta, 'type') and
                            event.delta.type == 'text_delta'):
                        chunk = json.dumps({'type': 'text', 'content': event.delta.text})
                        yield f'data: {chunk}\n\n'

                yield f'data: {json.dumps({"type": "done"})}\n\n'

        except Exception as e:
            err = json.dumps({'type': 'error', 'content': str(e)})
            yield f'data: {err}\n\n'

    return Response(generate(), mimetype='text/event-stream',
                    headers={'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no'})


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 3000))
    print(f'Claude Helper が起動しました: http://localhost:{port}')
    app.run(host='0.0.0.0', port=port, debug=False)
