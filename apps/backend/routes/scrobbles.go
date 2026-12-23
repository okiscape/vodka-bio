package routes

import (
	"log"
	"net/http"
	"strconv"

	"okiscape/go-api/internal/config"
	"okiscape/go-api/internal/httputil"
	"okiscape/go-api/internal/lastfm"
	"okiscape/go-api/internal/listenbrainz"
)

func ScrobblesNowPlaying(cfg config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if lf := lastfmClient(cfg); lf != nil {
			track, err := lf.PlayingNow()
			if err != nil {
				log.Printf("lastfm nowplaying: %v", err)
			} else if track != nil {
				httputil.OK(w, map[string]any{
					"ok": true,
					"attributes": map[string]any{
						"user": lf.Username(),
					},
					"track": track,
				})
				return
			}
		}

		client, ok := lbClient(w, cfg)
		if !ok {
			return
		}

		track, err := client.PlayingNow()
		if err != nil {
			httputil.JSON(w, http.StatusBadGateway, map[string]any{
				"ok":    false,
				"error": "scrobbles API error",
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
		limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))

		if lf := lastfmClient(cfg); lf != nil {
			tracks, user, err := lf.Recent(limit)
			if err != nil {
				log.Printf("lastfm recents: %v", err)
			} else if len(tracks) > 0 {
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
				return
			}
		}

		client, ok := lbClient(w, cfg)
		if !ok {
			return
		}

		tracks, user, err := client.Recent(limit)
		if err != nil {
			httputil.JSON(w, http.StatusBadGateway, map[string]any{
				"ok":    false,
				"error": "scrobbles API error",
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

func lastfmClient(cfg config.Config) *lastfm.Client {
	if cfg.LastfmUsername == "" || cfg.LastfmAPIKey == "" {
		return nil
	}
	return lastfm.New(cfg.LastfmUsername, cfg.LastfmAPIKey)
}

func lbClient(w http.ResponseWriter, cfg config.Config) (*listenbrainz.Client, bool) {
	if cfg.ListenBrainzUsername == "" {
		httputil.OK(w, map[string]any{
			"ok":     true,
			"track":  nil,
			"tracks": []any{},
			"error":  "scrobbles are not configured",
		})
		return nil, false
	}
	return listenbrainz.New(cfg.ListenBrainzUsername), true
}
