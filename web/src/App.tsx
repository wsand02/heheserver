import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { galleryURL, plainClick } from "./api";
import { Viewer } from "./Viewer";
import { SiteHeader } from "./components/SiteHeader";
import { Breadcrumbs } from "./components/Breadcrumbs";
import { Filters } from "./components/Filters";
import { GalleryGrid } from "./components/GalleryGrid";
import { GalleryPagination } from "./components/GalleryPagination";
import { useGallery } from "./hooks/useGallery";
import { useTheme } from "./hooks/useTheme";

export function App() {
  const initial = location.pathname === "/post/";
  const [route, setRoute] = useState(location.pathname + location.search);
  const [viewer, setViewer] = useState(
    initial ? location.pathname + location.search : "",
  );
  const [overlay, setOverlay] = useState(false);
  const [galleryRoute, setGalleryRoute] = useState(initial ? "" : route);
  const background = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const reopened = useRef(initial && history.state?.gallery ? route : "");
  const selectedPath = useRef<string | null>(null);
  const resolvedGallery = useRef<{
    viewerURL: string;
    galleryURL: string;
  } | null>(null);
  const rememberGallery = useCallback(
    (viewerURL: string, galleryURL: string) => {
      resolvedGallery.current = { viewerURL, galleryURL };
    },
    [],
  );
  const anchor = useRef<{ tile: HTMLElement; top: number } | null>(null);
  const restoredScrollY = useRef<number | null>(null);
  const { data, items, first, page, busy, error, loadMore, retryLoad } =
    useGallery(galleryRoute, () => {
      const tiles =
        background.current?.querySelectorAll<HTMLElement>(".preview");
      const tile = Array.from(tiles ?? []).find((node) => {
        const rect = node.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < innerHeight;
      });
      if (tile)
        anchor.current = { tile, top: tile.getBoundingClientRect().top };
    });
  useLayoutEffect(() => {
    const previous = anchor.current;
    anchor.current = null;
    if (viewer) return;
    if (previous?.tile.isConnected) {
      window.scrollBy(
        0,
        previous.tile.getBoundingClientRect().top - previous.top,
      );
      restoredScrollY.current = window.scrollY;
    }
    if (!selectedPath.current) return;
    const tile = background.current?.querySelector<HTMLElement>(
      `.preview[data-path="${CSS.escape(selectedPath.current)}"]`,
    );
    if (!tile) return;
    // Let history traversal restore its scroll position before focusing the tile.
    const frame = requestAnimationFrame(() => {
      selectedPath.current = null;
      tile.focus({ preventScroll: true });
      tile.scrollIntoView({ block: "center" });
      restoredScrollY.current = window.scrollY;
    });
    return () => cancelAnimationFrame(frame);
  }, [viewer, items]);
  const [theme, setTheme] = useTheme();
  useEffect(() => {
    function pop() {
      const u = location.pathname + location.search;
      setRoute(u);
      if (location.pathname === "/post/") {
        setViewer(u);
        setOverlay(Boolean(history.state?.gallery));
        if (history.state?.gallery) {
          setGalleryRoute(history.state.gallery);
          if (!trigger.current?.isConnected) reopened.current = u;
        }
      } else {
        if (reopened.current) {
          returnToTile(reopened.current, true);
          return;
        }
        selectedPath.current = null;
        setViewer("");
        setOverlay(false);
        setGalleryRoute(u);
        requestAnimationFrame(() =>
          trigger.current?.focus({ preventScroll: true }),
        );
      }
    }
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (background.current) background.current.inert = overlay;
  }, [overlay]);
  useEffect(() => {
    if (!data?.infinite || viewer || busy || error) return;
    const totalPages = data.pages;
    let lastY = window.scrollY;
    const edge = 300;
    function loadNearEdge(movingUp: boolean) {
      const y = window.scrollY;
      if (movingUp && first > 1 && y <= edge) void loadMore(true);
      if (
        !movingUp &&
        page < totalPages &&
        y + innerHeight >= document.documentElement.scrollHeight - edge
      )
        void loadMore();
    }
    function onScroll() {
      const y = window.scrollY;
      const previousY = lastY;
      lastY = y;
      const restored = y === restoredScrollY.current;
      restoredScrollY.current = null;
      if (!restored && y !== previousY) loadNearEdge(y < previousY);
    }
    function loadAtEdge(deltaY: number) {
      // At the document edge a gesture may produce no scroll event.
      if (deltaY < 0 && window.scrollY <= 0) loadNearEdge(true);
      if (
        deltaY > 0 &&
        window.scrollY + innerHeight >=
          document.documentElement.scrollHeight - 1
      )
        loadNearEdge(false);
    }
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey) loadAtEdge(event.deltaY);
    }
    let touch: { id: number; y: number; scrollY: number } | null = null;
    function onTouchStart(event: TouchEvent) {
      const firstTouch = event.touches[0];
      touch =
        event.touches.length === 1
          ? {
              id: firstTouch.identifier,
              y: firstTouch.clientY,
              scrollY: window.scrollY,
            }
          : null;
    }
    function onTouchEnd(event: TouchEvent) {
      const start = touch;
      touch = null;
      if (!start || event.touches.length || start.scrollY !== window.scrollY)
        return;
      const end = Array.from(event.changedTouches).find(
        ({ identifier }) => identifier === start.id,
      );
      if (end && Math.abs(start.y - end.clientY) > 40)
        loadAtEdge(start.y - end.clientY);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [data, first, page, busy, viewer, error]);
  useEffect(() => {
    if (
      viewer ||
      !selectedPath.current ||
      data ||
      error !== "Page out of range"
    )
      return;
    const target = new URL(galleryRoute, location.origin);
    if (!target.searchParams.has("p")) return;
    target.searchParams.delete("p");
    visit(target.pathname + target.search, true);
  }, [viewer, data, error, galleryRoute]);
  function visit(u: string, replace = false, focusPath: string | null = null) {
    reopened.current = "";
    selectedPath.current = focusPath;
    if (replace) history.replaceState(null, "", u);
    else history.pushState(null, "", u);
    setRoute(u);
    setGalleryRoute(u);
    setViewer("");
    setOverlay(false);
    if (!focusPath) window.scrollTo(0, 0);
  }
  function open(e: React.MouseEvent<HTMLAnchorElement>, u: string) {
    if (!plainClick(e)) return;
    e.preventDefault();
    trigger.current = e.currentTarget;
    history.pushState({ gallery: galleryRoute }, "", u);
    setRoute(u);
    setViewer(u);
    setOverlay(true);
  }
  function move(u: string) {
    // Adjacent items share one history entry: Back always returns to the grid.
    history.replaceState(history.state, "", u);
    setRoute(u);
    setViewer(u);
    if (reopened.current) reopened.current = u;
  }
  function returnToTile(u: string, replace = false) {
    const path = new URL(u, location.origin).searchParams.get("path");
    const resolved = resolvedGallery.current;
    visit(
      resolved?.viewerURL === u ? resolved.galleryURL : galleryURL(u),
      replace,
      path,
    );
  }
  function close() {
    if (overlay) history.back();
    else returnToTile(viewer);
  }
  function filter(form: HTMLFormElement) {
    const params = new URLSearchParams(
      new FormData(form) as unknown as URLSearchParams,
    );
    for (const [key, value] of [...params])
      if (!value.trim()) params.delete(key);
    params.set(
      "path",
      new URL(galleryRoute, location.origin).searchParams.get("path") || "/",
    );
    visit("/?" + params, true);
  }
  const params = new URL(galleryRoute, location.origin).searchParams;
  const dir = params.get("path") || "/";
  const parts = dir.split("/").filter(Boolean);
  return (
    <>
      <div
        ref={background}
        className="app"
        hidden={Boolean(viewer && !overlay)}
      >
        <SiteHeader theme={theme} setTheme={setTheme} visit={visit} />
        <Breadcrumbs parts={parts} visit={visit} />
        <div className="collection-heading">
          <h1>{parts.at(-1) || "Your files"}</h1>
          <span>
            {data ? `${data.total} ${data.total === 1 ? "item" : "items"}` : ""}
          </span>
        </div>
        <Filters
          url={galleryRoute}
          apply={filter}
          clear={() => visit("/?" + new URLSearchParams({ path: dir }))}
        />

        {error && (
          <p role="alert">
            {error} <button onClick={retryLoad}>Retry</button>
          </p>
        )}
        {data?.infinite && first > 1 && (
          <button disabled={busy} onClick={() => void loadMore(true)}>
            Load earlier
          </button>
        )}
        <GalleryGrid items={items} busy={busy} visit={visit} open={open} />
        {!busy && data && !items.length && (
          <p className="empty">
            {params.has("q") || params.has("type") || params.has("ext")
              ? "No matching files"
              : "This folder is empty"}
          </p>
        )}
        {busy && <p role="status">Loading files…</p>}
        <GalleryPagination
          data={data}
          page={page}
          busy={busy}
          params={params}
          loadMore={loadMore}
          visit={visit}
        />
        <footer className="site-footer">heheserver {data?.version}</footer>
      </div>
      {viewer && (
        <Viewer
          url={route}
          overlay={overlay}
          close={close}
          navigate={move}
          onResolve={rememberGallery}
        />
      )}
    </>
  );
}
