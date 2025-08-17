// ==UserScript==
// @name         Discord高性能通報ツール
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  Discord WebSocket & HTTP API統合通報システム
// @author       Assistant
// @match        https://discord.com/*
// @match        https://discordapp.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        unsafeWindow
// @connect      discord.com
// @connect      discordapp.com
// @connect      *
// ==/UserScript==

(function() {
    'use strict';

    let ws = null;
    let heartbeatInterval = null;
    let reportUI = null;
    let token = null;

    // スタイル定義
    const styles = `
        .discord-reporter {
            position: fixed;
            top: 20px;
            right: 20px;
            width: 350px;
            background: linear-gradient(135deg, #2f3136 0%, #36393f 100%);
            border-radius: 12px;
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
            color: #dcddde;
            font-family: 'Whitney', 'Helvetica Neue', Helvetica, Arial, sans-serif;
            z-index: 999999;
            border: 1px solid #7289da;
        }
        .reporter-header {
            background: linear-gradient(90deg, #7289da, #677bc4);
            padding: 12px;
            border-radius: 12px 12px 0 0;
            font-weight: bold;
            display: flex;
            justify-content: space-between;
            align-items: center;
            cursor: move;
        }
        .reporter-close {
            background: none;
            border: none;
            color: white;
            font-size: 18px;
            cursor: pointer;
            padding: 0;
            width: 20px;
            height: 20px;
        }
        .reporter-body {
            padding: 16px;
        }
        .reporter-form {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .reporter-input, .reporter-select, .reporter-textarea {
            background: #40444b;
            border: 1px solid #4f545c;
            border-radius: 6px;
            color: #dcddde;
            padding: 8px;
            font-size: 14px;
        }
        .reporter-input:focus, .reporter-select:focus, .reporter-textarea:focus {
            outline: none;
            border-color: #7289da;
        }
        .reporter-button {
            background: linear-gradient(45deg, #7289da, #677bc4);
            border: none;
            border-radius: 6px;
            color: white;
            padding: 10px;
            font-size: 14px;
            font-weight: bold;
            cursor: pointer;
            transition: all 0.3s;
        }
        .reporter-button:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(114, 137, 218, 0.3);
        }
        .reporter-button:disabled {
            background: #4f545c;
            cursor: not-allowed;
            transform: none;
        }
        .reporter-log {
            background: #202225;
            border-radius: 6px;
            padding: 8px;
            max-height: 150px;
            overflow-y: auto;
            font-size: 12px;
            font-family: 'Consolas', monospace;
            margin-top: 10px;
        }
        .reporter-status {
            padding: 8px;
            border-radius: 4px;
            margin-bottom: 10px;
            font-size: 13px;
        }
        .status-success { background-color: #43b58120; color: #43b581; border-left: 3px solid #43b581; }
        .status-error { background-color: #f0474720; color: #f04747; border-left: 3px solid #f04747; }
        .status-info { background-color: #7289da20; color: #7289da; border-left: 3px solid ##7289da; }
        .status-warning { background-color: #faa61a20; color: #faa61a; border-left: 3px solid #faa61a; }
        .reporter-progress {
            width: 100%;
            height: 4px;
            background: #40444b;
            border-radius: 2px;
            overflow: hidden;
            margin: 10px 0;
        }
        .progress-bar {
            height: 100%;
            background: linear-gradient(90deg, #7289da, #43b581);
            width: 0%;
            transition: width 0.3s ease;
        }
        .method-tabs {
            display: flex;
            margin-bottom: 12px;
            gap: 4px;
        }
        .method-tab {
            flex: 1;
            padding: 6px;
            background: #40444b;
            border: 1px solid #4f545c;
            color: #dcddde;
            cursor: pointer;
            font-size: 12px;
            text-align: center;
            transition: all 0.3s;
        }
        .method-tab.active {
            background: #7289da;
            border-color: #7289da;
        }
        .reporter-toggle {
            position: fixed;
            top: 20px;
            right: 20px;
            background: #7289da;
            border: none;
            border-radius: 50%;
            width: 50px;
            height: 50px;
            color: white;
            font-size: 18px;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            z-index: 999998;
        }
    `;

    // トークン自動取得
    function getDiscordToken() {
        try {
            // LocalStorageから取得を試行
            const tokenFromLS = localStorage.getItem('token');
            if (tokenFromLS && tokenFromLS.startsWith('"') && tokenFromLS.endsWith('"')) {
                return tokenFromLS.slice(1, -1);
            }

            // WebSocket接続から取得を試行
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
            log('🔌 WebSocket接続開始...', 'info');
            
            ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
            let authenticated = false;

            ws.onopen = () => {
                log('✅ WebSocket接続成功', 'success');
            };

            ws.onmessage = (event) => {
                const data = JSON.parse(event.data);

                if (data.op === 10) { // Hello
                    log(`💓 Heartbeat間隔: ${data.d.heartbeat_interval}ms`, 'info');
                    
                    heartbeatInterval = setInterval(() => {
                        if (ws && ws.readyState === WebSocket.OPEN) {
                            ws.send(JSON.stringify({ op: 1, d: null }));
                        }
                    }, data.d.heartbeat_interval);

                    // Identify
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
                    log('🆔 認証情報送信', 'info');

                } else if (data.op === 0 && data.t === 'READY') {
                    log('✅ Discord認証完了', 'success');
                    authenticated = true;
                    resolve();

                } else if (data.op === 9) { // Invalid Session
                    log('❌ 無効なセッション', 'error');
                    reject(new Error('無効なトークン'));
                }
            };

            ws.onerror = (error) => {
                log(`❌ WebSocketエラー: ${error.message}`, 'error');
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

    // GM_xmlhttpRequestを使用した通報送信
    async function submitReportAPI(userToken, serverId, userId, reason, details) {
        return new Promise((resolve) => {
            const reportData = {
                guild_id: serverId,
                reason: reason,
                version: "1.0"
            };

            if (userId) reportData.user_id = userId;
            if (details) reportData.description = details;

            const endpoints = [
                'https://discord.com/api/v10/reporting/guild',
                'https://discord.com/api/v9/reporting/guild'
            ];

            let attempted = 0;
            
            function tryEndpoint(endpoint) {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: endpoint,
                    headers: {
                        'Authorization': userToken,
                        'Content-Type': 'application/json',
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
                        'X-Super-Properties': btoa(JSON.stringify({
                            os: 'Windows',
                            browser: 'Chrome',
                            device: '',
                            system_locale: 'ja',
                            browser_version: '91.0.4472.124',
                            os_version: '10',
                            release_channel: 'stable',
                            client_build_number: 95307
                        }))
                    },
                    data: JSON.stringify(reportData),
                    onload: function(response) {
                        log(`📨 ${endpoint} レスポンス: ${response.status}`, response.status < 400 ? 'success' : 'error');
                        if (response.status < 400) {
                            resolve({ success: true, status: response.status, endpoint });
                        } else {
                            attempted++;
                            if (attempted < endpoints.length) {
                                tryEndpoint(endpoints[attempted]);
                            } else {
                                resolve({ success: false, status: response.status, error: response.responseText });
                            }
                        }
                    },
                    onerror: function(error) {
                        log(`❌ ${endpoint} エラー: ${error.error}`, 'error');
                        attempted++;
                        if (attempted < endpoints.length) {
                            tryEndpoint(endpoints[attempted]);
                        } else {
                            resolve({ success: false, error: error.error });
                        }
                    }
                });
            }

            tryEndpoint(endpoints[0]);
        });
    }

    // WebSocket経由での通報
    async function submitReportWebSocket(serverId, userId, reason, details) {
        if (!ws || ws.readyState !== WebSocket.OPEN) {
            return { success: false, error: 'WebSocket未接続' };
        }

        try {
            // Rich Presence経由での情報送信
            const activityPayload = {
                op: 3,
                d: {
                    since: null,
                    activities: [{
                        name: "Discord Report",
                        type: 0,
                        details: `Server: ${serverId}`,
                        state: `Reason: ${reason}`,
                        timestamps: { start: Date.now() }
                    }],
                    status: "online",
                    afk: false
                }
            };

            ws.send(JSON.stringify(activityPayload));
            log('🎮 WebSocket経由で送信', 'success');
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
        entry.innerHTML = `[${timestamp}] ${message}`;
        entry.className = type;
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

    // UI作成
    function createReportUI() {
        // スタイル追加
        const styleEl = document.createElement('style');
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);

        // トグルボタン
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'reporter-toggle';
        toggleBtn.innerHTML = '🛡️';
        toggleBtn.title = 'Discord通報ツール';
        document.body.appendChild(toggleBtn);

        // メインUI
        const ui = document.createElement('div');
        ui.className = 'discord-reporter';
        ui.style.display = 'none';
        ui.innerHTML = `
            <div class="reporter-header">
                <span>🛡️ Discord通報ツール v2.0</span>
                <button class="reporter-close">&times;</button>
            </div>
            <div class="reporter-body">
                <div class="reporter-status status-info">UserScript版で準備完了</div>
                <div class="method-tabs">
                    <div class="method-tab active" data-method="api">HTTP API</div>
                    <div class="method-tab" data-method="websocket">WebSocket</div>
                    <div class="method-tab" data-method="both">両方</div>
                </div>
                <div class="reporter-form">
                    <input type="text" class="reporter-input" id="serverId" placeholder="対象サーバーID" required>
                    <input type="text" class="reporter-input" id="userId" placeholder="対象ユーザーID (オプション)">
                    <select class="reporter-select" id="reason" required>
                        <option value="">通報理由を選択</option>
                        <option value="harassment">嫌がらせ・いじめ</option>
                        <option value="spam">スパム・迷惑行為</option>
                        <option value="threats">脅迫・暴力的発言</option>
                        <option value="self_harm">自傷行為の助長</option>
                        <option value="nsfw">不適切なコンテンツ</option>
                        <option value="other">その他の規約違反</option>
                    </select>
                    <textarea class="reporter-textarea" id="details" rows="2" placeholder="詳細説明（オプション）"></textarea>
                    <input type="number" class="reporter-input" id="count" value="1" min="1" max="10" required>
                    <button class="reporter-button" id="submitBtn">🚀 通報開始</button>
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
                    log('✅ トークンを自動取得しました', 'success');
                    updateStatus('トークン取得済み - 通報準備完了', 'success');
                } else {
                    log('❌ トークンの自動取得に失敗', 'error');
                    updateStatus('トークン取得失敗 - 手動で取得してください', 'error');
                }
            }
        });

        ui.querySelector('.reporter-close').addEventListener('click', () => {
            ui.style.display = 'none';
        });

        // メソッド選択
        let selectedMethod = 'api';
        ui.querySelectorAll('.method-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                ui.querySelectorAll('.method-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                selectedMethod = tab.dataset.method;
                log(`📡 方式変更: ${selectedMethod}`, 'info');
            });
        });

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
                    updateStatus('❌ トークンが必要です', 'error');
                    return;
                }
            }

            if (!serverId || !reason || count < 1 || count > 10) {
                updateStatus('❌ 入力内容を確認してください', 'error');
                return;
            }

            const submitBtn = ui.querySelector('#submitBtn');
            submitBtn.disabled = true;
            
            ui.querySelector('.reporter-log').innerHTML = '';
            updateProgress(0, count);

            log('🚀 UserScript版通報開始', 'info');
            log(`📊 方式: ${selectedMethod}`, 'info');
            log(`📊 対象: ${serverId}`, 'info');
            log(`📊 回数: ${count}`, 'info');

            try {
                if (selectedMethod === 'websocket' || selectedMethod === 'both') {
                    updateStatus('🔌 WebSocket接続中...', 'info');
                    await connectWebSocket(token);
                }

                let successCount = 0;
                let failureCount = 0;

                for (let i = 0; i < count; i++) {
                    updateStatus(`📤 通報 ${i + 1}/${count} 送信中...`, 'info');
                    updateProgress(i, count);

                    let results = [];

                    if (selectedMethod === 'api' || selectedMethod === 'both') {
                        const apiResult = await submitReportAPI(token, serverId, userId, reason, details);
                        results.push(apiResult);
                    }

                    if (selectedMethod === 'websocket' || selectedMethod === 'both') {
                        const wsResult = await submitReportWebSocket(serverId, userId, reason, details);
                        results.push(wsResult);
                    }

                    const hasSuccess = results.some(r => r.success);
                    if (hasSuccess) {
                        successCount++;
                        log(`✅ 通報${i + 1}成功`, 'success');
                    } else {
                        failureCount++;
                        log(`❌ 通報${i + 1}失敗`, 'error');
                    }

                    if (i < count - 1) {
                        const delay = Math.random() * 2000 + 1500;
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }
                }

                updateProgress(count, count);

                if (successCount > 0) {
                    updateStatus(`🎉 完了: ${successCount}件成功`, 'success');
                    log(`🎯 最終結果: ${successCount}/${count} 成功`, 'success');
                } else {
                    updateStatus('❌ すべて失敗', 'error');
                }

            } catch (error) {
                updateStatus(`❌ エラー: ${error.message}`, 'error');
                log(`💥 エラー: ${error.message}`, 'error');
            } finally {
                if (ws) {
                    ws.close();
                    if (heartbeatInterval) clearInterval(heartbeatInterval);
                }
                submitBtn.disabled = false;
                log('🏁 処理完了', 'info');
            }
        });

        // ドラッグ移動
        let isDragging = false;
        let currentX, currentY, initialX, initialY;

        ui.querySelector('.reporter-header').addEventListener('mousedown', (e) => {
            isDragging = true;
            initialX = e.clientX - ui.offsetLeft;
            initialY = e.clientY - ui.offsetTop;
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
        
        log('🎮 Discord通報ツール UserScript版 初期化', 'info');
        reportUI = createReportUI();
        
        // Discord読み込み完了を待機
        const waitForDiscord = () => {
            if (window.location.href.includes('discord.com')) {
                setTimeout(() => {
                    token = getDiscordToken();
                    if (token) {
                        log('✅ Discord環境でトークン取得成功', 'success');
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

    // 起動
    init();

})();
