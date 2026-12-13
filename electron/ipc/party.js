// CJ Stream - watch party (cross-platform sync protocol over WebSocket)
// Protocol (JSON): {type:"hello"|"state"|"chat"|"participants", ...}
// Any client (desktop now, Android/iOS later) can speak it: ws://host:port
const { ipcMain } = require("electron");
const { WebSocketServer, WebSocket } = require("ws");

let wss = null;
let port = null;
let socket = null;
let getMainWindow = () => null;
const clients = new Set();

const emit = (payload) => {
  const mw = getMainWindow();
  if (mw && !mw.isDestroyed()) mw.webContents.send("party-event", payload);
};

function broadcast(msg, except = null) {
  const raw = JSON.stringify(msg);
  for (const c of clients) {
    if (c !== except && c.readyState === WebSocket.OPEN) c.send(raw);
  }
}

function startServer() {
  return new Promise((resolve) => {
    if (wss) return resolve({ ok: true, port });
    wss = new WebSocketServer({ port: 0, host: "0.0.0.0" });
    wss.on("listening", () => {
      port = wss.address().port;
      resolve({ ok: true, port });
    });
    wss.on("connection", (ws) => {
      clients.add(ws);
      ws.on("message", (data) => {
        try {
          const msg = JSON.parse(data.toString());
          emit({ type: "remote", msg });
          broadcast(msg, ws); // relay to the other participants
        } catch {}
      });
      ws.on("close", () => {
        clients.delete(ws);
        emit({ type: "participants", count: clients.size + 1 });
        broadcast({ type: "participants", count: clients.size + 1 });
      });
      emit({ type: "participants", count: clients.size + 1 });
      broadcast({ type: "participants", count: clients.size + 1 });
    });
    wss.on("error", (e) => resolve({ ok: false, error: e.message }));
  });
}

function register(options = {}) {
  getMainWindow = options.getMainWindow || (() => null);

  ipcMain.handle("party:start", async () => startServer());
  ipcMain.handle("party:join", async (_, { host, port: p, name }) => {
    return new Promise((resolve) => {
      try {
        socket = new WebSocket(`ws://${host}:${p}`);
        socket.on("open", () => {
          socket.send(JSON.stringify({ type: "hello", name: name || "Guest" }));
          resolve({ ok: true });
        });
        socket.on("message", (data) => {
          try {
            emit({ type: "remote", msg: JSON.parse(data.toString()) });
          } catch {}
        });
        socket.on("close", () => emit({ type: "disconnected" }));
        socket.on("error", (e) => resolve({ ok: false, error: e.message }));
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  });
  ipcMain.handle("party:send", (_, msg) => {
    if (wss) broadcast(msg); // host: relay to all guests
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg)); // guest: to host
    return { ok: true };
  });
  ipcMain.handle("party:leave", () => {
    try {
      socket?.close();
    } catch {}
    socket = null;
    if (wss) {
      for (const c of clients) c.close();
      clients.clear();
      wss.close();
      wss = null;
      port = null;
    }
    return { ok: true };
  });
}

module.exports = { register };
