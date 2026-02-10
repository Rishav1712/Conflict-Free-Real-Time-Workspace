function buildNodesPipeline({ since } = {}) {
  const pipeline = [];

  if (since) {
    const sinceDate = new Date(since);
    if (!Number.isNaN(sinceDate.getTime())) {
      pipeline.push({ $match: { updatedAt: { $gte: sinceDate } } });
    }
  }

  pipeline.push({
    $project: {
      _id: 1,
      title: 1,
      content: 1,
      parentId: 1,
      position: 1,
      version: 1,
      deleted: 1,
      metadata: 1,
      createdAt: 1,
      updatedAt: 1
    }
  });

  return pipeline;
}

function buildTreePipeline({ rootId, includeDeleted = false, maxDepth = 32 } = {}) {
  const matchStage = rootId ? { _id: rootId } : { parentId: null };
  const restrict = includeDeleted ? {} : { deleted: false };

  const pipeline = [
    { $match: matchStage },
    {
      $graphLookup: {
        from: "nodes",
        startWith: "$_id",
        connectFromField: "_id",
        connectToField: "parentId",
        as: "descendants",
        maxDepth,
        depthField: "depth",
        restrictSearchWithMatch: restrict
      }
    },
    {
      $project: {
        nodes: { $concatArrays: [["$$ROOT"], "$descendants"] }
      }
    },
    { $unwind: "$nodes" },
    { $replaceRoot: { newRoot: "$nodes" } }
  ];

  if (!includeDeleted) {
    pipeline.push({ $match: { deleted: false } });
  }

  pipeline.push({
    $project: {
      _id: 1,
      title: 1,
      content: 1,
      parentId: 1,
      position: 1,
      version: 1,
      deleted: 1,
      metadata: 1,
      createdAt: 1,
      updatedAt: 1
    }
  });

  return pipeline;
}

module.exports = {
  buildNodesPipeline,
  buildTreePipeline
};
