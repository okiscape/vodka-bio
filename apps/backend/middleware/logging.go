package middleware

import (
	"bufio"
	"fmt"
	"net"
	"net/http"
	"time"

	"okiscape/go-api/internal/httputil"
)

const maxResponseLogLen = 600

func Logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ts := time.Now().Format("2006-01-02 15-04-05")
		ip := httputil.ClientIP(r)
		path := r.URL.Path
		if path == "" {
			path = "/"
		}

		fmt.Printf("[%s] REQUEST [%s] - %s %s\n", ts, ip, r.Method, path)

		second := fmt.Sprintf("> ua: %s", r.UserAgent())
		if auth := r.Header.Get("Authorization"); auth != "" {
			second += fmt.Sprintf(" | auth: %s", auth)
		}
		fmt.Println(second)

		rec := &responseRecorder{ResponseWriter: w, status: http.StatusOK, logBody: true}
		next.ServeHTTP(rec, r)

		respLine := fmt.Sprintf("> response [%d]", rec.status)
		if rec.logBody && len(rec.body) > 0 {
			respLine += ": " + string(rec.body)
		}
		fmt.Println(respLine)
	})
}

type responseRecorder struct {
	http.ResponseWriter
	status  int
	body    []byte
	logBody bool // false after body exceeds maxResponseLogLen
}

func (r *responseRecorder) WriteHeader(status int) {
	r.status = status
	r.ResponseWriter.WriteHeader(status)
}

func (r *responseRecorder) Write(b []byte) (int, error) {
	n, err := r.ResponseWriter.Write(b)
	if err != nil {
		return n, err
	}
	written := b
	if n < len(b) {
		written = b[:n]
	}
	if r.logBody {
		remaining := maxResponseLogLen + 1 - len(r.body)
		if remaining <= 0 {
			r.logBody = false
			r.body = nil
			return n, nil
		}
		if len(written) > remaining {
			r.body = append(r.body, written[:remaining]...)
			r.logBody = false
			r.body = nil
			return n, nil
		}
		r.body = append(r.body, written...)
		if len(r.body) > maxResponseLogLen {
			r.logBody = false
			r.body = nil
		}
	}
	return n, nil
}

func (r *responseRecorder) Flush() {
	if f, ok := r.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

func (r *responseRecorder) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	if h, ok := r.ResponseWriter.(http.Hijacker); ok {
		return h.Hijack()
	}
	return nil, nil, fmt.Errorf("responseRecorder: hijacker not supported")
}

func (r *responseRecorder) Push(target string, opts *http.PushOptions) error {
	if p, ok := r.ResponseWriter.(http.Pusher); ok {
		return p.Push(target, opts)
	}
	return http.ErrNotSupported
}

func (r *responseRecorder) Unwrap() http.ResponseWriter {
	return r.ResponseWriter
}
