const express = require("express");
const NodeModel = require("../models/Node");
const ChangeLog = require("../models/ChangeLog");
const { buildNodesPipeline, buildTreePipeline } = require("../utils/aggregationPipelines");
const { buildSnapshot } = require("../services/timeTravel");
const { applyOperation, ensureLostFoundNode } = require("../services/graphOperations");

const router = express.Router();

router.get("/nodes", async (req, res) => {
  try {
    const pipeline = buildNodesPipeline({ since: req.query.since });
    const nodes = await NodeModel.aggregate(pipeline).allowDiskUse(true);
    res.json({ nodes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/tree", async (req, res) => {
  try {
    await ensureLostFoundNode();
    const rootId = req.query.root || null;
    const pipeline = buildTreePipeline({ rootId });
    const nodes = await NodeModel.aggregate(pipeline).allowDiskUse(true);
    res.json({ nodes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/timeline", async (req, res) => {
  try {
    const result = await ChangeLog.aggregate([
      {
        $group: {
          _id: null,
          min: { $min: "$createdAt" },
          max: { $max: "$createdAt" }
        }
      }
    ]);

    if (!result.length) {
      const now = new Date();
      return res.json({ min: now, max: now });
    }

    res.json({ min: result[0].min, max: result[0].max });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/snapshot", async (req, res) => {
  try {
    const at = req.query.at;
    const snapshot = await buildSnapshot(at);
    res.json({ nodes: snapshot });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get("/changelog", async (req, res) => {
  try {
    const since = req.query.since ? new Date(req.query.since) : null;
    const query = since ? { createdAt: { $gte: since } } : {};
    const changes = await ChangeLog.find(query).sort({ createdAt: 1 }).lean();
    res.json({ changes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/nodes", async (req, res) => {
  try {
    const result = await applyOperation({
      opType: "create",
      nodeId: req.body._id,
      data: req.body,
      baseVersion: 0,
      clientId: req.body.clientId || "api",
      opId: req.body.opId || null
    });

    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }

    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch("/nodes/:id", async (req, res) => {
  try {
    const result = await applyOperation({
      opType: "update",
      nodeId: req.params.id,
      data: req.body,
      baseVersion: Number(req.body.baseVersion),
      clientId: req.body.clientId || "api",
      opId: req.body.opId || null
    });

    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/nodes/:id", async (req, res) => {
  try {
    const result = await applyOperation({
      opType: "delete",
      nodeId: req.params.id,
      baseVersion: Number(req.body.baseVersion),
      clientId: req.body.clientId || "api",
      opId: req.body.opId || null
    });

    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
