const formats = {
  pdf: "pdf",
  document: "txt md rtf doc docx odt pages",
  spreadsheet: "csv tsv xls xlsx xlsm ods numbers",
  presentation: "ppt pptx odp key",
  archive: "zip rar 7z tar gz bz2 xz tgz",
  code: "js jsx ts tsx css html htm json xml yaml yml toml go py rs java c cpp h cs sh ps1 sql",
};

function fileExtension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

function iconType(type: string, extension: string) {
  if (["dir", "image", "video", "audio"].includes(type)) return type;

  return (
    Object.entries(formats).find(([, extensions]) =>
      extensions.split(" ").includes(extension.toLowerCase()),
    )?.[0] ?? "file"
  );
}

const fileDetails: Record<string, string> = {
  pdf: "M16 37c11-4 17-17 15-20-3-3-4 9 1 15 4 5 12 6 11 2s-17-1-22 4c-4 4-8 3-5-1Z",
  document: "M21 27h20M21 34h20M21 41h13",
  spreadsheet: "M20 25h24v19H20z M20 32h24M20 38h24M29 25v19",
  presentation: "M19 25h26v16H19z M32 41v5m-7 0h14 M24 35l5-4 5 3 5-5",
  archive: "M29 13h4m0 5h4m-8 5h4m0 5h4m-8 5h4m-4 5h8v7h-8z",
  code: "M25 28l-7 6 7 6m14-12 7 6-7 6m-4-16-6 20",
};

export function FileIcon({ type, name = "" }: { type: string; name?: string }) {
  const extension = type === "dir" ? "" : fileExtension(name);
  const icon = iconType(type, extension);

  return (
    <span className={`placeholder file-tile-${icon}`} aria-hidden="true">
      <svg
        className="file-illustration"
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <title>{icon === "dir" ? "Folder" : icon}</title>
        {icon === "dir" ? (
          <>
            <path
              className="file-paper"
              d="M7 49V16a4 4 0 0 1 4-4h15l7 7h20a4 4 0 0 1 4 4v26z"
            />
            <path
              className="file-detail-fill"
              d="M8 50l5-21a4 4 0 0 1 4-3h39a3 3 0 0 1 3 4l-5 20a4 4 0 0 1-4 3H12a4 4 0 0 1-4-3Z"
            />
          </>
        ) : icon === "image" ? (
          <>
            <rect
              className="file-paper"
              x="7"
              y="12"
              width="50"
              height="40"
              rx="6"
            />
            <path
              className="file-detail-fill"
              d="M8 44l14-14 11 10 8-8 15 15a5 5 0 0 1-5 5H13a6 6 0 0 1-5-8Z"
            />
            <circle className="file-detail-fill" cx="42" cy="24" r="4" />
          </>
        ) : icon === "video" ? (
          <>
            <rect
              className="file-paper"
              x="6"
              y="13"
              width="52"
              height="38"
              rx="5"
            />
            <path d="M17 13v38m30-38v38M6 25h11M6 39h11m30-14h11m-11 14h11" />
            <path className="file-detail-fill" d="M28 24l12 8-12 8Z" />
          </>
        ) : icon === "audio" ? (
          <>
            <circle className="file-paper" cx="32" cy="32" r="24" />
            <path d="M28 39V23l15-3v16M28 28l15-3" />
            <ellipse
              className="file-detail-fill"
              cx="23"
              cy="40"
              rx="5"
              ry="3.5"
            />
            <ellipse
              className="file-detail-fill"
              cx="38"
              cy="37"
              rx="5"
              ry="3.5"
            />
          </>
        ) : (
          <>
            <path
              className="file-paper"
              d="M16 6h22l13 13v35a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4Z"
            />
            <path className="file-detail-fill" d="M38 6v10a3 3 0 0 0 3 3h10Z" />
            {fileDetails[icon] && <path d={fileDetails[icon]} />}
          </>
        )}
      </svg>
      {extension && (
        <span className="file-extension">{extension.toUpperCase()}</span>
      )}
    </span>
  );
}
