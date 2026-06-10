(() => {
  if (typeof window.__imageCollectorCleanup === "function") {
    window.__imageCollectorCleanup();
  }

  let observer = null;
  let watching = false;
  let debounceTimer = null;
  let messageHandler = null;

  messageHandler = (message, _sender, sendResponse) => {
    if (message.type === "SCAN_ONCE") {
      const images = collectImages();
      chrome.runtime.sendMessage({ type: "ADD_IMAGES", images });
      sendResponse({ ok: true, count: images.length });
      return true;
    }

    if (message.type === "START_WATCH") {
      watching = true;
      startObserver();
      const images = collectImages();
      chrome.runtime.sendMessage({ type: "ADD_IMAGES", images });
      sendResponse({ ok: true, count: images.length });
      return true;
    }

    if (message.type === "PAUSE_WATCH" || message.type === "STOP_WATCH" || message.type === "END_TASK") {
      watching = false;
      stopObserver();
      sendResponse({ ok: true });
      return true;
    }

    return false;
  };

  chrome.runtime.onMessage.addListener(messageHandler);

  window.__imageCollectorCleanup = () => {
    watching = false;
    stopObserver();
    if (messageHandler) {
      chrome.runtime.onMessage.removeListener(messageHandler);
      messageHandler = null;
    }
  };

  function startObserver() {
    stopObserver();
    observer = new MutationObserver(() => {
      if (!watching) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        chrome.runtime.sendMessage({ type: "ADD_IMAGES", images: collectImages() });
      }, 350);
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "srcset", "style", "poster", "data-src", "data-original", "data-lazy"],
    });
  }

  function stopObserver() {
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(debounceTimer);
  }

  function collectImages(root = document) {
    const items = [];
    collectFromDocument(root, items);
    collectPerformanceEntries(items);
    return dedupe(items);
  }

  function collectFromDocument(root, items) {
    const baseUrl = document.baseURI || location.href;
    const elements = root.querySelectorAll("*");

    for (const img of root.querySelectorAll("img")) {
      const candidates = [
        img.currentSrc,
        img.src,
        attr(img, "data-src"),
        attr(img, "data-original"),
        attr(img, "data-lazy"),
        attr(img, "data-url"),
        attr(img, "data-img"),
        attr(img, "data-image"),
        attr(img, "data-full"),
        attr(img, "data-large"),
        attr(img, "data-file"),
        attr(img, "data-xkrllgl"),
        ...parseSrcset(attr(img, "srcset")),
      ];
      for (const url of candidates) {
        pushItem(items, url, baseUrl, "img", img.naturalWidth, img.naturalHeight);
      }
    }

    for (const source of root.querySelectorAll("picture source, source[srcset]")) {
      for (const url of parseSrcset(attr(source, "srcset"))) {
        pushItem(items, url, baseUrl, "srcset");
      }
    }

    for (const video of root.querySelectorAll("video[poster]")) {
      pushItem(items, attr(video, "poster"), baseUrl, "poster");
    }

    for (const element of Array.from(elements).slice(0, 2500)) {
      try {
        for (const url of extractCssUrls(element.getAttribute("style") || "")) {
          pushItem(items, url, baseUrl, "style");
        }
        for (const name of element.getAttributeNames()) {
          const value = element.getAttribute(name) || "";
          if (/^(src|href|poster)$/i.test(name) || name.startsWith("data-")) {
            pushItem(items, value, baseUrl, `attr:${name}`);
            for (const url of extractEmbeddedImageUrls(value)) {
              pushItem(items, url, baseUrl, `embedded:${name}`);
            }
          }
        }
        const backgroundImage = getComputedStyle(element).backgroundImage;
        if (backgroundImage && backgroundImage !== "none") {
          for (const url of extractCssUrls(backgroundImage)) {
            pushItem(items, url, baseUrl, "background");
          }
        }
      } catch {
        // Ignore elements that cannot expose style information.
      }

      if (element.shadowRoot) {
        collectFromDocument(element.shadowRoot, items);
      }
    }
  }

  function collectPerformanceEntries(items) {
    try {
      for (const entry of performance.getEntriesByType("resource")) {
        if (entry.initiatorType === "img" || entry.initiatorType === "css" || looksLikeImage(entry.name)) {
          pushItem(items, entry.name, location.href, "resource");
        }
      }
    } catch {
      // Some pages restrict performance entries.
    }
  }

  function pushItem(items, rawUrl, baseUrl, source, width = 0, height = 0) {
    const url = cleanUrl(rawUrl, baseUrl);
    if (!url) return;
    items.push({ url, source, width, height });
  }

  function cleanUrl(rawUrl, baseUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim().replace(/^["']|["']$/g, "");
    if (!trimmed || trimmed === "none" || trimmed === "about:blank") return "";
    if (trimmed.startsWith("blob:")) return "";
    if (trimmed.startsWith("data:image/") && trimmed.length > 250000) return "";
    if (trimmed.startsWith("data:") && !trimmed.startsWith("data:image/")) return "";
    try {
      return new URL(trimmed, baseUrl).href;
    } catch {
      return "";
    }
  }

  function parseSrcset(srcset) {
    if (!srcset) return [];
    return srcset
      .split(",")
      .map((part) => part.trim().split(/\s+/)[0])
      .filter(Boolean);
  }

  function extractCssUrls(value) {
    if (!value || value === "none") return [];
    const urls = [];
    const regex = /url\((["']?)(.*?)\1\)/g;
    let match;
    while ((match = regex.exec(value))) {
      urls.push(match[2]);
    }
    return urls;
  }

  function extractEmbeddedImageUrls(value) {
    const text = String(value || "").replaceAll("\\/", "/");
    const urls = [];
    const regex = /(https?:\/\/[^\s"'<>\\]+?\.(?:jpg|jpeg|png|webp|gif|avif|svg|bmp)(?:\?[^\s"'<>\\]*)?)/gi;
    let match;
    while ((match = regex.exec(text))) {
      urls.push(match[1]);
    }
    return urls;
  }

  function attr(element, name) {
    return element.getAttribute(name) || "";
  }

  function looksLikeImage(url) {
    return /\.(jpg|jpeg|png|webp|gif|avif|svg|bmp)([?#].*)?$/i.test(url || "");
  }

  function dedupe(items) {
    const seen = new Set();
    return items.filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
  }
})();
