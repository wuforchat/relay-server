// 簡單的 WebSocket 轉發伺服器
// 功能：讓多個使用者連線，並依照 targetId 轉發封包（request / response）

const WebSocket = require('ws');

const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

// 記錄目前在線的使用者： userId -> ws 連線
const clients = new Map();

console.log(`WebSocket 伺服器已啟動，監聽埠號 ${PORT}`);

wss.on('connection', (ws) => {
  let currentUserId = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (e) {
      console.error('收到無法解析的訊息:', raw);
      return;
    }

    // 1. 註冊使用者 ID
    if (msg.type === 'register') {
      currentUserId = msg.userId;
      clients.set(currentUserId, ws);
      console.log(`使用者上線: ${currentUserId}`);
      ws.send(JSON.stringify({ type: 'registered', userId: currentUserId }));
      broadcastOnlineList();
      return;
    }

    // 2. 轉發請求封包 (request) 給指定的 targetId
    if (msg.type === 'request') {
      const target = clients.get(msg.targetId);
      if (target && target.readyState === WebSocket.OPEN) {
        target.send(JSON.stringify({
          type: 'request',
          senderId: currentUserId,
          requestId: msg.requestId,
          payload: msg.payload
        }));
      } else {
        ws.send(JSON.stringify({
          type: 'error',
          requestId: msg.requestId,
          message: `對象 ${msg.targetId} 不在線上`
        }));
      }
      return;
    }

    // 3. 轉發回應封包 (response) 給原始發送者
    if (msg.type === 'response') {
      const target = clients.get(msg.targetId);
      if (target && target.readyState === WebSocket.OPEN) {
        target.send(JSON.stringify({
          type: 'response',
          senderId: currentUserId,
          requestId: msg.requestId,
          result: msg.result
        }));
      }
      return;
    }
  });

  ws.on('close', () => {
    if (currentUserId) {
      clients.delete(currentUserId);
      console.log(`使用者離線: ${currentUserId}`);
      broadcastOnlineList();
    }
  });
});

function broadcastOnlineList() {
  const list = Array.from(clients.keys());
  const msg = JSON.stringify({ type: 'online_list', users: list });
  for (const ws of clients.values()) {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  }
}
