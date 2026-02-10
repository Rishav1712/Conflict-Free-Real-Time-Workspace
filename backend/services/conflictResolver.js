function detectConflictFields({ existing, incoming }) {
  const conflictFields = [];

  const compareField = (field) => {
    if (typeof incoming[field] !== "undefined" && incoming[field] !== existing[field]) {
      conflictFields.push(field);
    }
  };

  compareField("title");
  compareField("content");
  compareField("parentId");
  compareField("deleted");

  if (incoming.position) {
    const samePos =
      existing.position &&
      existing.position.x === incoming.position.x &&
      existing.position.y === incoming.position.y;
    if (!samePos) {
      conflictFields.push("position");
    }
  }

  return conflictFields;
}

function mergeNode({ existing, incoming, clientId }) {
  const conflictFields = detectConflictFields({ existing, incoming });

  const merged = {
    ...existing,
    ...incoming,
    metadata: {
      ...(existing.metadata || {}),
      ...(incoming.metadata || {}),
      lastClient: clientId
    }
  };

  return { merged, conflict: conflictFields.length > 0, conflictFields };
}

function resolveUpdate({ existing, incoming, baseVersion, clientId }) {
  const normalizedBase = Number.isFinite(baseVersion) ? baseVersion : existing.version;
  const isConflict = normalizedBase < existing.version;
  if (!isConflict) {
    return {
      merged: {
        ...existing,
        ...incoming,
        metadata: {
          ...(existing.metadata || {}),
          ...(incoming.metadata || {}),
          lastClient: clientId
        }
      },
      conflict: false,
      conflictFields: []
    };
  }

  return mergeNode({ existing, incoming, clientId });
}

module.exports = {
  resolveUpdate
};
