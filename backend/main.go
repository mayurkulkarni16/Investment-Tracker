package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"investment-tracker/config"
	"investment-tracker/container"
	"investment-tracker/database"
	"investment-tracker/routes"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)

func main() {
	os.Exit(run())
}

func run() int {
	cfg := config.Load()
	if err := cfg.Validate(); err != nil {
		log.Printf("Invalid configuration: %v", err)
		return 1
	}

	db, err := database.Connect(cfg.MongoURI, cfg.DBName)
	if err != nil {
		log.Printf("Failed to connect to database: %v", err)
		return 1
	}
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := db.Client().Disconnect(ctx); err != nil {
			log.Printf("Disconnecting from MongoDB: %v", err)
		}
	}()

	// Wire all dependencies
	c := container.New(db, cfg)

	// Seed admin account
	c.AuthService.SeedAdmin(context.Background())

	// Router
	r := gin.Default()
	if err := r.SetTrustedProxies(cfg.TrustedProxies); err != nil {
		log.Printf("Invalid TRUSTED_PROXIES: %v", err)
		return 1
	}
	r.TrustedPlatform = cfg.ClientIPHeader

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL, "https://localhost"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Authorization", "X-View-As-User"},
		AllowCredentials: true,
	}))

	// Register all routes
	routes.Register(r, c, cfg)

	// Start daily scheduler
	c.Scheduler.Start()
	defer c.Scheduler.Stop()

	// Serve frontend static files in production
	if _, err := os.Stat("./static"); err == nil {
		r.Static("/assets", "./static/assets")
		r.StaticFile("/favicon.ico", "./static/favicon.ico")
		r.NoRoute(func(c *gin.Context) {
			c.File("./static/index.html")
		})
		log.Println("Serving frontend from ./static")
	}

	srv := &http.Server{
		Addr:              ":" + cfg.ServerPort,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       2 * time.Minute,
		WriteTimeout:      2 * time.Minute,
		IdleTimeout:       2 * time.Minute,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	serveErr := make(chan error, 1)
	go func() {
		log.Printf("Server starting on port %s", cfg.ServerPort)
		serveErr <- srv.ListenAndServe()
	}()

	exitCode := 0
	select {
	case err := <-serveErr:
		if !errors.Is(err, http.ErrServerClosed) {
			log.Printf("Server failed: %v", err)
			exitCode = 1
		}
	case <-ctx.Done():
		log.Println("Shutting down...")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("Graceful shutdown failed: %v", err)
	}
	return exitCode
}
