package routes

import (
	"net/http"
	"strconv"

	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/listenbrainz"
)

func ScrobblesNowPlaying(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		client, ok := lbClient(w, cfg)
		if !ok {
			return
		}

		track, err := client.PlayingNow()
		if err != nil {
			httputil.JSON(w, http.StatusBadGateway, map[string]any{
				"ok":    false,
				"error": "ListenBrainz API error",
			})
			return
		}
		if track == nil {
			httputil.OK(w, map[string]any{
				"ok":    true,
				"track": nil,
				"error": "No track currently playing",
			})
			return
		}

		httputil.OK(w, map[string]any{
			"ok": true,
			"attributes": map[string]any{
				"user": client.Username(),
			},
			"track": track,
		})
	}
}

func ScrobblesRecents(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		client, ok := lbClient(w, cfg)
		if !ok {
			return
		}

		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
		tracks, user, err := client.Recent(limit)
		if err != nil {
			httputil.JSON(w, http.StatusBadGateway, map[string]any{
				"ok":    false,
				"error": "ListenBrainz API error",
			})
			return
		}

		httputil.OK(w, map[string]any{
			"ok": true,
			"attributes": map[string]any{
				"page":    1,
				"perPage": len(tracks),
				"total":   len(tracks),
				"user":    user,
			},
			"tracks": tracks,
		})
	}
}

func lbClient(w http.ResponseWriter, cfg config.Config) (*listenbrainz.Client, bool) {
	if cfg.ListenBrainzUsername == "" {
		httputil.JSON(w, http.StatusOK, map[string]any{
			"ok":     true,
			"track":  nil,
			"tracks": []any{},
			"error":  "ListenBrainz is not configured",
		})
		return nil, false
	}
	return listenbrainz.New(cfg.ListenBrainzUsername), true
}
