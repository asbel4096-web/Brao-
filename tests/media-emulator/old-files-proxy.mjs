/** أمام محاكي التخزين (9195) على 9196: كل ملف في اسمه «unused» يظهر أقدم بأربعين يوماً، إلا في السلة. */
import http from "node:http";
http.createServer((req, res) => {
  const up = http.request({ host: "127.0.0.1", port: 9195, path: req.url, method: req.method, headers: req.headers }, (r) => {
    if (!/json/.test(r.headers["content-type"] ?? "")) return res.writeHead(r.statusCode, r.headers), r.pipe(res);
    const parts = [];
    r.on("data", (d) => parts.push(d));
    r.on("end", () => {
      let text = Buffer.concat(parts).toString();
      try {
        const older = (o) => {
          if (o?.name?.includes("unused") && !o.name.startsWith("media-trash/") && o.timeCreated)
            o.timeCreated = new Date(Date.parse(o.timeCreated) - 40 * 864e5).toISOString();
        };
        const body = JSON.parse(text);
        older(body);
        (body.items ?? []).forEach(older);
        text = JSON.stringify(body);
      } catch { /* ليس JSON */ }
      const headers = { ...r.headers, "content-length": Buffer.byteLength(text) };
      delete headers["transfer-encoding"];
      res.writeHead(r.statusCode, headers).end(text);
    });
  });
  up.on("error", () => res.writeHead(502).end());
  req.pipe(up);
}).listen(9196, "127.0.0.1", () => console.log("proxy on 9196"));
