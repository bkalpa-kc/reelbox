import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import sourcesRouter from "./routes/sources.js";
import tmdbRouter from "./routes/tmdb.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5500,http://127.0.0.1:5500";

app.disable("x-powered-by");
app.use(cors({
  origin: allowedOrigin.split(",").map(value => value.trim()),
  methods: ["GET", "OPTIONS"],
  allowedHeaders: ["Content-Type"]
}));
app.use(express.json({ limit: "10kb" }));
// TMDB proxy: the home page fires ~100 calls at once, so it gets a higher limit
app.use("/api/tmdb", rateLimit({
  windowMs: 60_000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));
app.use("/api/sources", rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "reelbox-source-api" });
});

app.use("/api/sources", sourcesRouter);
app.use("/api/tmdb", tmdbRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({
    success: false,
    error: "Internal server error"
  });
});

app.listen(port, () => {
  console.log(`Reelbox source API listening on http://localhost:${port}`);
});
