package models

import (
	"path/filepath"
	"strings"
)

var sourceExtensions = map[string]string{
	".go": "go",
	".js": "javascript", ".jsx": "javascript", ".mjs": "javascript", ".cjs": "javascript",
	".ts": "typescript", ".tsx": "typescript", ".mts": "typescript", ".cts": "typescript",
	".py": "python", ".pyw": "python",
	".rs": "rust",
	".c":  "c", ".h": "c",
	".cc": "cpp", ".cpp": "cpp", ".cxx": "cpp", ".hh": "cpp", ".hpp": "cpp", ".hxx": "cpp",
	".java": "java",
	".sh":   "bash", ".bash": "bash", ".zsh": "bash",
	".ps1": "powershell", ".psm1": "powershell", ".psd1": "powershell",
	".html": "xml", ".htm": "xml",
	".css":  "css",
	".json": "json",
	".yaml": "yaml", ".yml": "yaml",
	".toml":       "ini",
	".sql":        "sql",
	".dockerfile": "dockerfile", ".mk": "makefile",
}

func (gi *GalleryItem) SourceLanguage() string {
	if gi.IsDir {
		return ""
	}
	name := strings.ToLower(gi.Filename)
	switch name {
	case "dockerfile":
		return "dockerfile"
	case "makefile", "gnumakefile":
		return "makefile"
	}
	return sourceExtensions[filepath.Ext(name)]
}
