import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import Session from "../models/Session.js";

const router = Router();

router.use(requireAuth);

router.get("/history", async (req, res) => {
  try {
    const sessions = await Session.find({ participants: req.userId })
      .sort({ endedAt: -1 })
      .select("-finalCode");
    return res.json({ sessions });
  } catch (err) {
    console.error("Session history error:", err.message);
    return res.status(500).json({ error: "something went wrong, please try again" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);

    if (!session || !session.participants.some((id) => id.toString() === req.userId)) {
      return res.status(404).json({ error: "session not found" });
    }

    return res.json({ session });
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(404).json({ error: "session not found" });
    }
    console.error("Get session error:", err.message);
    return res.status(500).json({ error: "something went wrong, please try again" });
  }
});

export default router;
