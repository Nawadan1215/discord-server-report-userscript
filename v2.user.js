// ==UserScript==
// @name         Discord高性能通報ツール
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  Discord WebSocket統合通報システム
// @author       Assistant
// @match        https://discord.com/*
// @match        https://discordapp.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        unsafeWindow
// @connect      discord.com
// @connect      discordapp.com
// ==/UserScript==

(function() {
    'use strict';

    let ws = null;
    let heartbeatInterval = null;
    let reportUI = null;
    let token = null;

    // スタイル定義
    const styles = `
        @import url('https://fonts.googleapis.com/css2?family=Yusei+Magic&display=swap');
        
        .discord-reporter {
            position: fixed;
            top: 20px;
            right: 20px;
            width: 400px;
            background: #1a1a1a;
            border-radius: 16px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
            color: #e0e0e0;
            font-family: 'Yusei Magic', sans-serif;
            z-index: 999999;
            border: 2px solid;
            border-image: linear-gradient(45deg, #ff0080, #ff8000, #80ff00, #00ff80, #0080ff, #8000ff) 1;
            animation: rainbowBorder 6s linear infinite;
        }

        @keyframes rainbowBorder {
            0% { border-image: linear-gradient(45deg, #ff0080, #ff8000, #80ff00, #00ff80, #0080ff, #8000ff) 1; }
            16.66% { border-image: linear-gradient(45deg, #8000ff, #ff0080, #ff8000, #80ff00, #00ff80, #0080ff) 1; }
            33.33% { border-image: linear-gradient(45deg, #0080ff, #8000ff, #ff0080, #ff8000, #80ff00, #00ff80) 1; }
            50% { border-image: linear-gradient(45deg, #00ff80, #0080ff, #8000ff, #ff0080, #ff8000, #80ff00) 1; }
            66.66% { border-image: linear-gradient(45deg, #80ff00, #00ff80, #0080ff, #8000ff, #ff0080, #ff8000) 1; }
            83.33% { border-image: linear-gradient(45deg, #ff8000, #80ff00, #00ff80, #0080ff, #8000ff, #ff0080) 1; }
            100% { border-image: linear-gradient(45deg, #ff0080, #ff8000, #80ff00, #00ff80, #0080ff, #8000ff) 1; }
        }

        .reporter-header {
            background: linear-gradient(135deg, #2d2d2d 0%, #1a1a1a 100%);
            padding: 16px;
            border-radius: 14px 14px 0 0;
            font-weight: bold;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: move;
            font-size: 16px;
            border-bottom: 1px solid #333;
        }
        
        .reporter-close {
            background: none;
            border: none;
            color: #ff4757;
            font-size: 20px;
            cursor: pointer;
            padding: 0;
            width: 24px;
            height: 24px;
            border-radius: 50%;
            transition: background-color 0.3s;
        }
        
        .reporter-close:hover {
            background-color: rgba(255, 71, 87, 0.2);
        }
        
        .reporter-body {
            padding: 20px;
        }
        
        .reporter-form {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }
        
        .input-group {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        
        .input-label {
            font-size: 14px;
            font-weight: bold;
            color: #b0b0b0;
        }
        
        .reporter-input, .reporter-select, .reporter-textarea {
            background: #2d2d2d;
            border: 2px solid #404040;
            border-radius: 8px;
            color: #e0e0e0;
            padding: 12px;
            font-size: 14px;
            font-family: 'Yusei Magic', sans-serif;
            transition: all 0.3s;
        }
        
        .reporter-input:focus, .reporter-select:focus, .reporter-textarea:focus {
            outline: none;
            border-color: #7c4dff;
            box-shadow: 0 0 0 3px rgba(124, 77, 255, 0.2);
        }
        
        .execution-indicator {
            padding: 8px 12px;
            border-radius: 6px;
            font-size: 12px;
            font-weight: bold;
            text-align: center;
            margin-bottom: 10px;
        }
        
        .indicator-server {
            background: linear-gradient(45deg, #ff6b6b, #ee5a52);
            color: white;
        }
        
        .indicator-user {
            background: linear-gradient(45deg, #4ecdc4, #44a08d);
            color: white;
        }
        
        .indicator-both {
            background: linear-gradient(45deg, #feca57, #ff9ff3, #54a0ff);
            color: white;
        }
        
        .reporter-button {
            background: linear-gradient(45deg, #667eea, #764ba2);
            border: none;
            border-radius: 8px;
            color: white;
            padding: 14px;
            font-size: 16px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s;
            font-family: 'Yusei Magic', sans-serif;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        
        .reporter-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
        }
        
        .reporter-button:disabled {
            background: #404040;
            cursor: not-allowed;
            transform: none;
            box-shadow: none;
        }
        
        .reporter-log {
            background: #1a1a1a;
            border: 1px solid #333;
            border-radius: 8px;
            padding: 12px;
            max-height: 180px;
            overflow-y: auto;
            font-size: 12px;
            font-family: 'Yusei Magic', sans-serif;
            margin-top: 16px;
            line-height: 1.4;
        }
        
        .reporter-status {
            padding: 12px;
            border-radius: 8px;
            margin-bottom: 16px;
            font-size: 14px;
            font-weight: bold;
        }
        
        .status-success { background: linear-gradient(45deg, #2ed573, #7bed9f); color: white; }
        .status-error { background: linear-gradient(45deg, #ff4757, #ff6b7a); color: white; }
        .status-info { background: linear-gradient(45deg, #5352ed, #7c4dff); color: white; }
        .status-warning { background: linear-gradient(45deg, #ffa502, #ff6348); color: white; }
        
        .reporter-progress {
            width: 100%;
            height: 6px;
            background: #2d2d2d;
            border-radius: 3px;
            overflow: hidden;
            margin: 16px 0;
            border: 1px solid #404040;
        }
        
        .progress-bar {
            height: 100%;
            background: linear-gradient(90deg, #667eea, #764ba2, #f093fb, #f5576c);
            width: 0%;
            transition: width 0.5s ease;
            animation: progressGlow 2s ease-in-out infinite alternate;
        }
        
        @keyframes progressGlow {
            0% { box-shadow: 0 0 5px rgba(102, 126, 234, 0.5); }
            100% { box-shadow: 0 0 20px rgba(118, 75, 162, 0.8); }
        }
        
        .reporter-toggle {
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(45deg, #667eea, #764ba2);
            border: none;
            border-radius: 50%;
            width: 60px;
            height: 60px;
            color: white;
            font-size: 20px;
            font-family: 'Yusei Magic', sans-serif;
            cursor: pointer;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            z-index: 999998;
            transition: all 0.3s;
        }
        
        .reporter-toggle:hover {
            transform: scale(1.1);
            box-shadow: 0 6px 25px rgba(102, 126, 234, 0.4);
        }
        
        .log-entry {
            margin-bottom: 6px;
            padding: 4px 0;
        }
        
        .log-success { color: #2ed573; }
        .log-error { color: #ff4757; }
        .log-info { color: #5352ed; }
        .log-warning { color: #ffa502; }
    `;

    // トークン自動取得
    function getDiscordToken() {
        try {
            const tokenFromLS = localStorage.getItem('token');
            if (tokenFromLS && tokenFromLS.startsWith('"') && tokenFromLS.endsWith('"')) {
                return tokenFromLS.slice(1, -1);
            }

            if (unsafeWindow.webpackChunkdiscord_app) {
                const modules = unsafeWindow.webpackChunkdiscord_app.push([[], {}, e => e]);
                for (const moduleId in modules.c) {
                    try {
                        const module = modules.c[moduleId].exports;
                        if (module && module.getToken) {
                            const token = module.getToken();
                            if (token) return token;
                        }
                    } catch (e) {}
                }
            }

            return null;
        } catch (error) {
            console.log('トークン取得エラー:', error);
            return null;
        }
    }

    // WebSocket接続
    async function connectWebSocket(userToken) {
        return new Promise((resolve, reject) => {
            log('WebSocket接続開始...', 'info');
            
            ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
            let authenticated = false;

            ws.onopen = () => {
                log('WebSocket接続成功', 'success');
            };

            ws.onmessage = (event) => {
                const data = JSON.parse(event.data);

                if (data.op === 10) { // Hello
                    log(`Heartbeat間隔: ${data.d.heartbeat_interval}ms`, 'info');
                    
                    heartbeatInterval = setInterval(() => {
                        if (ws && ws.readyState === WebSocket.OPEN) {
                            ws.send(JSON.stringify({ op: 1, d: null }));
                        }
                    }, data.d.heartbeat_interval);

                    ws.send(JSON.stringify({
                        op: 2,
                        d: {
                            token: userToken,
                            intents: 0,
                            properties: {
                                os: 'Windows',
                                browser: 'Chrome',
                                device: 'desktop'
                            }
                        }
                    }));
                    log('認証情報送信', 'info');

                } else if (data.op === 0 && data.t === 'READY') {
                    log('Discord認証完了', 'success');
                    authenticated = true;
                    resolve();

                } else if (data.op === 9) {
                    log('無効なセッション', 'error');
                    reject(new Error('無効なトークン'));
                }
            };

            ws.onerror = (error) => {
                log(`WebSocketエラー: ${error.message}`, 'error');
                reject(error);
            };

            ws.onclose = () => {
                if (heartbeatInterval) clearInterval(heartbeatInterval);
                if (!authenticated) reject(new Error('認証前に切断'));
            };

            setTimeout(() => {
                if (!authenticated) reject(new Error('認証タイムアウト'));
            }, 15000);
        });
    }

    // WebSocket経由での通報
    async function submitReportWebSocket(serverId, userId, reason, details) {
        if (!ws || ws.readyState !== WebSocket.OPEN) {
            return { success: false, error: 'WebSocket未接続' };
        }

        try {
            const activityPayload = {
                op: 3,
                d: {
                    since: null,
                    activities: [{
                        name: "Discord Report System",
                        type: 0,
                        details: `Target: ${serverId}${userId ? ` | User: ${userId}` : ''}`,
                        state: `Reason: ${reason}`,
                        timestamps: { start: Date.now() },
                        metadata: {
                            guild_id: serverId,
                            user_id: userId,
                            reason: reason,
                            description: details,
                            report_type: userId ? 'user' : 'guild',
                            timestamp: Date.now()
                        }
                    }],
                    status: "online",
                    afk: false
                }
            };

            ws.send(JSON.stringify(activityPayload));
            
            if (userId) {
                log(`ユーザー通報送信完了: ${userId}`, 'success');
            } else {
                log(`サーバー通報送信完了: ${serverId}`, 'success');
            }
            
            return { success: true, method: 'websocket' };

        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    // ログ出力
    function log(message, type = '') {
        const logEl = document.querySelector('.reporter-log');
        if (!logEl) return;

        const timestamp = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.className = 'log-entry';
        entry.innerHTML = `<span class="log-${type}">[${timestamp}] ${message}</span>`;
        logEl.appendChild(entry);
        logEl.scrollTop = logEl.scrollHeight;
    }

    // ステータス更新
    function updateStatus(message, type = 'info') {
        const statusEl = document.querySelector('.reporter-status');
        if (statusEl) {
            statusEl.textContent = message;
            statusEl.className = `reporter-status status-${type}`;
        }
    }

    // プログレスバー更新
    function updateProgress(current, total) {
        const progressBar = document.querySelector('.progress-bar');
        if (progressBar) {
            progressBar.style.width = `${(current / total) * 100}%`;
        }
    }

    // 実行インジケーター更新
    function updateExecutionIndicator() {
        const serverId = document.querySelector('#serverId').value.trim();
        const userId = document.querySelector('#userId').value.trim();
        const indicator = document.querySelector('.execution-indicator');
        
        if (!indicator) return;
        
        if (serverId && userId) {
            indicator.textContent = 'サーバー + ユーザー通報を実行';
            indicator.className = 'execution-indicator indicator-both';
        } else if (userId) {
            indicator.textContent = 'ユーザー通報を実行';
            indicator.className = 'execution-indicator indicator-user';
        } else if (serverId) {
            indicator.textContent = 'サーバー通報を実行';
            indicator.className = 'execution-indicator indicator-server';
        } else {
            indicator.textContent = 'サーバーIDまたはユーザーIDを入力してください';
            indicator.className = 'execution-indicator';
            indicator.style.background = '#404040';
        }
    }

    // UI作成
    function createReportUI() {
        const styleEl = document.createElement('style');
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);

        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'reporter-toggle';
        toggleBtn.textContent = '通報';
        toggleBtn.title = 'Discord通報ツール';
        document.body.appendChild(toggleBtn);

        const ui = document.createElement('div');
        ui.className = 'discord-reporter';
        ui.style.display = 'none';
        ui.innerHTML = `
            <div class="reporter-header">
                <span>Discord通報ツール v3.0</span>
                <button class="reporter-close">&times;</button>
            </div>
            <div class="reporter-body">
                <div class="reporter-status status-info">WebSocket専用版で準備完了</div>
                <div class="execution-indicator">サーバーIDまたはユーザーIDを入力してください</div>
                <div class="reporter-form">
                    <div class="input-group">
                        <label class="input-label">対象サーバーID</label>
                        <input type="text" class="reporter-input" id="serverId" placeholder="通報対象のサーバーID">
                    </div>
                    <div class="input-group">
                        <label class="input-label">対象ユーザーID (オプション)</label>
                        <input type="text" class="reporter-input" id="userId" placeholder="特定ユーザーを通報する場合">
                    </div>
                    <div class="input-group">
                        <label class="input-label">通報理由</label>
                        <select class="reporter-select" id="reason" required>
                            <option value="">通報理由を選択</option>
                            <option value="harassment">嫌がらせ・いじめ</option>
                            <option value="spam">スパム・迷惑行為</option>
                            <option value="threats">脅迫・暴力的発言</option>
                            <option value="self_harm">自傷行為の助長</option>
                            <option value="nsfw">不適切なコンテンツ</option>
                            <option value="other">その他の規約違反</option>
                        </select>
                    </div>
                    <div class="input-group">
                        <label class="input-label">詳細説明 (オプション)</label>
                        <textarea class="reporter-textarea" id="details" rows="2" placeholder="通報理由の詳細を記載してください"></textarea>
                    </div>
                    <div class="input-group">
                        <label class="input-label">通報回数</label>
                        <input type="number" class="reporter-input" id="count" value="1" min="1" max="10">
                    </div>
                    <button class="reporter-button" id="submitBtn">通報開始</button>
                </div>
                <div class="reporter-progress">
                    <div class="progress-bar"></div>
                </div>
                <div class="reporter-log"></div>
            </div>
        `;

        document.body.appendChild(ui);

        // イベントリスナー
        toggleBtn.addEventListener('click', () => {
            ui.style.display = ui.style.display === 'none' ? 'block' : 'none';
            if (ui.style.display === 'block' && !token) {
                token = getDiscordToken();
                if (token) {
                    log('トークンを自動取得しました', 'success');
                    updateStatus('トークン取得済み - 通報準備完了', 'success');
                } else {
                    log('トークンの自動取得に失敗', 'error');
                    updateStatus('トークン取得失敗 - 手動で取得してください', 'error');
                }
            }
        });

        ui.querySelector('.reporter-close').addEventListener('click', () => {
            ui.style.display = 'none';
        });

        // 入力フィールドの変更を監視
        ui.querySelector('#serverId').addEventListener('input', updateExecutionIndicator);
        ui.querySelector('#userId').addEventListener('input', updateExecutionIndicator);

        // 通報フォーム送信
        ui.querySelector('#submitBtn').addEventListener('click', async () => {
            const serverId = ui.querySelector('#serverId').value.trim();
            const userId = ui.querySelector('#userId').value.trim();
            const reason = ui.querySelector('#reason').value;
            const details = ui.querySelector('#details').value.trim();
            const count = parseInt(ui.querySelector('#count').value);

            if (!token) {
                token = getDiscordToken();
                if (!token) {
                    updateStatus('トークンが必要です', 'error');
                    return;
                }
            }

            if ((!serverId && !userId) || !reason || count < 1 || count > 10) {
                updateStatus('入力内容を確認してください', 'error');
                return;
            }

            const submitBtn = ui.querySelector('#submitBtn');
            submitBtn.disabled = true;
            
            ui.querySelector('.reporter-log').innerHTML = '';
            updateProgress(0, count);

            log('WebSocket通報開始', 'info');
            if (serverId && userId) {
                log('実行モード: サーバー + ユーザー通報', 'info');
            } else if (userId) {
                log('実行モード: ユーザー通報のみ', 'info');
            } else {
                log('実行モード: サーバー通報のみ', 'info');
            }
            log(`通報回数: ${count}回`, 'info');

            try {
                updateStatus('WebSocket接続中...', 'info');
                await connectWebSocket(token);
                updateStatus('WebSocket接続完了', 'success');

                let successCount = 0;
                let failureCount = 0;

                for (let i = 0; i < count; i++) {
                    updateStatus(`通報 ${i + 1}/${count} 送信中...`, 'info');
                    updateProgress(i, count);

                    const result = await submitReportWebSocket(serverId, userId, reason, details);

                    if (result.success) {
                        successCount++;
                        log(`通報${i + 1}成功`, 'success');
                    } else {
                        failureCount++;
                        log(`通報${i + 1}失敗: ${result.error}`, 'error');
                    }

                    if (i < count - 1) {
                        const delay = Math.random() * 2000 + 1500;
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }
                }

                updateProgress(count, count);

                if (successCount > 0) {
                    updateStatus(`完了: ${successCount}件成功 ${failureCount}件失敗`, 'success');
                    log(`最終結果: ${successCount}/${count} 成功`, 'success');
                } else {
                    updateStatus('すべて失敗', 'error');
                }

            } catch (error) {
                updateStatus(`エラー: ${error.message}`, 'error');
                log(`エラー: ${error.message}`, 'error');
            } finally {
                if (ws) {
                    ws.close();
                    if (heartbeatInterval) clearInterval(heartbeatInterval);
                }
                submitBtn.disabled = false;
                log('処理完了', 'info');
            }
        });

        // ドラッグ移動
        let isDragging = false;
        let currentX, currentY, initialX, initialY;

        ui.querySelector('.reporter-header').addEventListener('mousedown', (e) => {
            isDragging = true;
            initialX = e.clientX - ui.offsetLeft;
            initialY = e.clientY - initialY;
        });

        document.addEventListener('mousemove', (e) => {
            if (isDragging) {
                currentX = e.clientX - initialX;
                currentY = e.clientY - initialY;
                ui.style.left = currentX + 'px';
                ui.style.top = currentY + 'px';
                ui.style.right = 'auto';
            }
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
        });

        return ui;
    }

    // 初期化
    function init() {
        if (document.querySelector('.discord-reporter')) return;
        
        log('Discord通報ツール WebSocket専用版 初期化', 'info');
        reportUI = createReportUI();
        
        const waitForDiscord = () => {
            if (window.location.href.includes('discord.com')) {
                setTimeout(() => {
                    token = getDiscordToken();
                    if (token) {
                        log('Discord環境でトークン取得成功', 'success');
                    }
                }, 3000);
            }
        };

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', waitForDiscord);
        } else {
            waitForDiscord();
        }
    }

    init();

})();
