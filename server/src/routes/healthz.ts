import { Router } from "express";
import { db } from "../db";
import { APP_VERSION } from "./version";

// Unified health endpoint (same shape across the self-hosted apps):
// `{ ok, name, version }`, 503 when the database can't be queried.
// Mounted before session/CSRF/rate limiting so monitor pings don't create
// sessions or eat into the API budget. The version is already public via
// `/api/version`, so exposing it here adds nothing new. Never put secrets,
// paths or env values in this response.
export const healthzRouter = Router();

healthzRouter.get("/", (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    db.prepare("SELECT 1").get();
    res.json({ ok: true, name: "palya", version: APP_VERSION });
  } catch {
    res.status(503).json({ ok: false, name: "palya", version: APP_VERSION });
  }
});
