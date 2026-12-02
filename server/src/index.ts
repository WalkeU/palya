import path from "node:path";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import Database from "better-sqlite3";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const SqliteStoreFactory = require("better-sqlite3-session-store")(session);

import { seedSuperAdmin } from "./seed";
import { ensureCsrfToken, verifyCsrfToken } from "./middleware/csrf";
import { apiRateLimiter } from "./middleware/rateLimit";
import { authRouter } from "./routes/auth";
import { usersRouter } from "./routes/users";
import { customersRouter } from "./routes/customers";
import { tasksRouter } from "./routes/tasks";
import { membersRouter } from "./routes/members";
import { tagsRouter } from "./routes/tags";
import { notesRouter } from "./routes/notes";
import { linksRouter } from "./routes/links";
import { expensesRouter } from "./routes/expenses";
import { inventoryRouter } from "./routes/inventory";
import { settingsRouter } from "./routes/settings";
import { versionRouter } from "./routes/version";
import { healthzRouter } from "./routes/healthz";
import { changelogRouter } from "./routes/changelog";
import { tasksRepo } from "./repositories/tasks";
import { appSettingsRepo } from "./repositories/appSettings";

const DEV_SESSION_SECRET = "dev_secret_change_me";
const sessionSecret = process.env.SESSION_SECRET || DEV_SESSION_SECRET;
if (process.env.NODE_ENV === "production" && sessionSecret === DEV_SESSION_SECRET) {
  console.error(
    "SESSION_SECRET nincs beállítva (.env). Éles környezetben kötelező egy erős, egyedi értéket megadni - a szerver nem indul el ezzel az alapértelmezett titokkal."
  );
  process.exit(1);
}

seedSuperAdmin();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Trust X-Forwarded-* only from proxies on loopback/private networks, however
// many hops there are (e.g. Cloudflare in front of a local reverse proxy), so
// `secure: "auto"` cookie resolution below keeps working without a fixed hop
// count. Not `true`: that also trusts a client-supplied X-Forwarded-For, which
// would let anyone dodge the per-IP rate limits (express-rate-limit refuses it
// with ERR_ERL_PERMISSIVE_TRUST_PROXY). TRUST_PROXY in .env overrides this
// with any Express "trust proxy" value (hop count, IP/subnet list).
const trustProxyEnv = process.env.TRUST_PROXY?.trim();
app.set(
  "trust proxy",
  trustProxyEnv
    ? /^\d+$/.test(trustProxyEnv)
      ? Number(trustProxyEnv)
      : trustProxyEnv
    : "loopback, linklocal, uniquelocal"
);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
      },
    },
  })
);

// Before session/CSRF/rate limiting: monitor pings must stay stateless.
app.use("/healthz", healthzRouter);

app.use(express.json({ limit: "1mb" }));

const sessionDb = new Database(path.join(__dirname, "..", "..", "data", "app.db"));

app.use(
  session({
    store: new SqliteStoreFactory({
      client: sessionDb,
      expired: { clear: true, intervalMs: 900000 },
    }),
    name: "sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      // "lax" instead of "strict": a strict cookie is withheld on the
      // first top-level navigation into the site from outside it (e.g.
      // opening a bookmark/home-screen icon, or a link from another app) -
      // iOS Safari in particular can end up making that first request
      // with no session cookie, which looks like "got logged out on
      // reload". CSRF protection here comes from the separate token in
      // middleware/csrf.ts, not from cookie SameSite, so relaxing this is
      // safe.
      sameSite: "lax",
      // "auto": Secure attribute is set when the request is actually HTTPS
      // (directly, or via X-Forwarded-Proto from a trusted proxy).
      // A hardcoded `secure: true` would silently break sessions whenever
      // the app is reached over plain HTTP (e.g. proxy misconfigured, or
      // testing directly against the container).
      secure: "auto",
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  })
);

app.use("/api", apiRateLimiter);
app.use(ensureCsrfToken);
app.use("/api", (req, res, next) => verifyCsrfToken(req, res, next));

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/customers", customersRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/members", membersRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/notes", notesRouter);
app.use("/api/links", linksRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/inventory", inventoryRouter);
app.use("/api/settings", settingsRouter);
app.use("/api/version", versionRouter);
app.use("/api/changelog", changelogRouter);

// Auto-close "done" tasks that have sat there past the configurable
// threshold (settable in Beállítások) - runs on boot, then every 6 hours.
// Restorable via the task panel's own "Visszaállítás" button, so a missed
// or overly eager sweep is never destructive.
function runAutoCloseSweep() {
  const days = appSettingsRepo.getInt("autoCloseDays", 30);
  tasksRepo.autoCloseStale(days);
}
runAutoCloseSweep();
setInterval(runAutoCloseSweep, 1000 * 60 * 60 * 6);

const clientDist = path.join(__dirname, "..", "..", "client-dist");
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(clientDist, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Ügyfélkövető szerver fut a ${PORT} porton`);
});
