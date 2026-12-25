// Sends a made-up, signed Facebook comment to the app started by `npm run dev:local`. Works with localhost only.
//   node scripts/send-test-comment.mjs "شن سعرها؟"
import { createHmac } from "node:crypto";
const text = process.argv[2] ?? "شن سعرها؟", id = `p1_t${Date.now()}`;
const body = JSON.stringify({ object: "page", entry: [{ id: "1001", time: Math.floor(Date.now() / 1000), changes: [{ field: "feed", value: { item: "comment", verb: "add", comment_id: id, post_id: "p1", parent_id: "p1", from: { id: `test${Date.now()}`, name: "Local test" }, message: text, created_time: Math.floor(Date.now() / 1000) } }] }] });
const r = await fetch("http://localhost:3100/api/meta/webhooks", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + createHmac("sha256", "local-only-app-secret").update(body).digest("hex") }, body });
console.log(r.status, await r.text(), id);
