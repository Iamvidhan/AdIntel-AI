import express from "express";
import { collectMetaAdLibrary } from "./collector.js";

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);
const ENABLED = process.env.ENABLE_BROWSER_COLLECTION === "true";

app.get("/health", (_req, res) => {
  res.json({ status: "ok", browser_collection_enabled: ENABLED });
});

app.post("/collect", async (req, res) => {
  if (!ENABLED) {
    res.status(403).json({
      error: "Browser collection is disabled (ENABLE_BROWSER_COLLECTION=false). Explicit authorisation is required.",
    });
    return;
  }

  const { query } = req.body || {};
  if (!query || !query.query) {
    res.status(400).json({ error: "Missing search query." });
    return;
  }

  try {
    const result = await collectMetaAdLibrary(query);
    if (result.restricted) {
      res.status(403).json({
        error: result.reason || "Access restricted by target site.",
        restricted: true,
        items: [],
      });
      return;
    }
    res.json({
      engine: "playwright",
      query: query.query,
      items: result.items,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Browser collection failed";
    res.status(500).json({ error: msg });
  }
});

app.listen(PORT, () => {
  console.log(`Browser worker listening on port ${PORT} (enabled=${ENABLED})`);
});
