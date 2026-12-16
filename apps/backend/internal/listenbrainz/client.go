package listenbrainz

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

const (
	apiRoot     = "https://api.listenbrainz.org/1"
	userAgent   = "okiscape-bio/1.0 (https://github.com/okiscape)"
	caaFront    = "https://coverartarchive.org/release/%s/front-250"
	caaByID     = "https://coverartarchive.org/release/%s/%d-250.jpg"
	lbTrackURL  = "https://listenbrainz.org/track/%s"
	lbUserURL   = "https://listenbrainz.org/user/%s/"
	lbArtistURL = "https://listenbrainz.org/artist/%s"
)

type Client struct {
	username string
	http     *http.Client
}

func New(username string) *Client {
	return &Client{
		username: username,
		http:     &http.Client{Timeout: 12 * time.Second},
	}
}

func (c *Client) Username() string {
	return c.username
}

type listenPayload struct {
	Payload struct {
		Count      int      `json:"count"`
		UserID     string   `json:"user_id"`
		PlayingNow bool     `json:"playing_now"`
		Listens    []listen `json:"listens"`
	} `json:"payload"`
}

type listen struct {
	ListenedAt    *int64        `json:"listened_at"`
	UserName      string        `json:"user_name"`
	TrackMetadata trackMetadata `json:"track_metadata"`
}

type trackMetadata struct {
	ArtistName     string         `json:"artist_name"`
	TrackName      string         `json:"track_name"`
	ReleaseName    string         `json:"release_name"`
	AdditionalInfo additionalInfo `json:"additional_info"`
	MBIDMapping    mbidMapping    `json:"mbid_mapping"`
}

type additionalInfo struct {
	ReleaseMBID   string   `json:"release_mbid"`
	RecordingMBID string   `json:"recording_mbid"`
	ArtistMBIDs   []string `json:"artist_mbids"`
	OriginURL     string   `json:"origin_url"`
}

type mbidMapping struct {
	RecordingMBID  string   `json:"recording_mbid"`
	ReleaseMBID    string   `json:"release_mbid"`
	ArtistMBIDs    []string `json:"artist_mbids"`
	CAAID          *int64   `json:"caa_id"`
	CAAReleaseMBID string   `json:"caa_release_mbid"`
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

func (c *Client) PlayingNow() (*Track, error) {
	var body listenPayload
	path := fmt.Sprintf("/user/%s/playing-now", url.PathEscape(c.username))
	if err := c.get(path, &body); err != nil {
		return nil, err
	}
	if len(body.Payload.Listens) == 0 {
		return nil, nil
	}
	t := mapTrack(body.Payload.Listens[0], c.username, true)
	return &t, nil
}

func (c *Client) Recent(count int) ([]Track, string, error) {
	if count < 1 {
		count = 10
	}
	if count > 100 {
		count = 100
	}
	var body listenPayload
	path := fmt.Sprintf("/user/%s/listens?count=%d", url.PathEscape(c.username), count)
	if err := c.get(path, &body); err != nil {
		return nil, "", err
	}
	user := body.Payload.UserID
	if user == "" {
		user = c.username
	}
	tracks := make([]Track, 0, len(body.Payload.Listens))
	for _, l := range body.Payload.Listens {
		tracks = append(tracks, mapTrack(l, user, false))
	}
	return tracks, user, nil
}

func (c *Client) get(path string, dest any) error {
	req, err := http.NewRequest(http.MethodGet, apiRoot+path, nil)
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
		return fmt.Errorf("listenbrainz status %d", res.StatusCode)
	}
	return json.NewDecoder(res.Body).Decode(dest)
}

func mapTrack(l listen, username string, nowPlaying bool) Track {
	meta := l.TrackMetadata
	recording := firstNonEmpty(meta.MBIDMapping.RecordingMBID, meta.AdditionalInfo.RecordingMBID)
	artistMBID := firstOf(meta.MBIDMapping.ArtistMBIDs, meta.AdditionalInfo.ArtistMBIDs)

	t := Track{
		Name:       meta.TrackName,
		Album:      meta.ReleaseName,
		Image:      coverURL(meta),
		NowPlaying: nowPlaying,
		URL:        trackURL(recording, meta.AdditionalInfo.OriginURL, username),
	}
	if l.ListenedAt != nil {
		t.Date = strconv.FormatInt(*l.ListenedAt, 10)
	}
	t.Artist.Name = meta.ArtistName
	if artistMBID != "" {
		t.Artist.URL = fmt.Sprintf(lbArtistURL, artistMBID)
	} else {
		t.Artist.URL = fmt.Sprintf(lbUserURL, url.PathEscape(username))
	}
	return t
}

func coverURL(meta trackMetadata) string {
	if meta.MBIDMapping.CAAID != nil && meta.MBIDMapping.CAAReleaseMBID != "" {
		return fmt.Sprintf(caaByID, meta.MBIDMapping.CAAReleaseMBID, *meta.MBIDMapping.CAAID)
	}
	release := firstNonEmpty(meta.MBIDMapping.ReleaseMBID, meta.AdditionalInfo.ReleaseMBID)
	if release != "" {
		return fmt.Sprintf(caaFront, release)
	}
	return ""
}

func trackURL(recordingMBID, originURL, username string) string {
	if recordingMBID != "" {
		return fmt.Sprintf(lbTrackURL, recordingMBID)
	}
	if originURL != "" {
		return originURL
	}
	return fmt.Sprintf(lbUserURL, url.PathEscape(username))
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func firstOf(a, b []string) string {
	if len(a) > 0 && a[0] != "" {
		return a[0]
	}
	if len(b) > 0 {
		return b[0]
	}
	return ""
}
