package routes

import (
	"encoding/json"
	"os"
	"path/filepath"
)

func readMetaFile(path string, dst any) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	if len(raw) == 0 {
		return nil
	}
	return json.Unmarshal(raw, dst)
}

func writeMetaFile(path string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

func ensureDir(dir string) error {
	return os.MkdirAll(dir, 0o755)
}

func metadataPath(dir string) string {
	return filepath.Join(dir, "metadata.json")
}