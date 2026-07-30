import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }],
  problemId: { type: mongoose.Schema.Types.ObjectId, ref: "Problem" },
  language: { type: String, required: true },
  startedAt: { type: Date, required: true },
  endedAt: { type: Date, required: true },
  finalCode: { type: String, default: "" },
  status: {
    type: String,
    enum: ["active", "completed", "abandoned"],
    required: true,
  },
});

export default mongoose.model("Session", sessionSchema);
