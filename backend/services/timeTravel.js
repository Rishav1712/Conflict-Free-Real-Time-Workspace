const ChangeLog = require("../models/ChangeLog");

async function buildSnapshot(atTime) {
  const timestamp = new Date(atTime);
  if (Number.isNaN(timestamp.getTime())) {
    throw new Error("Invalid time travel date");
  }

  const changes = await ChangeLog.find({ createdAt: { $lte: timestamp } })
    .sort({ createdAt: 1 })
    .lean();

  const nodes = new Map();

  for (const change of changes) {
    const existing = nodes.get(change.nodeId) || null;

    if (change.opType === "create") {
      nodes.set(change.nodeId, { ...change.payload, _id: change.nodeId, deleted: false });
      continue;
    }

    if (!existing) {
      continue;
    }

    if (change.opType === "update" || change.opType === "move") {
      nodes.set(change.nodeId, { ...existing, ...change.payload });
      continue;
    }

    if (change.opType === "delete") {
      nodes.set(change.nodeId, { ...existing, deleted: true });
    }
  }

  return Array.from(nodes.values());
}

module.exports = {
  buildSnapshot
};
