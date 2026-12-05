(() => {
  const WIDTH = 128;
  const HEIGHT = 64;

  const input = document.querySelector("#image-input");
  const dropzone = document.querySelector("#dropzone");
  const canvas = document.querySelector("#preview");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const stage = document.querySelector("#preview-stage");
  const emptyPreview = document.querySelector("#preview-empty");
  const threshold = document.querySelector("#threshold");
  const thresholdValue = document.querySelector("#threshold-value");
  const dither = document.querySelector("#dither");
  const invert = document.querySelector("#invert");
  const imageName = document.querySelector("#image-name");
  const pixelCount = document.querySelector("#pixel-count");
  const output = document.querySelector("#program-output");
  const copyButton = document.querySelector("#copy-button");
  const livePreviewButton = document.querySelector("#live-preview-button");
  const previewToggleButton = document.querySelector("#preview-toggle-button");
  const downloadButton = document.querySelector("#download-button");
  const downloadHint = document.querySelector("#download-hint");
  const announcer = document.querySelector("#announcer");
  const helpButton = document.querySelector("#help-button");
  const helpDialog = document.querySelector("#help-dialog");
  const helpCloseButton = document.querySelector("#help-close-button");

  let sourceImage = null;
  let sourceUrl = null;
  let programText = "";
  let redrawPending = false;
  let livePreviewFrame = null;
  let previewVisible = true;

  function announce(message) {
    announcer.textContent = message;
  }

  function cancelLivePreview() {
    if (livePreviewFrame !== null) {
      cancelAnimationFrame(livePreviewFrame);
      livePreviewFrame = null;
    }
    livePreviewButton.disabled = !sourceImage || !previewVisible;
    livePreviewButton.innerHTML = '<span aria-hidden="true">▶</span> DRAW LEFT TO RIGHT';
  }

  function loadFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      announce("That file is not an image. Choose a PNG, JPG, WEBP, or GIF.");
      imageName.textContent = "Please choose an image file.";
      return;
    }

    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      sourceImage = image;
      imageName.textContent = file.name;
      threshold.disabled = false;
      dither.disabled = false;
      invert.disabled = false;
      drawPreview();
      announce(`${file.name} loaded. TI-86 preview and program are ready.`);
    };
    image.onerror = () => {
      cancelLivePreview();
      URL.revokeObjectURL(sourceUrl);
      sourceUrl = null;
      sourceImage = null;
      stage.classList.remove("has-image");
      emptyPreview.removeAttribute("aria-hidden");
      context.clearRect(0, 0, WIDTH, HEIGHT);
      pixelCount.textContent = "—";
      programText = "";
      output.innerHTML = '<span class="code-placeholder">Your TI-86 program will appear here.</span>';
      copyButton.disabled = true;
      livePreviewButton.disabled = true;
      downloadButton.disabled = true;
      threshold.disabled = true;
      dither.disabled = true;
      invert.disabled = true;
      downloadHint.textContent = "Select an image to generate your program";
      imageName.textContent = "This image could not be opened.";
      announce("This image could not be opened. Try another image file.");
    };
    image.src = sourceUrl;
  }

  function getGrayscaleImage() {
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const scale = Math.min(WIDTH / sourceImage.naturalWidth, HEIGHT / sourceImage.naturalHeight);
    const drawWidth = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
    const drawHeight = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
    const left = Math.floor((WIDTH - drawWidth) / 2);
    const top = Math.floor((HEIGHT - drawHeight) / 2);
    context.drawImage(sourceImage, left, top, drawWidth, drawHeight);

    const imageData = context.getImageData(0, 0, WIDTH, HEIGHT);
    const gray = new Float32Array(WIDTH * HEIGHT);
    for (let i = 0; i < gray.length; i++) {
      const offset = i * 4;
      gray[i] = imageData.data[offset] * 0.299
        + imageData.data[offset + 1] * 0.587
        + imageData.data[offset + 2] * 0.114;
    }
    return gray;
  }

  function convertToMonochrome(gray) {
    const cutoff = Number(threshold.value);
    const pixels = new Uint8Array(WIDTH * HEIGHT);

    if (!dither.checked) {
      for (let i = 0; i < gray.length; i++) {
        const isInk = gray[i] < cutoff;
        pixels[i] = invert.checked ? Number(!isInk) : Number(isInk);
      }
      return pixels;
    }

    const adjusted = gray.slice();
    for (let row = 0; row < HEIGHT; row++) {
      for (let column = 0; column < WIDTH; column++) {
        const index = row * WIDTH + column;
        const oldValue = adjusted[index];
        const newValue = oldValue < cutoff ? 0 : 255;
        const error = oldValue - newValue;
        pixels[index] = invert.checked ? Number(newValue !== 0) : Number(newValue === 0);

        if (column + 1 < WIDTH) adjusted[index + 1] += error * 7 / 16;
        if (row + 1 < HEIGHT) {
          if (column > 0) adjusted[index + WIDTH - 1] += error * 3 / 16;
          adjusted[index + WIDTH] += error * 5 / 16;
          if (column + 1 < WIDTH) adjusted[index + WIDTH + 1] += error / 16;
        }
      }
    }
    return pixels;
  }

  function buildProgram(pixels) {
    const commands = [
      ":ClDrw",
      ":0→Xmin",
      `:${WIDTH - 1}→Xmax`,
      ":1→Xscl",
      ":0→Ymin",
      `:${HEIGHT - 1}→Ymax`,
      ":1→Yscl",
    ];
    let inkPixels = 0;
    let drawCommands = 0;

    function forEachRun(vertical, callback) {
      const lineCount = vertical ? WIDTH : HEIGHT;
      const lineLength = vertical ? HEIGHT : WIDTH;
      for (let line = 0; line < lineCount; line++) {
        let position = 0;
        while (position < lineLength) {
          const index = vertical ? position * WIDTH + line : line * WIDTH + position;
          if (!pixels[index]) {
            position++;
            continue;
          }

          const start = position;
          while (position + 1 < lineLength) {
            const nextIndex = vertical
              ? (position + 1) * WIDTH + line
              : line * WIDTH + position + 1;
            if (!pixels[nextIndex]) break;
            position++;
          }
          callback(line, start, position);
          position++;
        }
      }
    }

    let horizontalRunCount = 0;
    let verticalRunCount = 0;
    forEachRun(false, () => horizontalRunCount++);
    forEachRun(true, () => verticalRunCount++);
    const vertical = verticalRunCount < horizontalRunCount;

    forEachRun(vertical, (line, start, end) => {
      inkPixels += end - start + 1;
      drawCommands++;

      if (start === end) {
        const row = vertical ? start : line;
        const column = vertical ? line : start;
        commands.push(`:Pxl-On(${row},${column})`);
      } else if (vertical) {
        commands.push(`:Line(${line},${HEIGHT - start - 1},${line},${HEIGHT - end - 1})`);
      } else {
        const graphY = HEIGHT - line - 1;
        commands.push(`:Line(${start},${graphY},${end},${graphY})`);
      }
    });

    return { text: commands.join("\n"), inkPixels, drawCommands };
  }

  function drawPreview({ animate = false } = {}) {
    if (!sourceImage) return;
    cancelLivePreview();
    const gray = getGrayscaleImage();
    const pixels = convertToMonochrome(gray);
    const frame = context.createImageData(WIDTH, HEIGHT);
    let inkPixels = 0;

    for (let i = 0; i < pixels.length; i++) {
      const value = pixels[i] ? 0 : 255;
      const offset = i * 4;
      frame.data[offset] = value;
      frame.data[offset + 1] = value;
      frame.data[offset + 2] = value;
      frame.data[offset + 3] = 255;
      if (pixels[i]) inkPixels++;
    }

    if (animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animatePixels(pixels, frame);
    } else {
      context.putImageData(frame, 0, 0);
    }
    stage.classList.add("has-image");
    emptyPreview.setAttribute("aria-hidden", "true");
    pixelCount.textContent = inkPixels.toLocaleString();
    const program = buildProgram(pixels);
    programText = program.text;
    output.textContent = program.text;
    copyButton.disabled = false;
    downloadButton.disabled = false;
    downloadHint.textContent = `${program.inkPixels.toLocaleString()} pixels · ${program.drawCommands.toLocaleString()} draw commands · ${program.text.length.toLocaleString()} characters`;
  }

  function animatePixels(pixels, frame) {
    for (let i = 0; i < pixels.length; i++) {
      const offset = i * 4;
      frame.data[offset] = 255;
      frame.data[offset + 1] = 255;
      frame.data[offset + 2] = 255;
    }
    context.putImageData(frame, 0, 0);

    const inkPositions = [];
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i]) inkPositions.push(i);
    }

    if (!inkPositions.length) {
      announce("Live preview complete. This image has no dark pixels to draw.");
      return;
    }

    livePreviewButton.disabled = true;
    livePreviewButton.innerHTML = '<span aria-hidden="true">…</span> DRAWING LEFT TO RIGHT';
    const pixelsPerFrame = Math.max(1, Math.ceil(inkPositions.length / 150));
    let position = 0;

    function drawBatch() {
      const batchEnd = Math.min(position + pixelsPerFrame, inkPositions.length);
      context.fillStyle = "#000";
      for (; position < batchEnd; position++) {
        const index = inkPositions[position];
        context.fillRect(index % WIDTH, Math.floor(index / WIDTH), 1, 1);
      }

      if (position < inkPositions.length) {
        livePreviewFrame = requestAnimationFrame(drawBatch);
      } else {
        livePreviewFrame = null;
        livePreviewButton.disabled = false;
        livePreviewButton.innerHTML = '<span aria-hidden="true">▶</span> DRAW LEFT TO RIGHT';
        announce(`Left-to-right preview complete. Drew ${inkPositions.length.toLocaleString()} pixels row by row.`);
      }
    }

    announce(`Left-to-right preview started. Drawing ${inkPositions.length.toLocaleString()} pixels row by row.`);
    livePreviewFrame = requestAnimationFrame(drawBatch);
  }

  function scheduleDraw() {
    if (!sourceImage) return;
    cancelLivePreview();
    if (redrawPending) return;
    redrawPending = true;
    requestAnimationFrame(() => {
      redrawPending = false;
      drawPreview();
    });
  }

  input.addEventListener("change", () => loadFile(input.files[0]));
  for (const eventName of ["dragenter", "dragover"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragging");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("is-dragging");
    });
  }
  dropzone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });
  threshold.addEventListener("input", () => {
    thresholdValue.value = threshold.value;
    scheduleDraw();
  });
  helpButton.addEventListener("click", () => helpDialog.showModal());
  helpCloseButton.addEventListener("click", () => helpDialog.close());
  helpDialog.addEventListener("click", (event) => {
    if (event.target === helpDialog) helpDialog.close();
  });
  dither.addEventListener("change", scheduleDraw);
  invert.addEventListener("change", scheduleDraw);
  livePreviewButton.addEventListener("click", () => drawPreview({ animate: true }));
  previewToggleButton.addEventListener("click", () => {
    previewVisible = !previewVisible;
    stage.hidden = !previewVisible;
    previewToggleButton.textContent = previewVisible ? "HIDE PREVIEW" : "SHOW PREVIEW";
    previewToggleButton.setAttribute("aria-expanded", String(previewVisible));
    cancelLivePreview();
    if (sourceImage) drawPreview();
  });

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(programText);
      copyButton.innerHTML = "<span aria-hidden=\"true\">✓</span> COPIED";
      announce("TI-86 program copied to clipboard.");
      window.setTimeout(() => {
        copyButton.innerHTML = "<span aria-hidden=\"true\">⧉</span> COPY";
      }, 1600);
    } catch (error) {
      announce("Clipboard access failed. Select and copy the program text instead.");
      downloadHint.textContent = "Clipboard access failed — select the program text to copy it.";
    }
  });

  downloadButton.addEventListener("click", () => {
    const blob = new Blob([programText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const baseName = (imageName.textContent.replace(/\.[^.]+$/, "").replace(/[^a-z0-9._-]+/gi, "-")) || "image";
    link.href = url;
    link.download = `${baseName}-ti86.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce("TI-86 BASIC source downloaded.");
  });
})();
