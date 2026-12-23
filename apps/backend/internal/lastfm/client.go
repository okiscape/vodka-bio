package lastfm

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

const (
	apiRoot   = "https://ws.audioscrobbler.com/2.0/"
	userAgent = "okiscape-bio/1.0 (https://github.com/okiscape)"
)

type Client struct {
	username string
	apiKey   string
	http     *http.Client
}

func New(username, apiKey string) *Client {
	return &Client{
		username: username,
		apiKey:   apiKey,
		http:     &http.Client{Timeout: 12 * time.Second},
	}
}

func (c *Client) Username() string {
	return c.username
}

type Track struct {
	Name       string `json:"name"`
	URL        string `json:"url"`
	Album      string `json:"album"`
	Image      string `json:"image"`
	Date       string `json:"date,omitempty"`
	NowPlaying bool   `json:"nowplaying"`
	Artist     struct {
		Name  string `json:"name"`
		Image string `json:"image"`
		URL   string `json:"url"`
	} `json:"artist"`
}

type recentResponse struct {
	RecentTracks struct {
		Track tracksList `json:"track"`
		Attr  struct {
			User string `json:"user"`
		} `json:"@attr"`
	} `json:"recenttracks"`
	Error   int    `json:"error"`
	Message string `json:"message"`
}

type tracksList []lfTrack

func (t *tracksList) UnmarshalJSON(b []byte) error {
	b = bytes.TrimSpace(b)
	if len(b) == 0 || string(b) == "null" {
		return nil
	}
	if b[0] == '[' {
		var arr []lfTrack
		if err := json.Unmarshal(b, &arr); err != nil {
			return err
		}
		*t = arr
		return nil
	}
	var one lfTrack
	if err := json.Unmarshal(b, &one); err != nil {
		return err
	}
	*t = []lfTrack{one}
	return nil
}

type lfTrack struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Artist struct {
		Text string `json:"#text"`
		Name string `json:"name"`
		URL  string `json:"url"`
	} `json:"artist"`
	Album struct {
		Text string `json:"#text"`
	} `json:"album"`
	Image []struct {
		Size string `json:"size"`
		URL  string `json:"#text"`
	} `json:"image"`
	Date *struct {
		UTS string `json:"uts"`
	} `json:"date"`
	Attr *struct {
		NowPlaying string `json:"nowplaying"`
	} `json:"@attr"`
}

func (c *Client) PlayingNow() (*Track, error) {
	tracks, _, err := c.recent(1)
	if err != nil {
		return nil, err
	}
	if len(tracks) == 0 || !tracks[0].NowPlaying {
		return nil, nil
	}
	t := tracks[0]
	return &t, nil
}

func (c *Client) Recent(count int) ([]Track, string, error) {
	tracks, user, err := c.recent(count)
	if err != nil {
		return nil, "", err
	}
	out := make([]Track, 0, len(tracks))
	for _, t := range tracks {
		if t.NowPlaying {
			continue
		}
		out = append(out, t)
	}
	return out, user, nil
}

func (c *Client) recent(count int) ([]Track, string, error) {
	if count < 1 {
		count = 10
	}
	if count > 100 {
		count = 100
	}
	q := url.Values{
		"method":  {"user.getrecenttracks"},
		"user":    {c.username},
		"api_key": {c.apiKey},
		"format":  {"json"},
		"limit":   {fmt.Sprintf("%d", count)},
	}
	var body recentResponse
	if err := c.get(q, &body); err != nil {
		return nil, "", err
	}
	if body.Error != 0 {
		return nil, "", fmt.Errorf("lastfm error %d: %s", body.Error, body.Message)
	}
	user := body.RecentTracks.Attr.User
	if user == "" {
		user = c.username
	}
	tracks := make([]Track, 0, len(body.RecentTracks.Track))
	for _, raw := range body.RecentTracks.Track {
		tracks = append(tracks, mapTrack(raw))
	}
	return tracks, user, nil
}

func (c *Client) get(q url.Values, dest any) error {
	req, err := http.NewRequest(http.MethodGet, apiRoot+"?"+q.Encode(), nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", userAgent)

	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		_, _ = io.Copy(io.Discard, res.Body)
		return fmt.Errorf("lastfm status %d", res.StatusCode)
	}
	return json.NewDecoder(res.Body).Decode(dest)
}

func mapTrack(raw lfTrack) Track {
	artistName := firstNonEmpty(raw.Artist.Text, raw.Artist.Name)
	t := Track{
		Name:       raw.Name,
		URL:        raw.URL,
		Album:      raw.Album.Text,
		Image:      imageURL(raw.Image),
		NowPlaying: raw.Attr != nil && raw.Attr.NowPlaying == "true",
	}
	if raw.Date != nil {
		t.Date = raw.Date.UTS
	}
	t.Artist.Name = artistName
	t.Artist.URL = firstNonEmpty(raw.Artist.URL, artistPage(artistName))
	return t
}

func imageURL(images []struct {
	Size string `json:"size"`
	URL  string `json:"#text"`
}) string {
	prefer := []string{"extralarge", "large", "medium", "small"}
	bySize := map[string]string{}
	var last string
	for _, img := range images {
		if img.URL == "" {
			continue
		}
		bySize[img.Size] = img.URL
		last = img.URL
	}
	for _, size := range prefer {
		if bySize[size] != "" {
			return bySize[size]
		}
	}
	return last
}

func artistPage(name string) string {
	if name == "" {
		return ""
	}
	return "https://www.last.fm/music/" + url.PathEscape(name)
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
