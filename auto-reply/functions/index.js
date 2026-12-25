const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineString } = require("firebase-functions/params");
const { sweep } = require("./sweep");

const url = defineString("AUTO_REPLY_URL", { description: "Address of the auto reply web app, for example https://reply.example.com" });
const secret = defineSecret("AUTO_REPLY_WORKER_SECRET");

// Vercel's Hobby plan runs scheduled jobs once a day, which is too rare for retries.
exports.autoReplySweep = onSchedule(
  { schedule: "every 1 minutes", region: "europe-west1", timeoutSeconds: 60, memory: "256MiB", maxInstances: 1, retryCount: 0, secrets: [secret] },
  async () => { await sweep(url.value(), secret.value().trim()); },
);
