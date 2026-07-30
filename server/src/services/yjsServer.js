import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { WebSocketServer } from "ws";
import jwt from "jsonwebtoken";
import { isSessionParticipant, getSessionInfo, clearSession } from "./sessionRegistry.js";
import { notifyPartnerLeft } from "./sessionNotifier.js";
import Session from "../models/Session.js";

const YJS_PATH_PREFIX = "/yjs/";
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PING_INTERVAL_MS = 30000;

const docs = new Map();
let ioInstance = null;

class SharedDoc extends Y.Doc {
  constructor(name) {
    super({ gc: true });
    this.name = name;
    this.conns = new Map();
    this.awareness = new awarenessProtocol.Awareness(this);
    this.awareness.setLocalState(null);

    this.awareness.on("update", ({ added, updated, removed }, conn) => {
      const changedClients = added.concat(updated, removed);

      if (conn !== null) {
        const connControlledIds = this.conns.get(conn);
        if (connControlledIds) {
          added.concat(updated).forEach((clientId) => connControlledIds.add(clientId));
          removed.forEach((clientId) => connControlledIds.delete(clientId));
        }
      }

      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, changedClients),
      );
      const message = encoding.toUint8Array(encoder);
      this.conns.forEach((_, c) => send(this, c, message));
    });

    this.on("update", (update) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const message = encoding.toUint8Array(encoder);
      this.conns.forEach((_, conn) => send(this, conn, message));
    });
  }
}

function getDoc(docName) {
  let doc = docs.get(docName);
  if (!doc) {
    doc = new SharedDoc(docName);
    docs.set(docName, doc);
  }
  return doc;
}

function send(doc, conn, message) {
  if (conn.readyState !== conn.CONNECTING && conn.readyState !== conn.OPEN) {
    closeConn(doc, conn);
    return;
  }

  try {
    conn.send(message, (err) => {
      if (err) closeConn(doc, conn);
    });
  } catch {
    closeConn(doc, conn);
  }
}

async function endSession(doc) {
  const info = getSessionInfo(doc.name);
  if (!info) return;

  clearSession(doc.name);

  const finalCode = doc.getText("monaco").toString();
  const status = finalCode.trim().length === 0 ? "abandoned" : "completed";

  try {
    await Session.create({
      participants: Array.from(info.participants),
      language: info.language,
      startedAt: info.startedAt,
      endedAt: new Date(),
      finalCode,
      status,
    });
  } catch (err) {
    console.error("Failed to persist session:", err.message);
  }
}

function closeConn(doc, conn) {
  if (!doc.conns.has(conn)) return;

  const controlledIds = doc.conns.get(conn);
  doc.conns.delete(conn);
  awarenessProtocol.removeAwarenessStates(doc.awareness, Array.from(controlledIds), null);

  if (ioInstance && conn.userId) {
    notifyPartnerLeft(ioInstance, doc.name, conn.userId);
  }

  if (doc.conns.size === 0) {
    docs.delete(doc.name);
    endSession(doc).catch((err) => console.error("Failed to end session:", err.message));
  }

  conn.close();
}

function handleMessage(conn, doc, data) {
  const decoder = decoding.createDecoder(data);
  const encoder = encoding.createEncoder();
  const messageType = decoding.readVarUint(decoder);

  switch (messageType) {
    case MESSAGE_SYNC:
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, doc, conn);
      if (encoding.length(encoder) > 1) {
        send(doc, conn, encoding.toUint8Array(encoder));
      }
      break;
    case MESSAGE_AWARENESS:
      awarenessProtocol.applyAwarenessUpdate(doc.awareness, decoding.readVarUint8Array(decoder), conn);
      break;
    default:
      break;
  }
}

function setupConnection(conn, docName) {
  conn.binaryType = "arraybuffer";
  const doc = getDoc(docName);
  doc.conns.set(conn, new Set());

  conn.on("message", (data) => handleMessage(conn, doc, new Uint8Array(data)));

  let pongReceived = true;
  const pingInterval = setInterval(() => {
    if (!pongReceived) {
      closeConn(doc, conn);
      clearInterval(pingInterval);
      return;
    }

    if (doc.conns.has(conn)) {
      pongReceived = false;
      try {
        conn.ping();
      } catch {
        closeConn(doc, conn);
        clearInterval(pingInterval);
      }
    }
  }, PING_INTERVAL_MS);

  conn.on("close", () => {
    closeConn(doc, conn);
    clearInterval(pingInterval);
  });

  conn.on("pong", () => {
    pongReceived = true;
  });

  const syncEncoder = encoding.createEncoder();
  encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(syncEncoder, doc);
  send(doc, conn, encoding.toUint8Array(syncEncoder));

  const awarenessStates = doc.awareness.getStates();
  if (awarenessStates.size > 0) {
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(doc.awareness, Array.from(awarenessStates.keys())),
    );
    send(doc, conn, encoding.toUint8Array(awarenessEncoder));
  }
}

export function attachYjsServer(httpServer, io) {
  ioInstance = io;
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (request, socket, head) => {
    const { pathname, searchParams } = new URL(request.url, "http://internal");

    if (!pathname.startsWith(YJS_PATH_PREFIX)) return;

    const sessionId = pathname.slice(YJS_PATH_PREFIX.length);
    const token = searchParams.get("token");

    let userId;
    try {
      userId = jwt.verify(token, process.env.JWT_SECRET).sub;
    } catch {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    if (!isSessionParticipant(sessionId, userId)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.userId = userId;
      setupConnection(ws, sessionId);
    });
  });
}
