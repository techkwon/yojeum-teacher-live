const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = "0.0.0.0";
const PORT = Number(process.env.PORT || 3000);

const ROOT_DIR = __dirname;
const DIST_DIR = path.join(ROOT_DIR, "dist");
const DATA_DIR = path.join(ROOT_DIR, "data");
const CONTENT_PATH = path.join(DATA_DIR, "content.json");
const STORE_PATH = path.join(DATA_DIR, "vote-store.json");
const COVER_PATH = path.join(ROOT_DIR, "표1_요즘 교사를 위한 에듀테크 수업 활용 가이드.jpg");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp"
};

function loadContent() {
  return JSON.parse(fs.readFileSync(CONTENT_PATH, "utf8"));
}

function ensureStore() {
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(
      STORE_PATH,
      JSON.stringify(
        {
          worldcup: { votes: {} },
          mbti: { votes: {} }
        },
        null,
        2
      ),
      "utf8"
    );
  }
}

function readStore() {
  ensureStore();
  return JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
}

function writeStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function sanitizePath(urlPath) {
  const trimmed = urlPath.replace(/^\/+/, "");
  const normalized = path.normalize(trimmed).replace(/^(\.\.[/\\])+/, "");
  return path.join(DIST_DIR, normalized);
}

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
    "Content-Type": MIME_TYPES[".json"]
  });
  response.end(body);
}

function sendFile(response, filePath) {
  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      sendJson(response, 404, { error: "NOT_FOUND" });
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const noStoreExtensions = new Set([".css", ".html", ".js", ".json"]);
    response.writeHead(200, {
      "Cache-Control": noStoreExtensions.has(extension) ? "no-store" : "public, max-age=3600",
      "Content-Length": stats.size,
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream"
    });

    fs.createReadStream(filePath).pipe(response);
  });
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let data = "";

    request.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        request.destroy();
        reject(new Error("PAYLOAD_TOO_LARGE"));
      }
    });

    request.on("end", () => {
      if (!data) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });

    request.on("error", reject);
  });
}

function buildSummary(program, validIds, store) {
  const votes = store[program]?.votes || {};
  const counts = {};
  const totalParticipants = Object.keys(votes).length;

  for (const id of validIds) {
    counts[id] = 0;
  }

  for (const resultId of Object.values(votes)) {
    if (counts[resultId] !== undefined) {
      counts[resultId] += 1;
    }
  }

  const ranking = Object.entries(counts)
    .map(([id, count]) => ({
      count,
      id,
      share: totalParticipants === 0 ? 0 : count / totalParticipants
    }))
    .sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }
      return left.id.localeCompare(right.id);
    });

  const leader = ranking[0] || { count: 0, id: null, share: 0 };

  return {
    leader,
    ranking,
    totalParticipants
  };
}

function buildBootstrapPayload() {
  const content = loadContent();
  const store = readStore();

  return {
    book: content.book,
    mbti: content.mbti,
    tools: content.tools,
    worldcup: content.worldcup,
    stats: {
      mbti: buildSummary("mbti", content.mbti.resultToolIds, store),
      worldcup: buildSummary("worldcup", content.worldcup.toolIds, store)
    }
  };
}

async function handleSubmit(request, response) {
  const content = loadContent();
  const body = await readRequestBody(request);

  const participantId = String(body.participantId || "").trim();
  const program = String(body.program || "").trim();
  const resultId = String(body.resultId || "").trim();

  if (!participantId || participantId.length < 8) {
    sendJson(response, 400, { error: "INVALID_PARTICIPANT" });
    return;
  }

  const validIds =
    program === "worldcup"
      ? content.worldcup.toolIds
      : program === "mbti"
        ? content.mbti.resultToolIds
        : null;

  if (!validIds || !validIds.includes(resultId)) {
    sendJson(response, 400, { error: "INVALID_RESULT" });
    return;
  }

  const store = readStore();
  const votes = store[program].votes || {};
  votes[participantId] = resultId;
  store[program].votes = votes;
  writeStore(store);

  sendJson(response, 200, {
    ok: true,
    stats: buildSummary(program, validIds, store)
  });
}

function handleRequest(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (request.method === "GET" && url.pathname === "/api/bootstrap") {
    sendJson(response, 200, buildBootstrapPayload());
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/submit") {
    handleSubmit(request, response).catch((error) => {
      const message = error?.message === "INVALID_JSON" ? "INVALID_JSON" : "SERVER_ERROR";
      sendJson(response, 400, { error: message });
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/book-cover.jpg") {
    sendFile(response, COVER_PATH);
    return;
  }

  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const staticPath = sanitizePath(requestedPath);

  if (!staticPath.startsWith(DIST_DIR)) {
    sendJson(response, 403, { error: "FORBIDDEN" });
    return;
  }

  fs.stat(staticPath, (error, stats) => {
    if (!error && stats.isFile()) {
      sendFile(response, staticPath);
      return;
    }

    sendFile(response, path.join(DIST_DIR, "index.html"));
  });
}

const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
