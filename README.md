# heheserver
[![Go](https://github.com/wsand02/heheserver/actions/workflows/go.yml/badge.svg)](https://github.com/wsand02/heheserver/actions/workflows/go.yml)
![GitHub Tag](https://img.shields.io/github/v/tag/wsand02/heheserver)

A readonly http file server with file omission using heheignore files.
Written in Go.

Made it because the built-in Python web server didn't properly support serving videos,
and I didn't want to use the bloated http-server in the node ecosystem.

Primarily intended for quick file sharing on trusted local networks. It does not implement
authentication or other security features required for safe exposure to the public internet.

## Features
- Lightweight, read-only HTTP file server
- Single static binary
- `.heheignore` file omission — matching files are hidden from every directory index *and* made un-openable, as if they don't exist
- Optional embedded gallery for images, video, and audio, with thumbnails and a single-item post view
- Filter the gallery by file type, filename, or extension — updates in realtime, with shareable filter URLs
- Thumbnail-only video tiles in the gallery — playback happens in the post view, so long browsing sessions stay light
- Directory tiles preview up to four images or supported video thumbnails from directly inside each folder
- Infinite scroll for large directories, with an option to force pagination
- Optional on-the-fly image resizing (pure-Go fallback, accelerated by ffmpeg when present)
- Video thumbnails when ffmpeg is available

## Requirements

Go is all you need to build and run heheserver.

[ffmpeg](https://ffmpeg.org/) is an **optional** dependency: if it's on your `PATH`, it's used
to accelerate image resizing and to generate video thumbnails. Without it, image resizing still
works via a pure-Go fallback and video thumbnails are simply disabled.

## Installation

### Install from source

```
git clone https://github.com/wsand02/heheserver
cd heheserver
go build
```

Then copy the generated executable to a directory of your choosing.

If you want to skip those steps and you aren't in a directory with a go.mod file, you can use:

```
go install github.com/wsand02/heheserver@latest
```

## Usage

```
heheserver [options] [path]
```

## Available options

`-p` or `-port` The port the server will run on. (default 3400)

`-h` or `-host` The host the server will run on. (default 0.0.0.0)

`-g` or `-gallery` Enables the embedded gallery page. (default omitted => false)

`-r` or `-resize` Enables the image resizing endpoint. Uses ffmpeg if it's on your `PATH`, otherwise a pure-Go fallback. When ffmpeg is present this also enables video thumbnails. (default omitted => false)

`-s` or `-split` Max items per page for gallery pagination. (default 48)

`-no-infinite-scroll` Disable infinite scroll in the gallery; always use paginated navigation even with JavaScript enabled. (default omitted => false)

`-igncache` Size of ignore cache in megabytes, approximate. (default 16)

`-rescache` Size of resize cache in megabytes, approximate. (default 1000)

`-vidtcache` Size of video thumbnail cache in megabytes, approximate. (default 1000)

`-tb` or `-thumb-workers` Maximum concurrent generation jobs, shared by image resizing, video thumbnails, and video sheets. Must be positive; default 4. For a slow HDD, try `-thumb-workers 1` to serialize jobs. Cache hits bypass this limit, and identical in-flight requests share one job. This limits jobs, not FFmpeg threads or the four seeked inputs within a sheet. Configure it at startup; queued requests currently wait even if the client disconnects.

`-vs` or `-video-sheets` Use 2×2 contact sheets instead of single-frame video previews. Requires `-r` / `-resize` and ffmpeg; otherwise it has no effect. Disabled by default. Sheets sample 10%, 35%, 60%, and 85% of the video into a 640×360 JPEG and share the video thumbnail cache budget. Sheet generation has a 30-second limit and falls back to a single-frame thumbnail on failure.

For example: `heheserver -g -r -vs -tb 1 ./media`

## Optional HTTPS

Run `heheserver --https ./media` to serve HTTPS on the selected port.
HTTP remains the default. Each launch creates a new self-signed certificate
for localhost, loopback IPs and the advertised LAN address. The certificate
and private key stay in memory. No certificate or key files are written.

The default lifetime is 24 hours. Use `--https-ttl=30m` or `--https-ttl=2h`
to change it (minimum 1 second). The first new handshake after expiry
generates a fresh pair. Expiry does not stop the server or end active transfers.
Browsers can show a trust warning at startup and after renewal. HTTPS does
not add access control. Share only on trusted networks.

## Startup output

On launch heheserver prints its version and the URLs it's reachable at — a `localhost` link
plus, when bound to all interfaces, a LAN link — so you can click straight through from the
terminal:

```
heheserver vX.X.X
Serving ./
  http://localhost:3400
  http://192.168.1.42:3400
```

## Heheignore
Basically just gitignore, but omits matching files from all directory indexes while also making the files appear as if they don't exist when you try to access them.

Files are only read once so if you change a heheignore file that has already been read you will need to restart the server.

Supports subdirectory heheignore files.

## Gallery view

Enable the React gallery with `-g`. JavaScript is required. The gallery and its dependencies
are embedded in the executable and work without a CDN or external network access. Plain
file-server mode (without `-g`) remains available.

Add `-r` for resized image previews and, when ffmpeg is available, video thumbnails.
Browse using breadcrumbs and filename, type, and extension filters. Filters apply to the
entire directory before pagination. Results use deterministic filename ordering.

Click an image, video, or audio tile to open the viewer. Previous/next controls and keyboard
arrows move through matching media in the same directory, including items on other pages.
On touchscreens, swipe left or right across a preview to browse. In the mobile image
and video viewer, tap the preview to show or hide controls and swipe down to close.
Use Details to see file information and download links. Pinch zoom and playback
controls remain available.
Escape, Close, or browser Back returns to the gallery without losing loaded tiles or scroll
position. Direct `/post/?path=...` links open a standalone viewer. Playback never starts
automatically, and leaving an item releases its media resources.
Video previews use the generated thumbnail (or contact sheet with `-vs`) as their
poster before playback, including in the detail viewer.

After refreshing a viewer, returning to the gallery opens the selected item’s page.
Scroll toward either end to load adjacent pages, or use **Load earlier** and
**Load more**. Use `-no-infinite-scroll` for explicit pagination;
`-s` controls page size. Theme selection supports system, light, and dark appearances.

Supported images: `.jpg`, `.jpeg`, `.png`, `.webp`, `.svg`, `.gif` (including animation); video: `.mov`, `.mp4`, `.m4v`,
`.webm`; audio: `.mp3`, `.wav`, `.ogg`, `.m4a`. Browser codec support determines playback.

## Frontend development

Go builds and `go install` use committed production assets in `internal/frontend/dist/`.
They do not invoke Node or pnpm. Frontend contributors need the Node version in
`web/.node-version` and the pnpm version pinned in `web/package.json`.

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev
```

Run the Go server separately with `go run . -g -r /path/to/media` on port 3400. Vite proxies
API, raw-file, and thumbnail requests to that server. Its default dev URL is localhost:5173.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

Commit frontend source, `web/pnpm-lock.yaml`, and rebuilt `internal/frontend/dist/` together.
CI rebuilds and checks for differences, then runs browser tests on desktop and phone-sized
viewports. Frontend output is bundled locally; source maps are not shipped.

Read-only JSON endpoints `/api/gallery` and `/api/media` use the existing `path`, `type`,
`q`, `ext`, and `p` query parameters. Directory listings include pagination and media URLs;
media responses include adjacent viewer URLs and a gallery-return URL. File access and
listings share `.heheignore` enforcement.

## License

This software is licensed under the MIT License. See [LICENSE](LICENSE) for details.
