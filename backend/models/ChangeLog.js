const mongoose = require("mongoose");

const ChangeLogSchema = new mongoose.Schema(
  {
    opId: { type: String, default: null },
    nodeId: { type: String, required: true },
    opType: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    clientId: { type: String, default: "unknown" },
    baseVersion: { type: Number, default: 0 },
    serverVersion: { type: Number, default: 0 },
    conflict: { type: Boolean, default: false },
    conflictFields: { type: [String], default: [] }
  },
  { timestamps: true }
);

module.exports = mongoose.model("ChangeLog", ChangeLogSchema);
