const mongoose = require("mongoose");

const PositionSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true, default: 0 },
    y: { type: Number, required: true, default: 0 }
  },
  { _id: false }
);

const NodeSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, default: "" },
    parentId: { type: String, default: null },
    position: { type: PositionSchema, default: () => ({ x: 0, y: 0 }) },
    version: { type: Number, default: 0 },
    deleted: { type: Boolean, default: false },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

NodeSchema.index({ parentId: 1 });
NodeSchema.index({ updatedAt: 1 });
NodeSchema.index({ deleted: 1 });

module.exports = mongoose.model("Node", NodeSchema);
