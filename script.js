// 1. OPEN LOCAL DATABASE
let db = null;
let currentType = 'note';
let typeFilter = 'all';
let chipFilter = '';
let attachedFile = null;

const $ = (id) => document.getElementById(id);

const req = indexedDB.open("ReflectorDB", 1);

req.onupgradeneeded = (e) => {
  db = e.target.result;
  if (!db.objectStoreNames.contains("links")) {
    db.createObjectStore("links", { keyPath: "id", autoIncrement: true });
  }
};

req.onsuccess = (e) => {
  db = e.target.result;
  showCards();
};

// 2. LIGHT / CREAM / DARK MODE TOGGLE
const themes = ["light", "cream", "dark"];
const rawSaved = localStorage.getItem("rr_theme");
const savedTheme = themes.includes(rawSaved) ? rawSaved : "light";
document.documentElement.setAttribute("data-theme", savedTheme);

$("themeToggleBtn").addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  const next = themes[(themes.indexOf(current) + 1) % themes.length];
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("rr_theme", next);
});

// 3. SAVED STREAM DRAWER OPEN / CLOSE
function toggleDrawer(open) {
  $("streamDrawer").classList.toggle("open", open);
  $("drawerBackdrop").classList.toggle("hidden", !open);
}

$("openStreamBtn").addEventListener("click", () => toggleDrawer(true));
$("closeStreamBtn").addEventListener("click", () => toggleDrawer(false));
$("drawerBackdrop").addEventListener("click", () => toggleDrawer(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleDrawer(false);
});

// 4. STRIP TRACKING JUNK & GUESS CLEAN TITLE FROM URL
function cleanUrl(raw) {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;

    const junk = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref", "si", "igsh"];
    for (const k of [...u.searchParams.keys()]) {
      if (junk.includes(k.toLowerCase()) || k.toLowerCase().startsWith("utm_")) {
        u.searchParams.delete(k);
      }
    }

    const parts = u.pathname.split("/").filter(Boolean);
    const slug = parts.length ? decodeURIComponent(parts[parts.length - 1]).replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ") : "";
    const host = u.hostname.replace(/^www\./, "");
    const title = slug ? `${slug[0].toUpperCase() + slug.slice(1)} — ${host}` : host;

    return { url: u.toString(), title };
  } catch {
    return null;
  }
}

// 5. AUTO-DETECT LINK, NOTE, FILE, OR SKETCH
function setFormat(type) {
  currentType = type;
  document.querySelectorAll(".format-pill").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.type === type);
  });

  const isSketch = type === "sketch";
  $("unifiedInput").classList.toggle("hidden", isSketch);
  $("sketchBox").classList.toggle("hidden", !isSketch);
}

$("unifiedInput").addEventListener("input", () => {
  if (attachedFile) return setFormat("file");
  const txt = $("unifiedInput").value.trim();
  const isHarvest = txt.includes("Title:") && txt.includes("URL:");
  const isLink = !txt.includes("\n") && cleanUrl(txt);
  setFormat(isHarvest || isLink ? "link" : "note");
});

// 6. SKETCH / BOARD PAD (TOUCH, PEN & MOUSE)
const board = $("sketchCanvas");
const ctx = board.getContext("2d");
let drawing = false;
let penColor = "#005a36";
let strokes = [];
let activeStroke = null;

function wipeBoard() {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, board.width, board.height);
}
wipeBoard();

function redrawBoard() {
  wipeBoard();
  for (const s of strokes) {
    if (!s.pts.length) continue;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.pts[0].x, s.pts[0].y);
    for (let i = 1; i < s.pts.length; i++) {
      ctx.lineTo(s.pts[i].x, s.pts[i].y);
    }
    ctx.stroke();
  }
}

function getPos(e) {
  const r = board.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (board.width / r.width),
    y: (e.clientY - r.top) * (board.height / r.height)
  };
}

board.addEventListener("pointerdown", (e) => {
  drawing = true;
  board.setPointerCapture(e.pointerId);
  const width = e.pointerType === "pen" ? 1.8 : 2.4;
  activeStroke = { color: penColor, width, pts: [getPos(e)] };
});

board.addEventListener("pointermove", (e) => {
  if (!drawing || !activeStroke) return;
  const pt = getPos(e);
  const prev = activeStroke.pts[activeStroke.pts.length - 1];

  ctx.strokeStyle = activeStroke.color;
  ctx.lineWidth = activeStroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(prev.x, prev.y);
  ctx.lineTo(pt.x, pt.y);
  ctx.stroke();

  activeStroke.pts.push(pt);
});

board.addEventListener("pointerup", () => {
  if (!drawing) return;
  drawing = false;
  if (activeStroke && activeStroke.pts.length) strokes.push(activeStroke);
  activeStroke = null;
});

$("sketchModeBtn").addEventListener("click", () => {
  setFormat(currentType === "sketch" ? "note" : "sketch");
});

document.querySelectorAll(".pen-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    penColor = btn.dataset.color;
    document.querySelectorAll(".pen-btn").forEach((b) => b.classList.toggle("active", b === btn));
  });
});

$("undoSketchBtn").addEventListener("click", () => {
  strokes.pop();
  redrawBoard();
});

$("clearSketchBtn").addEventListener("click", () => {
  strokes = [];
  wipeBoard();
});

// 7. ATTACH FILE + INSTANT IMAGE PREVIEW
$("attachFileBtn").addEventListener("click", () => $("fileInput").click());

function loadFile(file) {
  if (!file) return;
  const size = file.size >= 1048576
    ? (file.size / 1048576).toFixed(1) + " MB"
    : Math.max(1, Math.round(file.size / 1024)) + " KB";

  const reader = new FileReader();
  reader.onload = (e) => {
    attachedFile = { name: file.name, size, mime: file.type || "", dataUrl: e.target.result };
    const thumb = attachedFile.mime.startsWith("image/")
      ? `<img src="${attachedFile.dataUrl}" alt="preview" style="max-height:38px; vertical-align:middle; margin-right:8px; border:1px solid var(--line);">`
      : "📁 ";

    $("attachedFileName").innerHTML = `${thumb}${escapeHTML(file.name)} [${size}]`;
    $("fileAttachmentBar").classList.remove("hidden");
    setFormat("file");
  };
  reader.readAsDataURL(file);
}

$("fileInput").addEventListener("change", (e) => loadFile(e.target.files[0]));

$("removeFileBtn").addEventListener("click", () => {
  attachedFile = null;
  $("fileInput").value = "";
  $("fileAttachmentBar").classList.add("hidden");
  $("unifiedInput").dispatchEvent(new Event("input"));
});

const dropZone = $("dropZone");
dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("drag-over"); });
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  if (e.dataTransfer.files.length) loadFile(e.dataTransfer.files[0]);
});

// 8. EXTRACT #TAGS AND [[WIKILINKS]]
function getMentions(text) {
  const tags = text.match(/#[a-zA-Z0-9_-]+/g) || [];
  const links = text.match(/\[\[([^\]]+)\]\]/g) || [];
  return [...new Set([...tags, ...links])];
}

// 9. SAVE TO INDEXEDDB
$("resourceForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!db) return;

  const raw = $("unifiedInput").value.trim();
  if (currentType !== "sketch" && !raw && !attachedFile) return;
  if (currentType === "sketch" && strokes.length === 0) return;

  let mentions = getMentions(raw);
  const record = { title: "Untitled", type: currentType, content: raw, tags: "" };

  if (currentType === "sketch") {
    const stamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    record.type = "file";
    record.title = `Sketch (${stamp})`;
    record.content = "Attached File: sketch.png";
    record.fileData = {
      name: `sketch-${Date.now()}.png`,
      size: "PNG",
      mime: "image/png",
      dataUrl: board.toDataURL("image/png")
    };
    if (!mentions.length) mentions = ["#sketch"];
  } else if (attachedFile) {
    record.type = "file";
    record.title = `${attachedFile.name} [${attachedFile.size}]`;
    record.content = raw || `Attached File: ${attachedFile.name}`;
    record.fileData = attachedFile;
  } else if (raw.includes("Title:") && raw.includes("URL:") && raw.includes("Summary:")) {
    let u = "", s = "";
    for (const line of raw.split("\n")) {
      if (line.startsWith("Title:")) record.title = line.replace("Title:", "").trim();
      if (line.startsWith("URL:")) u = line.replace("URL:", "").trim();
      if (line.startsWith("Summary:")) s = line.replace("Summary:", "").trim();
    }
    record.type = "link";
    record.content = u + "\n\n[Summary: " + s + "]";
    if (!mentions.length) mentions = ["#harvested", "#link"];
  } else {
    const linkData = !raw.includes("\n") ? cleanUrl(raw) : null;
    if (linkData) {
      record.type = "link";
      record.title = linkData.title;
      record.content = linkData.url;
    } else {
      record.type = "note";
      const firstLine = raw.split("\n")[0].trim();
      record.title = firstLine.length > 55 ? firstLine.slice(0, 55) + "..." : firstLine;
    }
  }

  record.tags = mentions.join(", ");

  const tx = db.transaction(["links"], "readwrite");
  tx.objectStore("links").add(record);
  tx.oncomplete = () => {
    $("resourceForm").reset();
    attachedFile = null;
    strokes = [];
    wipeBoard();
    $("fileAttachmentBar").classList.add("hidden");
    setFormat("note");
    showCards();
  };
});

$("unifiedInput").addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    $("resourceForm").requestSubmit();
  }
});

// 10. SHOW CARDS & UPDATE COUNTS
function showCards() {
  if (!db) return;
  const query = $("search").value.trim().toLowerCase();

  db.transaction(["links"], "readonly").objectStore("links").getAll().onsuccess = (e) => {
    const items = e.target.result.reverse();

    $("headerSavedCount").textContent = items.length;
    $("footerSavedCount").textContent = items.length;
    $("resourceList").innerHTML = "";

    for (const item of items) {
      const type = (item.type || "note").toLowerCase();
      const title = item.title || "Untitled";
      const content = item.content || "";
      const tags = item.tags || "";

      if (typeFilter !== "all" && type !== typeFilter) continue;
      if (chipFilter && !tags.includes(chipFilter) && !content.includes(chipFilter)) continue;
      if (query && !`${title} ${content} ${tags}`.toLowerCase().includes(query)) continue;

      const label = type === "link" ? "Link" : type === "file" ? "File" : "Note";
      const chips = tags ? tags.split(",").map((t) => t.trim()).filter(Boolean) : [];

      const card = document.createElement("div");
      card.className = "resource-card";
      card.innerHTML = `
        <div class="card-meta-row">
          <span>${label}</span>
          <button type="button" class="delete-btn">Delete</button>
        </div>
        <h3>${escapeHTML(title)}</h3>
        <div class="resource-content">${renderBody(item, type)}</div>
        ${chips.length ? `<div class="resource-tags">${chips.map((c) => `<button type="button" class="tag-badge" data-chip="${escapeHTML(c)}">${escapeHTML(c)}</button>`).join("")}</div>` : ""}
      `;

      card.querySelector(".delete-btn").addEventListener("click", () => deleteItem(item.id));

      card.querySelectorAll(".tag-badge").forEach((btn) => {
        btn.addEventListener("click", () => {
          chipFilter = btn.dataset.chip;
          $("activeChipText").textContent = chipFilter;
          $("activeChipBanner").classList.remove("hidden");
          showCards();
        });
      });

      $("resourceList").appendChild(card);
    }
  };
}

function escapeHTML(str) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "'" };
  return String(str).replace(/[&<>"']/g, (m) => map[m]);
}

function renderBody(item, type) {
  const safe = escapeHTML(item.content || "");

  if (type === "link" && safe.startsWith("http")) {
    const url = safe.split("\n")[0];
    return `<a href="${url}" target="_blank" rel="noopener">${url}</a>` + safe.slice(url.length);
  }

  if (type === "file" && item.fileData && item.fileData.dataUrl) {
    const f = item.fileData;
    const imgPreview = f.mime.startsWith("image/")
      ? `<img src="${f.dataUrl}" alt="${escapeHTML(f.name)}" style="max-width:100%; margin-top:6px; border:1px solid var(--line);">`
      : "";
    const caption = !safe.startsWith("Attached File:") ? `<div style="margin-bottom:6px;">${safe}</div>` : "";
    return `${caption}<a href="${f.dataUrl}" download="${escapeHTML(f.name)}">⬇ Download ${escapeHTML(f.name)}</a>${imgPreview}`;
  }

  return safe;
}

function deleteItem(id) {
  const tx = db.transaction(["links"], "readwrite");
  tx.objectStore("links").delete(id);
  tx.oncomplete = () => showCards();
}

// 11. FILTER PILLS & SEARCH
document.querySelectorAll(".filter-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    typeFilter = btn.dataset.filter;
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b === btn));
    showCards();
  });
});

$("clearChipBtn").addEventListener("click", () => {
  chipFilter = "";
  $("activeChipBanner").classList.add("hidden");
  showCards();
});

$("search").addEventListener("input", showCards);

// 12. EXPORT & IMPORT JSON BACKUP
$("exportBtn").addEventListener("click", () => {
  if (!db) return;
  db.transaction(["links"], "readonly").objectStore("links").getAll().onsuccess = (e) => {
    const blob = new Blob([JSON.stringify(e.target.result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reflector_backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };
});

$("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file || !db) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const records = Array.isArray(parsed) ? parsed : (parsed.resources || []);
      const tx = db.transaction(["links"], "readwrite");
      const store = tx.objectStore("links");

      for (const item of records) {
        const copy = { ...item };
        delete copy.id;
        store.add(copy);
      }

      tx.oncomplete = () => {
        showCards();
        e.target.value = "";
      };
    } catch {
      alert("Invalid JSON backup file.");
    }
  };
  reader.readAsText(file);
});

// 13. REGISTER OFFLINE SERVICE WORKER
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
