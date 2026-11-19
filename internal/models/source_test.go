package models

import "testing"

func TestSourceLanguage(t *testing.T) {
	for name, want := range map[string]string{
		"MAIN.GO": "go", "app.JSX": "javascript", "App.tsx": "typescript",
		"main.py": "python", "lib.rs": "rust", "main.c": "c", "main.hpp": "cpp",
		"Main.java": "java", "build.sh": "bash", "build.ps1": "powershell",
		"index.htm": "xml", "site.css": "css", "data.json": "json",
		"config.yml": "yaml", "config.toml": "ini", "schema.sql": "sql",
		"DockerFile": "dockerfile", "GNUmakefile": "makefile",
		"README": "", "photo.png": "",
	} {
		item := GalleryItem{Filename: name}
		if got := item.SourceLanguage(); got != want {
			t.Errorf("%s: source language = %q, want %q", name, got, want)
		}
	}
	dir := GalleryItem{Filename: "main.go", IsDir: true}
	if got := dir.SourceLanguage(); got != "" {
		t.Errorf("directory source language = %q", got)
	}
}
