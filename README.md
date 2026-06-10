# PicMaster

PicMaster is a Chrome Manifest V3 extension for finding images on the current page, filtering the results, and downloading only the files you select.

## Features

- Scan the current tab for visible and embedded image resources.
- Watch a page for newly inserted images.
- Preview results before downloading.
- Filter by image width, type, minimum width, and minimum height.
- Sort results by page order or from large to small.
- Select the current page, all filtered results, or individual images.
- Customize download folder, prefix, suffix, and optional base file name.
- Stop scanning or downloading without clearing already found results.
- Use Chrome's default download location and avoid overwriting existing files.
- Optionally save a download manifest.

## Install Locally

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select the project folder that contains `manifest.json`.

For local `file://` testing, open the extension details page and enable `Allow access to file URLs`.

## Basic Use

1. Open a page that contains images.
2. Click the PicMaster extension icon.
3. Click `Scan Page`.
4. Adjust filters and selection as needed.
5. Click `Download Selected`.

Use `Watch` when the page loads images dynamically. Use `Stop Keep` to stop scanning while keeping the current results. Use `End Clear` to clear the current task.

## Download Naming

- If no custom name is set, PicMaster uses the original file name when possible.
- Prefix and suffix are optional.
- If a custom base name is set, PicMaster adds an increasing number to avoid repeated names.
- Chrome is asked to use a unique file name if a file already exists.

## Privacy

PicMaster runs locally in Chrome. It does not upload images, page URLs, browsing history, or scan results to any external server.

Temporary scan results are kept in extension memory and are cleared when the task ends, the tab closes, or the browser restarts.

## Test Page

This repository includes a local fixture page for basic testing:

```text
test-pages/image-fixture.html
```

Suggested checks:

1. Load the extension in Chrome.
2. Open the test page.
3. Click `Scan Page` and confirm images appear.
4. Try width and type filters.
5. Select a few images and click `Download Selected`.
6. Confirm the downloaded files appear under Chrome's download folder.
7. Click `End Clear` and confirm the temporary results are cleared.

