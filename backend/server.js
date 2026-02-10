require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const { WebSocketServer } = require("ws");
const graphRoutes = require("./routes/graph");
const { applyOperation, ensureLostFoundNode } = require("./services/graphOperations");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/graph", graphRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

function encodeMessage(payload) {
  return Buffer.from(JSON.stringify(payload));
}

function parseMessage(data) {
  try {
    if (Buffer.isBuffer(data)) {
      return JSON.parse(data.toString("utf8"));
    }
    if (data instanceof ArrayBuffer) {
      return JSON.parse(Buffer.from(data).toString("utf8"));
    }
    if (typeof data === "string") {
      return JSON.parse(data);
    }
  } catch (error) {
    return null;
  }
  return null;
}

function broadcast(payload) {
  const message = encodeMessage(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}

wss.on("connection", (ws) => {
  ws.send(encodeMessage({ type: "connected", ts: Date.now() }));

  ws.on("message", async (data) => {
    const message = parseMessage(data);
    if (!message) return;

    if (message.type === "ping") {
      ws.send(encodeMessage({ type: "pong", ts: Date.now() }));
      return;
    }

    if (message.type !== "op") {
      return;
    }

    try {
      const result = await applyOperation({
        opType: message.opType,
        nodeId: message.nodeId,
        data: message.data,
        baseVersion: message.baseVersion,
        clientId: message.clientId || "ws",
        opId: message.opId || null
      });

      ws.send(
        encodeMessage({
          type: "ack",
          opId: message.opId,
          ok: result.ok,
          error: result.error || null,
          node: result.node || null,
          conflict: result.conflict || false,
          conflictFields: result.conflictFields || [],
          reparented: result.reparented || false
        })
      );

      if (result.ok) {
        broadcast({
          type: "applied",
          opType: message.opType,
          node: result.node,
          clientId: message.clientId || "ws",
          conflict: result.conflict || false,
          conflictFields: result.conflictFields || [],
          reparented: result.reparented || false
        });
      }
    } catch (error) {
      ws.send(
        encodeMessage({
          type: "ack",
          opId: message.opId,
          ok: false,
          error: error.message
        })
      );
    }
  });
});

async function start() {
  await mongoose.connect(process.env.MONGODB_URI);
  await ensureLostFoundNode();
  const port = process.env.PORT || 4000;
  server.listen(port, () => {
    console.log(`Server running on ${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
