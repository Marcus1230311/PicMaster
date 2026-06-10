const TASKS_KEY = "imageCollector.tasks";
const DEFAULT_ROOT = "ImageCollector";
const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "svg", "bmp"]);

let tasks = {};
let scanTimers = {};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.session.remove(TASKS_KEY);
});

chrome.runtime.onStartup.addListener(() => {
  tasks = {};
  chrome.storage.session.remove(TASKS_KEY);
});

chrome.storage.session.remove(TASKS_KEY);

chrome.tabs.onRemoved.addListener((tabId) => {
  delete tasks[String(tabId)];
  clearScanTimer(tabId);
  persistTasks();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const task = tasks[String(tabId)];
  if (!task || task.mode !== "deep" || changeInfo.status !== "complete") return;
  injectContentScript(tabId)
    .then(() => sendTabMessage(tabId, { type: "START_WATCH" }))
    .then(() => {
      task.status = "watching";
      task.pageUrl = tab.url || task.pageUrl;
      task.pageTitle = tab.title || task.pageTitle;
      task.updatedAt = new Date().toISOString();
      return persistTasks();
    })
    .then(() => notifyPopup(tabId))
    .catch(() => null);
});

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const task = tasks[String(details.tabId)];
    if (!task || task.status !== "watching") return;
    if (!looksLikeImageUrl(details.url)) return;
    addImagesToTask(task, [
      {
        url: details.url,
        source: "network",
        contentType: details.responseHeaders?.find((h) => h.name.toLowerCase() === "content-type")?.value || "",
      },
    ]);
    persistTasks();
    notifyPopup(details.tabId);
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
  return true;
});

async function handleMessage(message, sender) {
  const tabId = message.tabId || sender.tab?.id;
  switch (message.type) {
    case "GET_STATE":
      return { ok: true, task: await ensureTaskForTab(tabId, message.tab || null) };
    case "SCAN_CURRENT":
      return startScan(tabId, message.tab, "scanning", message.durationSeconds || 10);
    case "START_WATCHING":
      return startScan(tabId, message.tab, "watching");
    case "REFRESH_CAPTURE":
      return refreshCapture(tabId, message.tab);
    case "PAUSE_SCAN":
      return setTaskStatus(tabId, "paused", "PAUSE_WATCH");
    case "RESUME_SCAN":
      return setTaskStatus(tabId, "watching", "START_WATCH");
    case "STOP_KEEP":
      return setTaskStatus(tabId, "stopped", "STOP_WATCH");
    case "END_CLEAR":
      return endTask(tabId);
    case "STOP_ALL":
      return stopAllTasks();
    case "END_ALL":
      return endAllTasks();
    case "ADD_IMAGES":
      return addImagesFromContent(tabId, message.images || []);
    case "UPDATE_IMAGE_META":
      return updateImageMeta(tabId, message.id, message.meta || {});
    case "UPDATE_SELECTION":
      return updateSelection(tabId, message.ids || [], Boolean(message.selected));
    case "DOWNLOAD_SELECTED":
      return downloadSelected(tabId, message);
    case "CANCEL_DOWNLOAD":
      return cancelDownload(tabId);
    default:
      return { ok: false, error: "Unknown message type." };
  }
}

async function ensureTaskForTab(tabId, tab) {
  if (!tabId) return null;
  const key = String(tabId);
  if (!tasks[key]) {
    tasks[key] = createTask(tabId, tab);
  }
  return tasks[key];
}

function createTask(tabId, tab) {
  const now = new Date().toISOString();
  return {
    tabId,
    status: "idle",
    mode: "idle",
    pageUrl: tab?.url || "",
    pageTitle: tab?.title || "",
    startedAt: now,
    updatedAt: now,
    images: {},
    order: [],
    duplicateUrls: 0,
    settings: {
      downloadRoot: DEFAULT_ROOT,
      minWidth: 0,
      minHeight: 0,
      showAllSizes: true,
      defaultLargestOnly: false,
    },
  };
}

async function startScan(tabId, tab, status, durationSeconds = 10) {
  if (!isInjectableUrl(tab?.url || "")) {
    return { ok: false, error: "This page cannot be scanned by a Chrome extension." };
  }

  const task = createTask(tabId, tab);
  task.status = status;
  task.mode = status;
  tasks[String(tabId)] = task;
  await persistTasks();

  let response = { ok: true, count: 0, direct: true };
  const beforeCount = task.order.length;
  const directImages = await withTimeout(collectImagesDirectly(tabId), 5000).catch(() => []);
  addImagesToTask(task, directImages);
  response.count = task.order.length - beforeCount;

  if (status === "watching" || status === "scanning") {
    await injectContentScript(tabId).catch(() => null);
    const watchResponse = await withTimeout(
      sendTabMessage(tabId, { type: "START_WATCH" }),
      2500
    ).catch((error) => ({ ok: false, error: String(error?.message || error), count: 0 }));
    response = { ...response, watch: watchResponse };
  }

  if (status === "scanning") {
    task.mode = "timed";
    task.scanEndsAt = Date.now() + (Number(durationSeconds) || 10) * 1000;
    scheduleScanStop(tabId, Number(durationSeconds) || 10);
  }
  task.updatedAt = new Date().toISOString();
  await persistTasks();
  return { ok: true, task, scan: response };
}

async function collectImagesDirectly(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => {
      const output = [];
      const seen = new Set();
      const baseUrl = document.baseURI || location.href;

      function add(rawUrl, source, width = 0, height = 0) {
        if (!rawUrl || typeof rawUrl !== "string") return;
        const trimmed = rawUrl.trim().replace(/^["']|["']$/g, "");
        if (!trimmed || trimmed === "none" || trimmed === "about:blank") return;
        if (trimmed.startsWith("blob:")) return;
        if (trimmed.startsWith("data:image/") && trimmed.length > 250000) return;
        if (trimmed.startsWith("data:") && !trimmed.startsWith("data:image/")) return;
        let url = "";
        try {
          url = new URL(trimmed, baseUrl).href;
        } catch {
          return;
        }
        if (seen.has(url)) return;
        seen.add(url);
        output.push({ url, source, width: Number(width) || 0, height: Number(height) || 0 });
      }

      function attr(element, name) {
        return element.getAttribute(name) || "";
      }

      function srcset(value) {
        return String(value || "")
          .split(",")
          .map((part) => part.trim().split(/\s+/)[0])
          .filter(Boolean);
      }

      function cssUrls(value) {
        const urls = [];
        const regex = /url\((["']?)(.*?)\1\)/g;
        let match;
        while ((match = regex.exec(value || ""))) urls.push(match[2]);
        return urls;
      }

      function embeddedUrls(value) {
        const text = String(value || "").replaceAll("\\/", "/");
        const urls = [];
        const regex = /(https?:\/\/[^\s"'<>\\]+?\.(?:jpg|jpeg|png|webp|gif|avif|svg|bmp)(?:\?[^\s"'<>\\]*)?)/gi;
        let match;
        while ((match = regex.exec(text))) urls.push(match[1]);
        return urls;
      }

      for (const image of document.images) {
        add(image.currentSrc, "img", image.naturalWidth, image.naturalHeight);
        add(image.src, "img", image.naturalWidth, image.naturalHeight);
        for (const name of ["data-src", "data-original", "data-lazy", "data-url", "data-img", "data-image", "data-full", "data-large", "data-file", "data-xkrllgl"]) {
          add(attr(image, name), "img-data", image.naturalWidth, image.naturalHeight);
        }
        for (const url of srcset(attr(image, "srcset"))) add(url, "srcset");
      }

      for (const source of document.querySelectorAll("picture source, source[srcset]")) {
        for (const url of srcset(attr(source, "srcset"))) add(url, "srcset");
      }

      for (const video of document.querySelectorAll("video[poster]")) {
        add(attr(video, "poster"), "poster");
      }

      const elements = Array.from(document.querySelectorAll("*")).slice(0, 12000);
      for (const element of elements) {
        const inlineStyle = attr(element, "style");
        for (const url of cssUrls(inlineStyle)) add(url, "style");

        for (const name of element.getAttributeNames()) {
          const value = attr(element, name);
          if (!value) continue;
          if (/^(src|href|poster)$/i.test(name) || name.startsWith("data-")) {
            add(value, `attr:${name}`);
            for (const url of embeddedUrls(value)) add(url, `embedded:${name}`);
          }
        }
      }

      const html = document.documentElement?.innerHTML || "";
      for (const url of embeddedUrls(html)) add(url, "html");

      try {
        for (const entry of performance.getEntriesByType("resource")) {
          if (/\.(jpg|jpeg|png|webp|gif|avif|svg|bmp)([?#].*)?$/i.test(entry.name || "")) {
            add(entry.name, "resource");
          }
        }
      } catch {
        // Ignore restricted performance entries.
      }

      return output;
    },
  });

  return results.flatMap((result) => result.result || []);
}

async function refreshCapture(tabId, tab) {
  if (!isInjectableUrl(tab?.url || "")) {
    return { ok: false, error: "This page cannot be refreshed and scanned by the extension." };
  }

  const task = createTask(tabId, tab);
  task.status = "watching";
  task.mode = "deep";
  tasks[String(tabId)] = task;
  await persistTasks();
  await chrome.tabs.reload(tabId, { bypassCache: false });
  return { ok: true, task };
}

async function setTaskStatus(tabId, status, contentMessageType) {
  const task = await ensureTaskForTab(tabId);
  if (!task) return { ok: false, error: "No active tab." };
  if (status !== "scanning") clearScanTimer(tabId);
  task.status = status;
  task.updatedAt = new Date().toISOString();
  await persistTasks();
  await sendTabMessage(tabId, { type: contentMessageType }).catch(() => null);
  return { ok: true, task };
}

async function endTask(tabId) {
  await sendTabMessage(tabId, { type: "END_TASK" }).catch(() => null);
  delete tasks[String(tabId)];
  clearScanTimer(tabId);
  await persistTasks();
  return { ok: true, task: null };
}

async function stopAllTasks() {
  const tabIds = Object.keys(tasks).map(Number);
  await Promise.all(
    tabIds.map(async (id) => {
      const task = tasks[String(id)];
      if (!task) return;
      if (["watching", "scanning", "paused"].includes(task.status)) {
        task.status = "stopped";
        delete task.scanEndsAt;
        clearScanTimer(id);
        task.updatedAt = new Date().toISOString();
        await sendTabMessage(id, { type: "STOP_WATCH" }).catch(() => null);
      }
    })
  );
  await persistTasks();
  return { ok: true, stopped: tabIds.length, task: tasks[String(tabIds[0])] || null };
}

async function endAllTasks() {
  const tabIds = Object.keys(tasks).map(Number);
  await Promise.all(tabIds.map((id) => sendTabMessage(id, { type: "END_TASK" }).catch(() => null)));
  tasks = {};
  for (const id of tabIds) clearScanTimer(id);
  await persistTasks();
  return { ok: true, cleared: tabIds.length, task: null };
}

function scheduleScanStop(tabId, durationSeconds) {
  clearScanTimer(tabId);
  scanTimers[String(tabId)] = setTimeout(async () => {
    const task = tasks[String(tabId)];
    if (!task || task.status !== "scanning") return;
    task.status = "stopped";
    delete task.scanEndsAt;
    task.updatedAt = new Date().toISOString();
    await sendTabMessage(tabId, { type: "STOP_WATCH" }).catch(() => null);
    await persistTasks();
    notifyPopup(tabId);
  }, Math.max(1, Number(durationSeconds) || 10) * 1000);
}

function clearScanTimer(tabId) {
  const key = String(tabId);
  if (scanTimers[key]) clearTimeout(scanTimers[key]);
  delete scanTimers[key];
}

async function addImagesFromContent(tabId, images) {
  const task = await ensureTaskForTab(tabId);
  addImagesToTask(task, images);
  task.updatedAt = new Date().toISOString();
  await persistTasks();
  notifyPopup(tabId);
  return { ok: true, task };
}

function addImagesToTask(task, images) {
  for (const raw of images) {
    try {
      const url = cleanImageUrl(raw.url);
      if (!url) continue;

      const id = hashString(url);
      if (task.images[id]) {
        task.duplicateUrls += 1;
        task.images[id].sources = unique([...(task.images[id].sources || []), raw.source || "unknown"]);
        continue;
      }

      const parsed = parseImageUrl(url, raw.contentType || "");
      const image = {
        id,
        url,
        normalizedUrl: normalizeUrlForGrouping(url),
        groupKey: parsed.groupKey,
        originalName: parsed.originalName,
        safeBaseName: parsed.safeBaseName,
        extension: parsed.extension,
        source: raw.source || "unknown",
        sources: [raw.source || "unknown"],
        width: Number(raw.width) || 0,
        height: Number(raw.height) || 0,
        contentType: raw.contentType || "",
        fileSize: Number(raw.fileSize) || 0,
        selected: false,
        discoveredAt: new Date().toISOString(),
      };

      task.images[id] = image;
      task.order.push(id);
    } catch {
      continue;
    }
  }

  applyLargestRecommendation(task);
}

function applyLargestRecommendation(task) {
  const groups = {};
  for (const id of task.order) {
    const image = task.images[id];
    if (!image) continue;
    groups[image.groupKey] ||= [];
    groups[image.groupKey].push(image);
  }

  for (const group of Object.values(groups)) {
    let largest = group[0];
    for (const image of group) {
      if ((image.width * image.height) > (largest.width * largest.height)) largest = image;
    }
    for (const image of group) {
      image.isLargestInGroup = image.id === largest.id;
    }
  }
}

async function updateImageMeta(tabId, id, meta) {
  const task = await ensureTaskForTab(tabId);
  if (!task?.images?.[id]) return { ok: false, error: "Image not found." };
  Object.assign(task.images[id], {
    width: Number(meta.width) || task.images[id].width,
    height: Number(meta.height) || task.images[id].height,
    contentType: meta.contentType || task.images[id].contentType,
    previewFailed: typeof meta.previewFailed === "boolean" ? meta.previewFailed : task.images[id].previewFailed,
  });
  applyLargestRecommendation(task);
  task.updatedAt = new Date().toISOString();
  await persistTasks();
  return { ok: true, image: task.images[id] };
}

async function updateSelection(tabId, ids, selected) {
  const task = await ensureTaskForTab(tabId);
  for (const id of ids) {
    if (task?.images?.[id]) task.images[id].selected = selected;
  }
  task.updatedAt = new Date().toISOString();
  await persistTasks();
  return { ok: true, task };
}

async function downloadSelected(tabId, message) {
  const task = await ensureTaskForTab(tabId);
  const ids = Array.isArray(message.ids) ? message.ids : [];
  const options = message.options || {};
  const selected = ids.map((id) => task.images[id]).filter(Boolean);
  if (!selected.length) return { ok: false, error: "No selected images." };

  task.download = {
    active: true,
    cancelRequested: false,
    ids: [],
    startedAt: new Date().toISOString(),
  };

  const folder = buildTaskFolder(task, options);
  const manifestImages = [];
  let index = Number(options.startIndex) || 1;
  let started = 0;

  for (const image of selected) {
    if (task.download.cancelRequested) break;
    const filename = buildImageFilename(image, index, options);
    const path = `${folder}/${filename}`;
    const downloadId = await chrome.downloads.download({
      url: image.url,
      filename: path,
      conflictAction: "uniquify",
      saveAs: false,
    });
    task.download.ids.push(downloadId);
    started += 1;
    if (options.saveManifest) {
      manifestImages.push({
        filename,
        originalUrl: image.url,
        width: image.width || 0,
        height: image.height || 0,
        source: image.source,
        sources: image.sources || [],
        contentType: image.contentType || "",
      });
    }
    index += 1;
    await sleep(75);
  }

  if (options.saveManifest && !task.download.cancelRequested) {
    const manifest = {
      app: "ImageCollector",
      version: "0.1.0",
      pageUrl: task.pageUrl,
      pageTitle: task.pageTitle,
      downloadedAt: new Date().toISOString(),
      downloadFolder: folder,
      count: manifestImages.length,
      images: manifestImages,
    };

    const manifestUrl = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(manifest, null, 2))}`;
    await chrome.downloads.download({
      url: manifestUrl,
      filename: `${folder}/manifest.json`,
      conflictAction: "uniquify",
      saveAs: false,
    });
  }

  const cancelled = task.download.cancelRequested;
  task.download.active = false;
  task.download.cancelRequested = false;
  task.updatedAt = new Date().toISOString();

  return { ok: true, count: started, requested: selected.length, cancelled, folder, task };
}

async function cancelDownload(tabId) {
  const task = await ensureTaskForTab(tabId);
  if (!task.download) {
    task.download = { active: false, cancelRequested: true, ids: [] };
  }
  task.download.cancelRequested = true;

  const ids = task.download.ids || [];
  await Promise.all(ids.map((id) => chrome.downloads.cancel(id).catch(() => null)));
  task.download.active = false;
  task.updatedAt = new Date().toISOString();
  return { ok: true, cancelled: ids.length, task };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function injectContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["src/contentScript.js"],
  });
}

function sendTabMessage(tabId, message) {
  return chrome.tabs.sendMessage(tabId, message);
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
    Promise.resolve(promise)
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

function notifyPopup(tabId) {
  chrome.runtime.sendMessage({ type: "TASK_UPDATED", tabId }).catch(() => null);
}

function persistTasks() {
  return Promise.resolve();
}

function isInjectableUrl(url) {
  return /^https?:\/\//i.test(url) || /^file:\/\//i.test(url);
}

function cleanImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed || trimmed === "about:blank") return "";
  return trimmed;
}

function looksLikeImageUrl(url) {
  if (!url) return false;
  if (url.startsWith("data:image/")) return true;
  const clean = url.split("#")[0].split("?")[0].toLowerCase();
  const ext = clean.split(".").pop();
  return IMAGE_EXTENSIONS.has(ext);
}

function parseImageUrl(url, contentType) {
  let pathname = "";
  if (url.startsWith("data:image/")) {
    const extension = url.slice(11, url.indexOf(";") > -1 ? url.indexOf(";") : 20).replace("svg+xml", "svg") || "png";
    return {
      originalName: "image",
      safeBaseName: "image",
      extension,
      groupKey: `data_${hashString(url.slice(0, 256))}`,
    };
  }

  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url.split("?")[0];
  }

  const last = safeDecode(pathname.split("/").filter(Boolean).pop() || "image");
  const dot = last.lastIndexOf(".");
  const originalName = dot > 0 ? last.slice(0, dot) : last;
  const extFromPath = dot > 0 ? last.slice(dot + 1).toLowerCase() : "";
  const extension = safeExtension(extFromPath || extensionFromType(contentType));
  const safeBaseName = sanitizeSegment(originalName || "image") || "image";
  return {
    originalName,
    safeBaseName,
    extension,
    groupKey: sanitizeSegment(`${safeBaseName}.${extension}`),
  };
}

function normalizeUrlForGrouping(url) {
  try {
    const parsed = new URL(url);
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return url.split("?")[0].split("#")[0];
  }
}

function extensionFromType(contentType) {
  const lower = contentType.toLowerCase();
  if (lower.includes("jpeg")) return "jpg";
  if (lower.includes("png")) return "png";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("gif")) return "gif";
  if (lower.includes("avif")) return "avif";
  if (lower.includes("svg")) return "svg";
  return "jpg";
}

function safeExtension(extension) {
  const clean = sanitizeSegment(extension.toLowerCase()).replaceAll(".", "");
  return IMAGE_EXTENSIONS.has(clean) ? clean : "jpg";
}

function buildTaskFolder(task, options) {
  const root = sanitizePath(options.downloadRoot || DEFAULT_ROOT) || DEFAULT_ROOT;
  const domain = sanitizeSegment(domainFromUrl(task.pageUrl) || "page");
  const stamp = timestampForName(new Date());
  const taskName = sanitizeSegment(options.taskName || `${domain}_${stamp}`);
  return `${root}/${taskName}`;
}

function buildImageFilename(image, index, options) {
  const prefix = sanitizeSegment(options.prefix || "");
  const suffix = sanitizeSegment(options.suffix || "");
  const customBase = sanitizeSegment(options.baseName || "");
  const base = customBase || sanitizeSegment(image.safeBaseName || "image") || "image";
  const number = String(index).padStart(3, "0");
  const parts = customBase
    ? [prefix, base, suffix, number].filter(Boolean)
    : [prefix, base, suffix].filter(Boolean);
  return `${parts.join("_")}.${image.extension || "jpg"}`;
}

function timestampForName(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + "_" + [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join("");
}

function domainFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").replaceAll(".", "_");
  } catch {
    return "page";
  }
}

function sanitizePath(path) {
  return String(path)
    .split(/[\\/]+/)
    .map(sanitizeSegment)
    .filter(Boolean)
    .join("/");
}

function sanitizeSegment(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9_.-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_\-.]+|[_\-.]+$/g, "")
    .slice(0, 80);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function hashString(value) {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash) ^ value.charCodeAt(i);
  }
  return `img_${(hash >>> 0).toString(36)}`;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}
