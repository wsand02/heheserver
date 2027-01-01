import { useEffect, useRef, useState } from "react";
import { apiURL, getJSON, type Gallery, type Item } from "../api";

export function useGallery(galleryRoute: string, beforePrepend: () => void) {
  const [data, setData] = useState<Gallery>();
  const [items, setItems] = useState<Item[]>([]);
  const [first, setFirst] = useState(1);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const loading = useRef(false);
  const loadedFirst = useRef(0);
  const retryPrevious = useRef(false);
  const loadedPage = useRef(0);
  useEffect(() => {
    if (!galleryRoute) return;
    const id = ++generation.current;
    const abort = new AbortController();
    loading.current = true;
    loadedFirst.current = 0;
    loadedPage.current = 0;
    setBusy(true);
    setError("");
    setItems([]);
    setData(undefined);
    getJSON<Gallery>(apiURL("gallery", galleryRoute), abort.signal)
      .then((d) => {
        if (id === generation.current && !abort.signal.aborted) {
          loadedPage.current = d.page;
          loadedFirst.current = d.page;
          setFirst(d.page);
          setData(d);
          setItems(d.items);
          setPage(d.page);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (id === generation.current) {
          loading.current = false;
          setBusy(false);
        }
      });
    return () => abort.abort();
  }, [galleryRoute, retry]);
  async function loadMore(previous = false) {
    // A queued observer callback can still capture the previous render's page
    // after a response finishes but before React commits the new page state.
    if (
      !data ||
      loading.current ||
      page !== loadedPage.current ||
      first !== loadedFirst.current ||
      (previous ? first <= 1 : page >= data.pages)
    )
      return;
    const id = generation.current;
    loading.current = true;
    setBusy(true);
    setError("");
    const u = new URL(galleryRoute, location.origin);
    u.searchParams.set("p", String(previous ? first - 1 : page + 1));
    try {
      const d = await getJSON<Gallery>(
        apiURL("gallery", u.href),
        new AbortController().signal,
      );
      if (id === generation.current) {
        if (previous) {
          beforePrepend();
          loadedFirst.current = d.page;
          setFirst(d.page);
          setItems((old) => [...d.items, ...old]);
        } else {
          loadedPage.current = d.page;
          setItems((old) => [...old, ...d.items]);
          setPage(d.page);
        }
      }
    } catch (e) {
      if (id === generation.current) {
        retryPrevious.current = previous;
        setError((e as Error).message);
      }
    } finally {
      if (id === generation.current) {
        loading.current = false;
        setBusy(false);
      }
    }
  }
  function retryLoad() {
    if (data) void loadMore(retryPrevious.current);
    else setRetry((n) => n + 1);
  }
  return { data, items, first, page, busy, error, loadMore, retryLoad };
}
