let activeTab = null;
let task = null;
let visibleIds = [];
let pageIds = [];
let currentPage = 1;
let language = "en";
let scanNoticeActive = false;
let refreshTimer = null;
let clientStopSent = false;
const PAGE_SIZE = 20;

const TEXT = {
  en: {
    currentTab: "Current tab",
    scanPage: "Scan Page",
    scanTime: "Scan time",
    watch: "Watch",
    resume: "Resume",
    refreshCapture: "Refresh Capture",
    pause: "Pause",
    stopKeep: "Stop Scan",
    endClear: "End Clear",
    stopAll: "Stop All",
    endAll: "End All",
    size: "Size",
    type: "Type",
    sort: "Sort",
    minW: "Min W",
    minH: "Min H",
    largestOnly: "Largest only",
    loadPreviews: "Load previews",
    hideIcons: "Hide icons/logos",
    showNoPreview: "Show no preview",
    folder: "Folder",
    prefix: "Prefix",
    baseName: "Name",
    suffix: "Suffix",
    saveManifest: "Save manifest",
    selectPage: "Select page",
    selectFiltered: "Select Filtered",
    clearFiltered: "Clear Filtered",
    downloadSelected: "Download Selected",
    stopDownload: "Stop Download",
    prev: "Prev",
    next: "Next",
    about: "About",
    close: "Close",
    aboutTitle: "About",
    allSizes: "All sizes",
    allTypes: "All types",
    loadOrder: "Load order",
    sizeDesc: "Large to small",
    idle: "Idle",
    scanning: "Scanning",
    watching: "Watching",
    paused: "Paused",
    stopped: "Stopped",
    images: "images",
    selected: "selected",
    page: "Page",
    noSelected: "No selected visible images to download.",
    scanningPage: "Scanning current page...",
    scanStopped: "Scan stopped. Results are kept.",
    stoppedTasks: "Stopped {count} task(s). Results are kept.",
    clearedTasks: "Cleared {count} task(s).",
    startedDownloads: "Started {count} downloads in {folder}",
    stoppedDownloads: "Stopped {count} active download(s).",
    confirmRefresh: "Refresh the current page and capture images during load? Unsaved page changes may be lost.",
    confirmEnd: "End this scan and clear current results? Downloaded files will not be affected.",
    confirmEndAll: "End every Image Collector task and clear all temporary results? Downloaded files will not be affected.",
    aboutHtml: "<p>Scan the current page for images, preview results, filter by width/type, select what you want, and download safely.</p><p>Scan runs for 10/20/30 seconds. Watch keeps collecting until you stop it.</p><p>Each page shows 20 images to keep previews responsive. Results are temporary. Downloaded files are not deleted when you clear results.</p>",
  },
  zh: {
    currentTab: "当前标签页",
    scanPage: "扫描页面",
    scanTime: "扫描时长",
    watch: "持续探测",
    resume: "继续",
    refreshCapture: "刷新捕获",
    pause: "暂停",
    stopKeep: "停止扫描",
    endClear: "结束清空",
    stopAll: "全部停止",
    endAll: "全部清空",
    size: "尺寸",
    type: "类型",
    sort: "排序",
    minW: "最小宽",
    minH: "最小高",
    largestOnly: "仅最大图",
    loadPreviews: "加载预览",
    hideIcons: "隐藏图标/logo",
    showNoPreview: "显示无预览",
    folder: "文件夹",
    prefix: "前缀",
    baseName: "名称",
    suffix: "后缀",
    saveManifest: "保存清单",
    selectPage: "选择本页",
    selectFiltered: "选择筛选结果",
    clearFiltered: "取消筛选结果",
    downloadSelected: "下载已选",
    stopDownload: "停止下载",
    prev: "上一页",
    next: "下一页",
    about: "说明",
    close: "关闭",
    aboutTitle: "说明",
    allSizes: "全部尺寸",
    allTypes: "全部类型",
    loadOrder: "加载顺序",
    sizeDesc: "从大到小",
    idle: "空闲",
    scanning: "扫描中",
    watching: "探测中",
    paused: "已暂停",
    stopped: "已停止",
    images: "张图片",
    selected: "已选",
    page: "第",
    noSelected: "没有可下载的已选图片。",
    scanningPage: "正在扫描当前页面...",
    scanStopped: "扫描已停止，结果已保留。",
    stoppedTasks: "已停止 {count} 个任务，结果已保留。",
    clearedTasks: "已清空 {count} 个任务。",
    startedDownloads: "已开始下载 {count} 张到 {folder}",
    stoppedDownloads: "已停止 {count} 个下载。",
    confirmRefresh: "将刷新当前网页并捕获加载中的图片，未保存内容可能丢失。",
    confirmEnd: "结束本次扫描并清空当前结果？已下载文件不会受影响。",
    confirmEndAll: "结束所有 Image Collector 任务并清空临时结果？已下载文件不会受影响。",
    aboutHtml: "<p>扫描当前页面图片，预览结果，按宽度/类型筛选，选择需要的图片并安全下载。</p><p>扫描可选 10/20/30 秒自动停止；持续探测会一直收集，直到你停止。</p><p>每页显示 20 张，避免预览卡顿。结果只是临时缓存，清空结果不会删除已经下载的文件。</p>",
  },
};

const els = {
  pageInfo: document.querySelector("#pageInfo"),
  statusBadge: document.querySelector("#statusBadge"),
  scanBtn: document.querySelector("#scanBtn"),
  languageBtn: document.querySelector("#languageBtn"),
  aboutBtn: document.querySelector("#aboutBtn"),
  aboutModal: document.querySelector("#aboutModal"),
  closeAboutBtn: document.querySelector("#closeAboutBtn"),
  aboutText: document.querySelector("#aboutText"),
  scanDuration: document.querySelector("#scanDuration"),
  watchBtn: document.querySelector("#watchBtn"),
  refreshBtn: document.querySelector("#refreshBtn"),
  pauseBtn: document.querySelector("#pauseBtn"),
  stopBtn: document.querySelector("#stopBtn"),
  endBtn: document.querySelector("#endBtn"),
  stopAllBtn: document.querySelector("#stopAllBtn"),
  endAllBtn: document.querySelector("#endAllBtn"),
  sizePreset: document.querySelector("#sizePreset"),
  typeFilter: document.querySelector("#typeFilter"),
  sortMode: document.querySelector("#sortMode"),
  minWidth: document.querySelector("#minWidth"),
  minHeight: document.querySelector("#minHeight"),
  largestOnly: document.querySelector("#largestOnly"),
  loadPreviews: document.querySelector("#loadPreviews"),
  hideIcons: document.querySelector("#hideIcons"),
  showNoPreview: document.querySelector("#showNoPreview"),
  downloadRoot: document.querySelector("#downloadRoot"),
  prefix: document.querySelector("#prefix"),
  baseName: document.querySelector("#baseName"),
  suffix: document.querySelector("#suffix"),
  saveManifest: document.querySelector("#saveManifest"),
  selectAllPage: document.querySelector("#selectAllPage"),
  selectVisibleBtn: document.querySelector("#selectVisibleBtn"),
  clearVisibleBtn: document.querySelector("#clearVisibleBtn"),
  downloadBtn: document.querySelector("#downloadBtn"),
  stopDownloadBtn: document.querySelector("#stopDownloadBtn"),
  countText: document.querySelector("#countText"),
  selectedText: document.querySelector("#selectedText"),
  prevPageBtn: document.querySelector("#prevPageBtn"),
  nextPageBtn: document.querySelector("#nextPageBtn"),
  pageText: document.querySelector("#pageText"),
  message: document.querySelector("#message"),
  grid: document.querySelector("#grid"),
};

init();

async function init() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  bindEvents();
  applyLanguage();
  await refreshState();
  setInterval(() => {
    updateStatusOnly();
  }, 1000);
}

function bindEvents() {
  els.languageBtn.addEventListener("click", () => {
    language = language === "en" ? "zh" : "en";
    applyLanguage();
    render();
  });
  els.aboutBtn.addEventListener("click", () => {
    els.aboutModal.hidden = false;
  });
  els.closeAboutBtn.addEventListener("click", () => {
    els.aboutModal.hidden = true;
  });
  els.aboutModal.addEventListener("click", (event) => {
    if (event.target === els.aboutModal) els.aboutModal.hidden = true;
  });
  els.scanBtn.addEventListener("click", () => runAction("SCAN_CURRENT"));
  els.watchBtn.addEventListener("click", () => runAction(task?.status === "paused" ? "RESUME_SCAN" : "START_WATCHING"));
  els.refreshBtn.addEventListener("click", refreshCapture);
  els.pauseBtn.addEventListener("click", () => runAction("PAUSE_SCAN"));
  els.stopBtn.addEventListener("click", () => runAction("STOP_KEEP"));
  els.endBtn.addEventListener("click", endAndClear);
  els.stopAllBtn.addEventListener("click", stopAll);
  els.endAllBtn.addEventListener("click", endAll);
  els.downloadBtn.addEventListener("click", downloadSelected);
  els.stopDownloadBtn.addEventListener("click", stopDownload);
  els.selectAllPage.addEventListener("change", () => setPageSelection(els.selectAllPage.checked));
  els.selectVisibleBtn.addEventListener("click", () => setVisibleSelection(true));
  els.clearVisibleBtn.addEventListener("click", () => setVisibleSelection(false));
  els.prevPageBtn.addEventListener("click", () => changePage(-1));
  els.nextPageBtn.addEventListener("click", () => changePage(1));

  for (const input of [els.sizePreset, els.typeFilter, els.sortMode, els.minWidth, els.minHeight, els.largestOnly, els.loadPreviews, els.hideIcons, els.showNoPreview]) {
    input.addEventListener("input", () => {
      currentPage = 1;
      render();
    });
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "TASK_UPDATED" && message.tabId === activeTab?.id) {
      scheduleRefreshState();
    }
  });
}

function scheduleRefreshState() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshState();
  }, 250);
}

async function stopAll() {
  const response = await sendMessage("STOP_ALL", { tabId: activeTab.id });
  if (!response.ok) return showMessage(response.error);
  showMessage(t("stoppedTasks", { count: response.stopped }));
  await refreshState();
}

async function refreshCapture() {
  const confirmed = confirm(t("confirmRefresh"));
  if (!confirmed) return;
  await runAction("REFRESH_CAPTURE");
}

async function refreshState() {
  const response = await sendMessage("GET_STATE", { tabId: activeTab.id, tab: activeTab });
  if (!response.ok) return showMessage(response.error);
  task = response.task;
  els.pageInfo.textContent = activeTab?.title || activeTab?.url || t("currentTab");
  render();
}

async function runAction(type) {
  setBusy(true);
  scanNoticeActive = type === "SCAN_CURRENT";
  if (type === "SCAN_CURRENT") clientStopSent = false;
  showMessage(scanNoticeActive ? t("scanningPage") : "");
  const response = await withTimeout(sendMessage(type, {
    tabId: activeTab.id,
    tab: activeTab,
    durationSeconds: Number(els.scanDuration.value) || 10,
  }), 9000)
    .catch((error) => ({ ok: false, error: String(error?.message || error) }));
  setBusy(false);
  if (!response.ok) {
    showMessage(response.error);
    return;
  }
  task = response.task;
  render();
}

async function endAndClear() {
  const confirmed = confirm(t("confirmEnd"));
  if (!confirmed) return;
  const response = await sendMessage("END_CLEAR", { tabId: activeTab.id });
  if (!response.ok) return showMessage(response.error);
  task = null;
  await refreshState();
}

async function endAll() {
  const confirmed = confirm(t("confirmEndAll"));
  if (!confirmed) return;
  const response = await sendMessage("END_ALL", { tabId: activeTab.id });
  if (!response.ok) return showMessage(response.error);
  showMessage(t("clearedTasks", { count: response.cleared }));
  await refreshState();
}

async function downloadSelected() {
  const ids = getImages().filter((image) => image.selected && isVisible(image)).map((image) => image.id);
  if (!ids.length) {
    showMessage(t("noSelected"));
    return;
  }

  setDownloadBusy(true);
  const response = await sendMessage("DOWNLOAD_SELECTED", {
    tabId: activeTab.id,
    ids,
    options: {
      downloadRoot: els.downloadRoot.value,
      prefix: els.prefix.value,
      baseName: els.baseName.value,
      suffix: els.suffix.value,
      saveManifest: els.saveManifest.checked,
      startIndex: 1,
    },
  });
  setDownloadBusy(false);

  if (!response.ok) return showMessage(response.error);
  if (response.task) task = response.task;
  showMessage(t("startedDownloads", { count: response.count, folder: response.folder }));
  render();
}

async function stopDownload() {
  const response = await sendMessage("CANCEL_DOWNLOAD", { tabId: activeTab.id });
  if (!response.ok) return showMessage(response.error);
  setDownloadBusy(false);
  showMessage(t("stoppedDownloads", { count: response.cancelled }));
  if (response.task) task = response.task;
  render();
}

async function setVisibleSelection(selected) {
  for (const id of visibleIds) {
    if (task?.images?.[id]) task.images[id].selected = selected;
  }
  await sendMessage("UPDATE_SELECTION", { tabId: activeTab.id, ids: visibleIds, selected });
  render();
}

async function setPageSelection(selected) {
  for (const id of pageIds) {
    if (task?.images?.[id]) task.images[id].selected = selected;
  }
  await sendMessage("UPDATE_SELECTION", { tabId: activeTab.id, ids: pageIds, selected });
  render();
}

function changePage(delta) {
  const totalPages = Math.max(1, Math.ceil(visibleIds.length / PAGE_SIZE));
  currentPage = Math.min(totalPages, Math.max(1, currentPage + delta));
  render();
}

function render() {
  const images = getImages();
  updateFilterOptions(images);
  const visibleImages = sortImages(images.filter(isVisible));
  visibleIds = visibleImages.map((image) => image.id);
  const totalPages = Math.max(1, Math.ceil(visibleImages.length / PAGE_SIZE));
  currentPage = Math.min(totalPages, Math.max(1, currentPage));
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageImages = visibleImages.slice(start, start + PAGE_SIZE);
  pageIds = pageImages.map((image) => image.id);
  const selectedCount = images.filter((image) => image.selected && isVisible(image)).length;
  const pageSelectedCount = pageImages.filter((image) => image.selected).length;

  els.statusBadge.textContent = statusLabel(task);
  updateScanNotice();
  els.countText.textContent = language === "zh"
    ? `${visibleIds.length} / ${images.length} ${t("images")}`
    : `${visibleIds.length} of ${images.length} ${t("images")}`;
  els.selectedText.textContent = language === "zh"
    ? `${t("selected")} ${selectedCount}`
    : `${selectedCount} ${t("selected")}`;
  els.pageText.textContent = language === "zh"
    ? `${t("page")} ${currentPage} / ${totalPages} 页`
    : `${t("page")} ${currentPage} / ${totalPages}`;
  els.prevPageBtn.disabled = currentPage <= 1;
  els.nextPageBtn.disabled = currentPage >= totalPages;
  updateSelectAllState(pageSelectedCount);
  els.watchBtn.textContent = task?.status === "paused" ? t("resume") : t("watch");
  els.pauseBtn.disabled = task?.status !== "watching";
  els.stopBtn.disabled = !["watching", "scanning", "paused"].includes(task?.status);
  els.downloadBtn.disabled = selectedCount === 0;
  els.stopDownloadBtn.disabled = !task?.download?.active;

  els.grid.innerHTML = "";
  for (const image of pageImages) {
    els.grid.appendChild(renderCard(image));
  }
}

function updateStatusOnly() {
  if (!task) return;
  els.statusBadge.textContent = statusLabel(task);
  if (task.status === "scanning" && task.scanEndsAt && Date.now() >= task.scanEndsAt && !clientStopSent) {
    clientStopSent = true;
    sendMessage("STOP_KEEP", { tabId: activeTab.id }).then((response) => {
      if (response.ok) {
        task = response.task;
        render();
      }
    }).catch(() => null);
  }
  updateScanNotice();
}

function updateScanNotice() {
  if (!scanNoticeActive) return;
  if (task?.status === "scanning") {
    showMessage(t("scanningPage"));
    return;
  }
  if (task?.status === "stopped") {
    showMessage(t("scanStopped"));
    scanNoticeActive = false;
  }
}

function updateFilterOptions(images) {
  updateSizeOptions(images);
  updateTypeOptions(images);
}

function updateSizeOptions(images) {
  const current = els.sizePreset.value || "all";
  const widths = [...new Set(
    images
      .map((image) => Number(image.width) || 0)
      .filter((width) => width > 0)
  )].sort((a, b) => b - a);

  const options = [{ value: "all", label: t("allSizes") }];
  for (const width of widths.slice(0, 30)) {
    options.push({ value: `width:${width}`, label: String(width) });
  }
  replaceOptions(els.sizePreset, options, current);
}

function updateTypeOptions(images) {
  const current = els.typeFilter.value || "all";
  const counts = new Map();
  for (const image of images) {
    const type = normalizeType(image.extension || image.contentType || "unknown");
    counts.set(type, (counts.get(type) || 0) + 1);
  }

  const options = [{ value: "all", label: t("allTypes") }];
  [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .forEach(([type, count]) => {
      options.push({ value: type, label: `${type.toUpperCase()} (${count})` });
    });

  replaceOptions(els.typeFilter, options, current);
}

function replaceOptions(select, options, current) {
  const nextValue = options.some((option) => option.value === current) ? current : "all";
  const previous = select.value;
  if (previous === nextValue && select.options.length === options.length) {
    const same = options.every((option, index) => select.options[index]?.value === option.value && select.options[index]?.textContent === option.label);
    if (same) return;
  }

  select.innerHTML = "";
  for (const option of options) {
    const element = document.createElement("option");
    element.value = option.value;
    element.textContent = option.label;
    select.appendChild(element);
  }
  select.value = nextValue;
}

function renderCard(image) {
  const card = document.createElement("article");
  card.className = "card";

  const thumb = document.createElement("div");
  thumb.className = "thumb";
  if (els.loadPreviews.checked) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.src = image.url;
    img.alt = image.safeBaseName || "image";
    img.addEventListener("error", () => markPreviewFailed(image, thumb), { once: true });
    img.addEventListener("load", () => {
      image.previewFailed = false;
      updateDimensions(image, img);
    });
    thumb.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "thumb-placeholder";
    placeholder.textContent = image.extension ? image.extension.toUpperCase() : "IMG";
    thumb.appendChild(placeholder);
  }

  const meta = document.createElement("div");
  meta.className = "meta";

  const row = document.createElement("div");
  row.className = "row";
  const name = document.createElement("div");
  name.className = "name";
  name.title = image.url;
  name.textContent = image.safeBaseName || "image";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = Boolean(image.selected);
  checkbox.addEventListener("change", async () => {
    image.selected = checkbox.checked;
    await sendMessage("UPDATE_SELECTION", { tabId: activeTab.id, ids: [image.id], selected: image.selected });
    render();
  });
  row.append(name, checkbox);

  const details = document.createElement("div");
  details.className = "details";
  const dimensions = image.width && image.height ? `${image.width}x${image.height}` : "size pending";
  details.innerHTML = `
    <div>${dimensions} . ${image.extension || "jpg"}${image.isLargestInGroup ? " . largest" : ""}</div>
    <div class="source">${escapeHtml((image.sources || [image.source]).join(", "))}</div>
  `;

  meta.append(row, details);
  card.append(thumb, meta);
  return card;
}

function updateDimensions(image, img) {
  if (image.width || image.height || !img.naturalWidth || !img.naturalHeight) return;
  image.width = img.naturalWidth;
  image.height = img.naturalHeight;
  sendMessage("UPDATE_IMAGE_META", {
    tabId: activeTab.id,
    id: image.id,
    meta: { width: image.width, height: image.height },
  });
}

function isVisible(image) {
  const minWidth = Number(els.minWidth.value) || 0;
  const minHeight = Number(els.minHeight.value) || 0;
  const hasSize = Boolean(image.width && image.height);
  if ((minWidth || minHeight) && !hasSize) return false;
  if (image.width < minWidth) return false;
  if (image.height < minHeight) return false;
  if (!matchesSizePreset(image)) return false;
  if (!matchesTypeFilter(image)) return false;
  if (els.largestOnly.checked && !image.isLargestInGroup) return false;
  if (els.hideIcons.checked && looksLikeIconOrLogo(image)) return false;
  if (!els.showNoPreview.checked && image.previewFailed) return false;
  return true;
}

function updateSelectAllState(pageSelectedCount) {
  els.selectAllPage.disabled = pageIds.length === 0;
  els.selectAllPage.checked = pageIds.length > 0 && pageSelectedCount === pageIds.length;
  els.selectAllPage.indeterminate = pageSelectedCount > 0 && pageSelectedCount < pageIds.length;
}

function matchesSizePreset(image) {
  const preset = els.sizePreset.value || "all";
  if (preset === "all") return true;
  if (!image.width || !image.height) return false;
  if (preset.startsWith("width:")) {
    return image.width >= Number(preset.slice(6));
  }
  return true;
}

async function markPreviewFailed(image, thumb) {
  image.previewFailed = true;
  thumb.textContent = "";
  const placeholder = document.createElement("div");
  placeholder.className = "thumb-placeholder";
  placeholder.textContent = "NO PREVIEW";
  thumb.appendChild(placeholder);
  await sendMessage("UPDATE_IMAGE_META", {
    tabId: activeTab.id,
    id: image.id,
    meta: { previewFailed: true },
  }).catch(() => null);
}

function matchesTypeFilter(image) {
  const selected = els.typeFilter.value || "all";
  if (selected === "all") return true;
  return normalizeType(image.extension || image.contentType || "unknown") === selected;
}

function looksLikeIconOrLogo(image) {
  const name = `${image.safeBaseName || ""} ${image.originalName || ""}`.toLowerCase();
  const small = image.width && image.height && Math.max(image.width, image.height) <= 160;
  const named = /\b(icon|logo|avatar|close|menu|search|github|facebook|twitter|wechat|weibo)\b/.test(name);
  return Boolean(small || named);
}

function normalizeType(value) {
  const text = String(value || "unknown").toLowerCase();
  if (text.includes("jpeg")) return "jpg";
  if (text.includes("svg")) return "svg";
  if (text.includes("png")) return "png";
  if (text.includes("webp")) return "webp";
  if (text.includes("gif")) return "gif";
  if (text.includes("avif")) return "avif";
  if (text.includes("bmp")) return "bmp";
  if (text.includes("jpg")) return "jpg";
  return text.replace(/[^a-z0-9]+/g, "") || "unknown";
}

function getImages() {
  if (!task?.order || !task?.images) return [];
  return task.order.map((id) => task.images[id]).filter(Boolean);
}

function sortImages(images) {
  if (els.sortMode.value === "sizeDesc") {
    return [...images].sort((a, b) => {
      const aSize = (a.width || 0) * (a.height || 0);
      const bSize = (b.width || 0) * (b.height || 0);
      return bSize - aSize;
    });
  }
  return images;
}

function statusLabel(taskState) {
  const status = taskState?.status || "idle";
  if (status === "scanning" && taskState?.scanEndsAt) {
    const seconds = Math.max(0, Math.ceil((taskState.scanEndsAt - Date.now()) / 1000));
    return language === "zh" ? `扫描 ${seconds}s` : `Scanning ${seconds}s`;
  }
  return {
    idle: t("idle"),
    scanning: t("scanning"),
    watching: t("watching"),
    paused: t("paused"),
    stopped: t("stopped"),
  }[status] || "Idle";
}

function setBusy(busy) {
  for (const button of document.querySelectorAll("button")) {
    button.disabled = busy;
  }
}

function setDownloadBusy(busy) {
  els.downloadBtn.disabled = busy;
  els.stopDownloadBtn.disabled = !busy;
}

function showMessage(text) {
  els.message.hidden = !text;
  els.message.textContent = text || "";
}

function sendMessage(type, payload = {}) {
  return chrome.runtime.sendMessage({ type, ...payload });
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

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function applyLanguage() {
  document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  els.languageBtn.textContent = language === "zh" ? "EN" : "中文";
  els.aboutBtn.textContent = t("about");
  els.closeAboutBtn.textContent = t("close");
  els.aboutText.innerHTML = t("aboutHtml");

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }

  els.prefix.placeholder = language === "zh" ? "可选" : "optional";
  els.baseName.placeholder = language === "zh" ? "原名" : "original";
  els.suffix.placeholder = language === "zh" ? "可选" : "optional";
  updateStaticSelectLabels();
}

function updateStaticSelectLabels() {
  els.sortMode.querySelector('option[value="order"]').textContent = t("loadOrder");
  els.sortMode.querySelector('option[value="sizeDesc"]').textContent = t("sizeDesc");
  const allType = els.typeFilter.querySelector('option[value="all"]');
  if (allType) allType.textContent = t("allTypes");
}

function t(key, params = {}) {
  let value = TEXT[language][key] || TEXT.en[key] || key;
  for (const [name, replacement] of Object.entries(params)) {
    value = value.replaceAll(`{${name}}`, String(replacement));
  }
  return value;
}
