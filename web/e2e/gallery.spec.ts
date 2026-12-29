import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

test("opens source previews and navigates between files", async ({ page }) => {
  const items = ["main.go", "next.go"].map((name) => ({
    name,
    path: `/${name}`,
    type: "other",
    sourceLanguage: "go",
    url: `/fs/${name}`,
    viewerUrl: `/post/?path=%2F${name}`,
    modified: "2026-01-01",
    size: 12,
  }));
  await page.route("**/api/gallery?*", (route) =>
    route.fulfill({ json: { items, page: 1, pages: 1, total: 2 } }),
  );
  await page.route("**/api/media?*", (route) => {
    const first =
      new URL(route.request().url()).searchParams.get("path") === items[0].path;
    return route.fulfill({
      json: {
        item: items[first ? 0 : 1],
        previous: first ? undefined : items[0].viewerUrl,
        next: first ? items[1].viewerUrl : undefined,
        position: first ? 1 : 2,
        total: 2,
        galleryUrl: "/?path=%2F",
      },
    });
  });
  await page.route("**/fs/*.go", (route) =>
    route.fulfill({
      contentType: "text/plain",
      body: "package main\n// Source preview",
    }),
  );
  await page.goto("/?path=%2F");
  await page.getByRole("link", { name: "Open main.go", exact: true }).click();
  const viewer = page.getByRole("dialog", { name: "Media viewer" });
  const preview = viewer.getByRole("region", {
    name: "Source code for main.go",
  });
  await expect(preview.locator(".hljs-keyword")).toHaveText("package");
  await expect(preview.locator(".source-gutter")).toHaveText("1\n2");
  const download = viewer.getByRole("link", { name: "Download", exact: true });
  await expect(download).toHaveAttribute("download", "");
  await expect(download).toHaveAttribute("href", "/fs/main.go");
  await viewer.getByRole("button", { name: "Next item" }).click();
  await expect(
    viewer.getByRole("region", { name: "Source code for next.go" }),
  ).toBeVisible();
  await viewer.getByRole("button", { name: "Previous item" }).click();
  await expect(preview).toBeVisible();
  await viewer.getByRole("button", { name: /Close/ }).click();
  await expect(
    page.getByRole("link", { name: "Open main.go", exact: true }),
  ).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  test(`file fallback tiles in ${theme} theme`, async ({ page }, testInfo) => {
    const files = [
      { name: "Album", type: "dir", icon: "dir", label: "" },
      {
        name: "Photo.PNG",
        type: "image",
        icon: "image",
        label: "PNG",
        thumbnail: "/broken.png",
      },
      { name: "Clip.mp4", type: "video", icon: "video", label: "MP4" },
      { name: "Track.flac", type: "audio", icon: "audio", label: "FLAC" },
      { name: "Guide.pdf", type: "other", icon: "pdf", label: "PDF" },
      { name: "Draft.docx", type: "other", icon: "document", label: "DOCX" },
      {
        name: "Budget.xlsx",
        type: "other",
        icon: "spreadsheet",
        label: "XLSX",
      },
      { name: "Talk.pptx", type: "other", icon: "presentation", label: "PPTX" },
      { name: "Backup.zip", type: "other", icon: "archive", label: "ZIP" },
      { name: "main.go", type: "other", icon: "code", label: "GO" },
      {
        name: "Sample.unrecognizedextensionformat",
        type: "other",
        icon: "file",
        label: "UNRECOGNIZEDEXTENSIONFORMAT",
      },
      { name: "LICENSE", type: "other", icon: "file", label: "" },
    ];
    await page.route("**/broken.png", (route) => route.abort());
    await page.route("**/api/gallery?*", (route) =>
      route.fulfill({
        json: {
          items: [
            ...files,
            { name: "Loaded.svg", type: "image", thumbnail: "/fs/1.svg" },
          ].map((file) => ({
            ...file,
            path: `/${file.name}`,
            url: `/fs/${file.name}`,
            viewerUrl: `/post/?path=${encodeURIComponent(file.name)}`,
          })),
          page: 1,
          pages: 1,
          total: files.length + 1,
        },
      }),
    );
    await page.goto("/?path=%2F");
    await page.getByRole("combobox", { name: "Theme" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

    for (const file of files) {
      const link = page.getByRole("link", {
        name: `Open ${file.name}`,
        exact: true,
      });
      await link.scrollIntoViewIfNeeded();
      const placeholder = link.locator(`.file-tile-${file.icon}`);
      await expect(placeholder.locator("svg")).toBeVisible();
      const label = placeholder.locator(".file-extension");
      if (file.label) {
        await expect(label).toHaveText(file.label);
        const labelBox = (await label.boundingBox())!;
        const tileBox = (await placeholder.boundingBox())!;
        expect(labelBox.x).toBeGreaterThan(tileBox.x);
        expect(labelBox.x + labelBox.width).toBeLessThan(
          tileBox.x + tileBox.width,
        );
        expect(labelBox.y + labelBox.height).toBeLessThan(
          tileBox.y + tileBox.height,
        );
      } else {
        await expect(label).toHaveCount(0);
      }
    }
    const loaded = page.getByRole("link", { name: "Open Loaded.svg" });
    await loaded.scrollIntoViewIfNeeded();
    await expect
      .poll(() => loaded.locator("img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath("file-tiles.png"),
      fullPage: true,
    });
  });

  test(`directory collages in ${theme} theme`, async ({ page }, testInfo) => {
    await page.route("**/api/gallery?*", (route) =>
      route.fulfill({
        json: {
          items: Array.from({ length: 5 }, (_, count) => ({
            name: `Folder ${count}`,
            path: `/folder${count}`,
            type: "dir",
            url: `/?path=%2Ffolder${count}%2F`,
            viewerUrl: "",
            size: 0,
            modified: "2026-01-01",
            width: 0,
            height: 0,
            previews: Array.from({ length: count }, (_, i) => `/fs/${i}.svg`),
          })),
          path: "/",
          page: 1,
          pages: 1,
          total: 5,
          infinite: false,
          version: "test",
        },
      }),
    );
    await page.goto("/?path=%2F");
    await page.getByRole("combobox", { name: "Theme" }).selectOption(theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (let count = 1; count <= 4; count++) {
      const link = page.getByRole("link", {
        name: `Open Folder ${count}`,
        exact: true,
      });
      await link.scrollIntoViewIfNeeded();
      await expect(link.locator("img")).toHaveCount(count);
      await expect(link.locator(".folder-badge")).toBeVisible();
      const cells = await link.locator(".directory-cell").evaluateAll((cells) =>
        cells.map((cell) => {
          const r = cell.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }),
      );
      const box = (await link.boundingBox())!;
      expect(Math.abs(box.width / box.height - 4 / 3)).toBeLessThan(0.02);
      expect(cells.every((cell) => cell.w > 0 && cell.h > 0)).toBe(true);
      if (count === 2) {
        expect(cells[0].y).toBe(cells[1].y);
        expect(cells[1].x).toBeGreaterThan(cells[0].x);
      }
      if (count === 3) {
        expect(cells[0].h).toBeGreaterThan(cells[1].h * 1.9);
        expect(cells[1].x).toBe(cells[2].x);
      }
      if (count === 4) {
        expect(cells[0].y).toBe(cells[1].y);
        expect(cells[2].y).toBeGreaterThan(cells[0].y);
      }
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`collages-${theme}.png`),
      fullPage: true,
    });
    await page
      .getByRole("link", { name: "Open Folder 4", exact: true })
      .click();
    await expect(page).toHaveURL(/path=%2Ffolder4%2F/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/gallery?*", async (route) => {
    const p = new URL(route.request().url()).searchParams;
    const page = Number(p.get("p") || 1);
    await route.fulfill({
      json: {
        items: Array.from({ length: 12 }, (_, i) => {
          const n = (page - 1) * 12 + i + 1;
          const viewer = new URLSearchParams({ path: "/" + n + ".svg" });
          for (const key of ["type", "q", "ext"]) {
            for (const value of p.getAll(key)) viewer.append(key, value);
          }
          if (page > 1) viewer.set("p", String(page));
          return {
            name: `Image ${n}`,
            path: `/${n}.svg`,
            type: "image",
            url: `/fs/${n}.svg`,
            thumbnail: `/fs/${n}.svg`,
            viewerUrl: "/post/?" + viewer,
            size: 100,
            modified: "2026-01-01",
            width: 640,
            height: 480,
          };
        }),
        path: "/",
        page,
        pages: 3,
        total: 36,
        infinite: p.get("ext") !== "paged",
        version: "test",
      },
    });
  });
  await page.route("**/api/media?*", async (route) => {
    const p = new URL(route.request().url()).searchParams;
    const n = Number((p.get("path") || "/1.svg").match(/\d+/)?.[0]);
    function mediaURL(n: number, gallery = false) {
      const params = new URLSearchParams(p);
      params.set("path", gallery ? "/" : `/${n}.svg`);
      const number = Math.ceil(n / 12);
      if (number === 1) params.delete("p");
      else params.set("p", String(number));
      return (gallery ? "/?" : "/post/?") + params;
    }
    await route.fulfill({
      json: {
        item: {
          name: `Image ${n}`,
          path: `/${n}.svg`,
          type: "image",
          url: `/fs/${n}.svg`,
          size: 100,
          modified: "2026-01-01",
        },
        position: n,
        total: 36,
        previous: n > 1 ? mediaURL(n - 1) : "",
        next: n < 36 ? mediaURL(n + 1) : "",
        galleryUrl: mediaURL(n, true),
      },
    });
  });
  await page.route("**/fs/*.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#537b96"/></svg>',
    }),
  );
});
test("infinite-scroll viewer preserves tiles, scroll, focus, and history", async ({
  page,
}) => {
  await page.goto("/?path=%2F");
  await page
    .getByRole("button", { name: "Load more", exact: true })
    .dispatchEvent("click");
  await expect(
    page.getByRole("link", { name: "Image 13", exact: true }),
  ).toBeVisible();
  const tile = page.getByRole("link", { name: "Image 13", exact: true });
  await expect(tile).toHaveCount(1);
  await tile.scrollIntoViewIfNeeded();
  await tile.focus();
  await expect(page.locator(".grid")).toHaveAttribute("aria-busy", "false");
  const y = await page.evaluate(() => scrollY);
  const count = await page.locator("article").count();
  await tile.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Next item" }).click();
  await expect(page.getByRole("heading", { name: "Image 14" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.locator("article").count()).toBe(count);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(5);
  await expect(tile).toBeFocused();
  await page.goForward();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("standalone links and pagination", async ({ page }, testInfo) => {
  await page.goto("/post/?path=%2F2.svg");
  await expect(page.getByRole("heading", { name: "Image 2" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("viewer.png") });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "← Gallery" }).click();
  await expect(page.getByRole("heading", { name: "Your files" })).toBeVisible();
  await page.goto("/?path=%2F&ext=paged");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Image 13", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Image 1", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("gallery.png") });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("reloading an infinite-scroll modal can load earlier pages", async ({
  page,
}) => {
  await page.goto("/?path=%2F");
  await page
    .getByRole("button", { name: "Load more", exact: true })
    .dispatchEvent("click");
  await expect(
    page.getByRole("link", { name: "Image 13", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Image 13", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "← Gallery" }).click();
  await expect(
    page.getByRole("link", { name: "Image 13", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Load earlier", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Image 1", exact: true }),
  ).toBeVisible();
});

test("modal keyboard focus and realtime search", async ({ page, isMobile }) => {
  await page.goto("/?path=%2F");
  const search = page.getByPlaceholder("Find a filename");
  await search.fill("Image");
  await expect(page).toHaveURL(/q=Image/);
  await expect(search).toBeFocused();
  const tile = page.getByRole("link", { name: "Image 1", exact: true });
  await tile.click();
  await expect(page.getByRole("heading", { name: "Image 1" })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    isMobile
      ? page.getByRole("button", { name: "Details", exact: true })
      : page.getByRole("link", { name: "Open original" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "✕ Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tile).toBeFocused();
});

test("mobile viewer toggles controls, expands details and handles gestures", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "Touch layout");
  await page.goto("/?path=%2F");
  await page.getByRole("link", { name: "Open Image 1", exact: true }).tap();
  const stage = page.locator(".stage");
  await expect(page.locator(".full-image")).toBeVisible();
  await stage.tap();
  await expect(page.locator(".viewer-toolbar")).toBeHidden();
  await stage.tap();
  await page.getByRole("button", { name: "Details", exact: true }).tap();
  await expect(
    page.getByRole("link", { name: "Download", exact: true }),
  ).toBeVisible();
  expect(
    (await page.locator(".media-details h2").boundingBox())!.width,
  ).toBeGreaterThan(170);
  await page.screenshot({ path: testInfo.outputPath("details.png") });
  await page.getByRole("button", { name: "Hide details" }).tap();
  const swipe = async (x: number, y: number) => {
    const start = { identifier: 1, clientX: 240, clientY: 180 };
    const end = { ...start, clientX: x, clientY: y };
    await stage.dispatchEvent("touchstart", { touches: [start] });
    await stage.dispatchEvent("touchmove", { touches: [end] });
    await stage.dispatchEvent("touchend", {
      touches: [],
      changedTouches: [end],
    });
  };
  await swipe(80, 185);
  await expect(page.getByRole("heading", { name: "Image 2" })).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(stage).toHaveCSS("height", "390px");
  await swipe(240, 320);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Open Image 1", exact: true }),
  ).toBeFocused();
});

for (const action of ["Gallery button", "browser Back"] as const) {
  test(`returning with ${action} after reload restores the selected tile`, async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto("/?path=%2F");
    await page
      .getByRole("button", { name: "Load more", exact: true })
      .dispatchEvent("click");
    const tile = page.getByRole("link", { name: "Open Image 24", exact: true });
    await tile.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Image 24" })).toBeVisible();

    if (action === "Gallery button") {
      await page.getByRole("button", { name: "← Gallery" }).click();
    } else {
      await page.goBack();
    }

    await expect(page).toHaveURL(/p=2/);
    await expect(tile).toBeFocused();
    await expect(tile).toBeInViewport();
  });
}

test("reload loads only the selected page and scroll fetches adjacent pages", async ({
  page,
  isMobile,
}) => {
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 500 });
  const requests: number[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/gallery")
      requests.push(Number(url.searchParams.get("p") || 1));
  });
  const earlierRequested = Promise.withResolvers<void>();
  const releaseEarlier = Promise.withResolvers<void>();
  await page.route("**/api/gallery?*", async (route) => {
    if (
      !new URL(route.request().url()).searchParams.has("p") ||
      new URL(route.request().url()).searchParams.get("p") === "1"
    ) {
      earlierRequested.resolve();
      await releaseEarlier.promise;
    }
    await route.fallback();
  });

  await page.goto("/post/?path=%2F24.svg&p=2&q=svg");
  await page.waitForLoadState("networkidle");
  requests.length = 0;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Image 24" })).toBeVisible();
  await page.getByRole("button", { name: "← Gallery" }).click();
  const selected = page.getByRole("link", {
    name: "Open Image 24",
    exact: true,
  });
  await expect(selected).toBeFocused();
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([2]);

  await page.evaluate(() => scrollTo(0, 0));
  await earlierRequested.promise;
  const anchor = page.getByRole("link", { name: "Open Image 13", exact: true });
  const previousY = (await anchor.boundingBox())!.y;
  releaseEarlier.resolve();
  const firstTile = page.getByRole("link", {
    name: "Open Image 1",
    exact: true,
  });
  await expect(firstTile).toHaveCount(1);
  expect(Math.abs((await anchor.boundingBox())!.y - previousY)).toBeLessThan(5);
  expect(requests).toEqual([2, 1]);

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(
    page.getByRole("link", { name: "Open Image 25", exact: true }),
  ).toHaveCount(1);
  expect(requests).toEqual([2, 1, 3]);
  await expect(selected).toHaveCount(1);
  await expect(page).toHaveURL(/q=svg/);
});

test("frosted backdrop stays visible around the desktop viewer", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Desktop modal");
  await page.goto("/?path=%2F");
  await page.getByRole("link", { name: "Open Image 1", exact: true }).click();
  const backdrop = page.locator(".viewer-backdrop");
  await expect(backdrop).toHaveCSS("backdrop-filter", /blur\(/);
  await expect(backdrop).toHaveCSS("background-color", "rgba(7, 21, 27, 0.45)");
});

test("phone video keeps its full frame and reachable controls in portrait and landscape", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(!isMobile, "Touch layout");
  const format = await page.evaluate(() =>
    document
      .createElement("video")
      .canPlayType('video/mp4; codecs="avc1.64000a"')
      ? "mp4"
      : "webm",
  );
  const filename = `test-pattern.${format}`;
  const clip = {
    name: filename,
    path: `/${filename}`,
    type: "video",
    url: `/fs/${filename}`,
    viewerUrl: `/post/?path=%2F${filename}`,
    size: 1024,
    modified: "2026-01-01",
  };
  await page.route("**/api/media?*", (route) =>
    route.fulfill({
      json: { item: clip, position: 1, total: 1, galleryUrl: "/?path=%2F" },
    }),
  );
  await page.route(`**${clip.url}`, (route) =>
    route.fulfill({
      path: fileURLToPath(new URL(`./fixtures/${filename}`, import.meta.url)),
      contentType: `video/${format}`,
    }),
  );
  await page.goto(clip.viewerUrl);
  const player = page.locator(".video-preview");
  const picture = player.locator(".image-viewport");
  const controls = page.getByRole("group", { name: "Video playback controls" });
  await expect(page.getByRole("slider", { name: "Seek video" })).toBeEnabled();

  for (const viewport of [
    { width: 402, height: 654 },
    { width: 320, height: 480 },
    { width: 874, height: 292 },
    { width: 568, height: 260 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(async () => (await picture.boundingBox())!.height)
      .toBe(viewport.height);
    const toolbar = (await page.locator(".viewer-toolbar").boundingBox())!;
    const zoom = (await page
      .getByRole("group", { name: "Video zoom" })
      .boundingBox())!;
    expect(zoom.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    const frame = (await picture.boundingBox())!;
    const video = (await picture.locator("video").boundingBox())!;
    expect(video).toEqual(frame);
    const dock = (await controls.boundingBox())!;
    expect(dock.y + dock.height).toBeLessThanOrEqual(viewport.height);
    expect(dock.x + dock.width).toBeLessThanOrEqual(viewport.width);
    await expect(
      page.getByRole("button", { name: "Fullscreen" }),
    ).toBeInViewport();
    if (viewport.width < viewport.height) {
      const options = page.getByRole("button", { name: "Playback options" });
      await options.tap();
      await expect(
        page.getByRole("combobox", { name: "Playback speed" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Loop video" }),
      ).toBeVisible();
      await options.tap();
      await expect(
        page.getByRole("combobox", { name: "Playback speed" }),
      ).toBeHidden();
    }
  }

  await page.getByRole("button", { name: "Play", exact: true }).tap();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => picture.locator("video").evaluate((video) => video.currentTime))
    .toBeGreaterThan(0.2);
  await page.getByRole("button", { name: "Pause", exact: true }).tap();
  await page.getByRole("button", { name: "Details", exact: true }).tap();
  await expect(
    page.getByRole("link", { name: "Download", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide details" }).tap();
  await page.screenshot({ path: testInfo.outputPath("landscape-video.png") });

  await picture.tap();
  await expect(controls).toBeHidden();
  await expect
    .poll(async () => (await picture.boundingBox())!.height)
    .toBe(260);
  await picture.tap();
  await expect(controls).toBeVisible();
});
