const { v4: uuid } = require("uuid");
const NodeModel = require("../models/Node");
const ChangeLog = require("../models/ChangeLog");
const { resolveUpdate } = require("./conflictResolver");

const LOST_FOUND_ID = "lost-found";

async function ensureLostFoundNode() {
  let node = await NodeModel.findById(LOST_FOUND_ID);
  if (!node) {
    node = await NodeModel.create({
      _id: LOST_FOUND_ID,
      title: "Lost & Found",
      content: "Nodes moved here when their parent is missing.",
      parentId: null,
      position: { x: 80, y: 80 },
      metadata: { system: true, type: "lost-found" },
      version: 0,
      deleted: false
    });
  }
  return node;
}

async function normalizeParent(parentId) {
  if (!parentId) {
    return { parentId: null, reparented: false, lostParentId: null };
  }

  const parent = await NodeModel.findById(parentId);
  if (!parent || parent.deleted) {
    await ensureLostFoundNode();
    return { parentId: LOST_FOUND_ID, reparented: true, lostParentId: parentId };
  }

  return { parentId, reparented: false, lostParentId: null };
}

function enrichMetadata(metadata, { lostParentId }) {
  if (!lostParentId) return metadata || {};
  return {
    ...(metadata || {}),
    lostParentId,
    resolvedAt: new Date().toISOString()
  };
}

async function applyCreate({ nodeId, data = {}, clientId = "ws", opId = null }) {
  const id = nodeId || uuid();
  const parentCheck = await normalizeParent(data.parentId || null);

  const payload = {
    _id: id,
    title: data.title || "Untitled",
    content: data.content || "",
    parentId: parentCheck.parentId,
    position: data.position || { x: 0, y: 0 },
    metadata: enrichMetadata(data.metadata, parentCheck),
    version: 0,
    deleted: false
  };

  const node = await NodeModel.create(payload);

  await ChangeLog.create({
    opId,
    nodeId: id,
    opType: "create",
    payload: node.toObject(),
    clientId,
    baseVersion: 0,
    serverVersion: 0,
    conflict: parentCheck.reparented,
    conflictFields: parentCheck.reparented ? ["parentId"] : []
  });

  return {
    ok: true,
    node,
    conflict: parentCheck.reparented,
    conflictFields: parentCheck.reparented ? ["parentId"] : [],
    reparented: parentCheck.reparented
  };
}

async function applyUpdate({ nodeId, data = {}, baseVersion, clientId = "ws", opId = null }) {
  const existing = await NodeModel.findById(nodeId);
  if (!existing) {
    return { ok: false, error: "Node not found" };
  }

  let incoming = { ...data };
  let parentCheck = { reparented: false, lostParentId: null, parentId: existing.parentId };

  if (Object.prototype.hasOwnProperty.call(incoming, "parentId")) {
    parentCheck = await normalizeParent(incoming.parentId);
    incoming.parentId = parentCheck.parentId;
    incoming.metadata = enrichMetadata(incoming.metadata, parentCheck);
  }

  const { merged, conflict, conflictFields } = resolveUpdate({
    existing: existing.toObject(),
    incoming,
    baseVersion,
    clientId
  });

  const extraFields = parentCheck.reparented ? ["parentId"] : [];
  const mergedConflictFields = Array.from(new Set([...conflictFields, ...extraFields]));

  const updated = await NodeModel.findByIdAndUpdate(
    nodeId,
    { ...merged, version: existing.version + 1 },
    { new: true }
  );

  await ChangeLog.create({
    opId,
    nodeId,
    opType: "update",
    payload: incoming,
    clientId,
    baseVersion: Number.isFinite(baseVersion) ? baseVersion : existing.version,
    serverVersion: updated.version,
    conflict: conflict || parentCheck.reparented,
    conflictFields: mergedConflictFields
  });

  return {
    ok: true,
    node: updated,
    conflict: conflict || parentCheck.reparented,
    conflictFields: mergedConflictFields,
    reparented: parentCheck.reparented
  };
}

async function applyDelete({ nodeId, baseVersion, clientId = "ws", opId = null }) {
  const existing = await NodeModel.findById(nodeId);
  if (!existing) {
    return { ok: false, error: "Node not found" };
  }

  existing.deleted = true;
  existing.version += 1;
  await existing.save();

  await ChangeLog.create({
    opId,
    nodeId,
    opType: "delete",
    payload: { deleted: true },
    clientId,
    baseVersion: Number.isFinite(baseVersion) ? baseVersion : existing.version - 1,
    serverVersion: existing.version,
    conflict: false,
    conflictFields: []
  });

  return { ok: true, node: existing, conflict: false, conflictFields: [] };
}

async function applyOperation({ opType, nodeId, data, baseVersion, clientId, opId }) {
  switch (opType) {
    case "create":
      return applyCreate({ nodeId, data, clientId, opId });
    case "update":
    case "move":
      return applyUpdate({ nodeId, data, baseVersion, clientId, opId });
    case "delete":
      return applyDelete({ nodeId, baseVersion, clientId, opId });
    default:
      return { ok: false, error: "Unsupported op type" };
  }
}

module.exports = {
  applyOperation,
  ensureLostFoundNode,
  LOST_FOUND_ID
};
