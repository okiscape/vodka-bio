package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/joho/godotenv"

	"okiscape/go-api/db"
	"okiscape/go-api/internal/config"
	"okiscape/go-api/middleware"
	"okiscape/go-api/routes"
)

func main() {
	_ = godotenv.Load()
	cfg := config.Load()

	if cfg.AdminToken == "" {
		log.Println("ADMIN_TOKEN is not set - all authenticated admin routes will reject requests")
	}

	ctx := context.Background()
	if err := db.Connect(ctx, cfg); err != nil {
		log.Printf("Failed to connect to database: %v", err)
		log.Println("Server will start without database - articles API will be unavailable")
	} else if err := db.Init(ctx); err != nil {
		log.Printf("Failed to initialize database: %v", err)
	} else {
		log.Println("Database initialized")
	}

	if err := routes.EnsureStoreDirs(cfg); err != nil {
		log.Fatalf("storage dirs: %v", err)
	}

	mux := http.NewServeMux()

	mux.HandleFunc("GET /", routes.GetHome)
	mux.HandleFunc("GET /api", routes.GetAPI)
	mux.HandleFunc("GET /api/", routes.GetAPI)
	mux.HandleFunc("GET /api/ping", routes.Ping)
	mux.HandleFunc("GET /api/status", routes.Status)
	mux.HandleFunc("GET /api/last_update", routes.LastUpdate(cfg))
	mux.HandleFunc("GET /api/admin/check", routes.AdminCheck(cfg))

	mux.HandleFunc("GET /api/gallery", routes.GalleryList(cfg))
	mux.HandleFunc("GET /api/gallery/file/{filename}", routes.GalleryFile(cfg))
	mux.HandleFunc("POST /api/gallery", routes.GalleryUpload(cfg))
	mux.HandleFunc("DELETE /api/gallery/file/{filename}", routes.GalleryDelete(cfg))
	mux.HandleFunc("PATCH /api/gallery/file/{filename}", routes.GalleryPatch(cfg))

	mux.HandleFunc("GET /api/banners", routes.BannersList(cfg))
	mux.HandleFunc("POST /api/banners", routes.BannersUpload(cfg))
	mux.HandleFunc("PATCH /api/banners/{filename}", routes.BannersPatch(cfg))
	mux.HandleFunc("GET /api/banners/{filename}", routes.BannersFile(cfg))
	mux.HandleFunc("DELETE /api/banners/{filename}", routes.BannersDelete(cfg))

	mux.HandleFunc("GET /api/articles", routes.ArticlesList)
	mux.HandleFunc("GET /api/articles/{id}", routes.ArticlesGet)
	mux.HandleFunc("POST /api/articles/{id}/unlock", routes.ArticlesUnlock)
	mux.HandleFunc("POST /api/articles", routes.ArticlesCreate)
	mux.HandleFunc("PATCH /api/articles/{id}", routes.ArticlesPatch)
	mux.HandleFunc("DELETE /api/articles/{id}", routes.ArticlesDelete)

	mux.HandleFunc("GET /api/questionnaires", routes.QuestionnairesList)
	mux.HandleFunc("GET /api/questionnaires/{id}", routes.QuestionnairesGet)
	mux.HandleFunc("GET /api/questionnaires/{id}/results/{token}", routes.QuestionnairesResult)
	mux.HandleFunc("GET /api/questionnaires/{id}/stats", routes.QuestionnairesStats)
	mux.HandleFunc("DELETE /api/questionnaires/{id}/submissions/{sid}", routes.QuestionnairesSubmissionDelete)
	mux.HandleFunc("POST /api/questionnaires/{id}/unlock", routes.QuestionnairesUnlock)
	mux.HandleFunc("POST /api/questionnaires/{id}/submit", routes.QuestionnairesSubmit)
	mux.HandleFunc("POST /api/questionnaires", routes.QuestionnairesCreate)
	mux.HandleFunc("PATCH /api/questionnaires/{id}", routes.QuestionnairesPatch)
	mux.HandleFunc("DELETE /api/questionnaires/{id}", routes.QuestionnairesDelete)

	mux.HandleFunc("GET /api/info", routes.InfoGet)
	mux.HandleFunc("PATCH /api/info", routes.InfoPatch)

	mux.HandleFunc("GET /api/shouts", routes.ShoutsList(cfg))
	mux.HandleFunc("POST /api/shouts", routes.ShoutsCreate(cfg))
	mux.HandleFunc("PATCH /api/shouts/{id}/approve", routes.ShoutsApprove)
	mux.HandleFunc("DELETE /api/shouts/{id}", routes.ShoutsDelete)

	mux.HandleFunc("GET /api/projects", routes.ProjectsList)
	mux.HandleFunc("GET /api/projects/{id}", routes.ProjectsGet)
	mux.HandleFunc("POST /api/projects", routes.ProjectsCreate)
	mux.HandleFunc("PATCH /api/projects/{id}", routes.ProjectsPatch)
	mux.HandleFunc("DELETE /api/projects/{id}", routes.ProjectsDelete)

	mux.HandleFunc("GET /api/donates", routes.DonatesList)
	mux.HandleFunc("GET /api/donates/{id}", routes.DonatesGet)
	mux.HandleFunc("POST /api/donates", routes.DonatesCreate)
	mux.HandleFunc("PATCH /api/donates/{id}", routes.DonatesPatch)
	mux.HandleFunc("DELETE /api/donates/{id}", routes.DonatesDelete)

	mux.HandleFunc("GET /api/scrobbles/nowplaying", routes.ScrobblesNowPlaying(cfg))
	mux.HandleFunc("GET /api/scrobbles/recents", routes.ScrobblesRecents(cfg))

	handler := middleware.Recover(
		middleware.Logging(
			middleware.CORS(cfg)(
				middleware.RequireAdmin(cfg)(mux),
			),
		),
	)

	runCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	server := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		BaseContext: func(net.Listener) context.Context {
			return runCtx
		},
	}

	go func() {
		log.Printf("Server listening at http://%s", addr)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("listen: %v", err)
		}
	}()

	go func() {
		<-runCtx.Done()
		force := make(chan os.Signal, 1)
		signal.Notify(force, syscall.SIGINT, syscall.SIGTERM)
		<-force
		log.Println("second signal received, forcing exit")
		os.Exit(1)
	}()

	<-runCtx.Done()
	log.Printf("shutdown signal received, draining connections (timeout %s)...", cfg.ShutdownTimeout)

	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown failed: %v", err)
		_ = server.Close()
	} else {
		log.Println("HTTP server stopped")
	}

	closeDB()
	log.Println("shutdown complete")
}

func closeDB() {
	if db.Pool == nil {
		return
	}
	db.Pool.Close()
	log.Println("database pool closed")
}
