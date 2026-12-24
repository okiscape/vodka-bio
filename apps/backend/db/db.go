package db

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"okiscape/go-api/internal/config"
)

var Pool *pgxpool.Pool

func Connect(ctx context.Context, cfg config.Config) error {
	connStr := fmt.Sprintf(
		"host=%s port=%d dbname=%s user=%s password=%s sslmode=%s",
		cfg.DBHost, cfg.DBPort, cfg.DBName, cfg.DBUser, cfg.DBPassword, cfg.DBSSLMode,
	)
	pool, err := pgxpool.New(ctx, connStr)
	if err != nil {
		return err
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return err
	}
	Pool = pool
	return nil
}

func Init(ctx context.Context) error {
	if Pool == nil {
		return fmt.Errorf("database not connected")
	}
	client, err := Pool.Acquire(ctx)
	if err != nil {
		return err
	}
	defer client.Release()

	stmts := []string{
		`CREATE OR REPLACE FUNCTION safe_jsonb_from_text(t text) RETURNS jsonb
		LANGUAGE plpgsql IMMUTABLE AS $$
		BEGIN
			IF t IS NULL OR btrim(t) = '' THEN
				RETURN NULL;
			END IF;
			RETURN btrim(t)::jsonb;
		EXCEPTION
			WHEN invalid_text_representation THEN
				RETURN NULL;
		END;
		$$`,
		`DO $$ BEGIN
			IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ratings')
			   AND NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'articles') THEN
				ALTER TABLE ratings RENAME TO articles;
			END IF;
		END $$`,
		`CREATE TABLE IF NOT EXISTS articles (
			id SERIAL PRIMARY KEY,
			title TEXT NOT NULL,
			scores JSONB NOT NULL DEFAULT '[]'::jsonb,
			banner TEXT,
			summary TEXT,
			content TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`DO $$ BEGIN
			IF EXISTS (
				SELECT 1 FROM information_schema.columns
				WHERE table_schema = 'public' AND table_name = 'articles' AND column_name = 'description'
			) AND NOT EXISTS (
				SELECT 1 FROM information_schema.columns
				WHERE table_schema = 'public' AND table_name = 'articles' AND column_name = 'content'
			) THEN
				ALTER TABLE articles RENAME COLUMN description TO content;
			END IF;
		END $$`,
		`ALTER TABLE articles ADD COLUMN IF NOT EXISTS summary TEXT`,
		`ALTER TABLE articles ADD COLUMN IF NOT EXISTS tags TEXT[]`,
		`ALTER TABLE articles ADD COLUMN IF NOT EXISTS access JSONB NOT NULL DEFAULT '[]'::jsonb`,
		`UPDATE articles
		SET content = (
			SELECT jsonb_build_object(
				'default', COALESCE(NULLIF(btrim(safe_jsonb_from_text(content)->>'default'), ''), 'en'),
				'locales', COALESCE(
					(
						SELECT jsonb_object_agg(
							e.key,
							COALESCE(
								NULLIF(e.value->>'body', ''),
								NULLIF(e.value->>'content', ''),
								CASE WHEN jsonb_typeof(e.value) = 'string' THEN e.value #>> '{}' ELSE '' END
							)
						)
						FROM jsonb_each(safe_jsonb_from_text(content)->'locales') AS e
					),
					'{}'::jsonb
				)
			)::text
		)
		WHERE content IS NOT NULL
		AND btrim(content) <> ''
		AND safe_jsonb_from_text(content) ? 'locales'
		AND EXISTS (
			SELECT 1 FROM jsonb_each(safe_jsonb_from_text(content)->'locales') AS e
			WHERE jsonb_typeof(e.value) = 'object'
		)`,
		`UPDATE articles
		SET content = jsonb_build_object(
			'default', 'en',
			'locales', jsonb_build_object('en', content)
		)::text
		WHERE content IS NOT NULL
		AND btrim(content) <> ''
		AND left(btrim(content), 1) <> '{'`,
		`UPDATE articles
		SET content = jsonb_build_object(
			'default', 'en',
			'locales', jsonb_build_object('en', content)
		)::text
		WHERE content IS NOT NULL
		AND btrim(content) <> ''
		AND left(btrim(content), 1) = '{'
		AND safe_jsonb_from_text(content) IS NOT NULL
		AND NOT (safe_jsonb_from_text(content) ? 'locales')`,
		`UPDATE articles
		SET content = jsonb_build_object(
			'default', 'en',
			'locales', jsonb_build_object('en', content)
		)::text
		WHERE content IS NOT NULL
		AND btrim(content) <> ''
		AND left(btrim(content), 1) = '{'
		AND safe_jsonb_from_text(content) IS NULL`,
		`CREATE TABLE IF NOT EXISTS site_info (
			id INTEGER PRIMARY KEY DEFAULT 1,
			about JSONB NOT NULL DEFAULT '{}'::jsonb,
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			CONSTRAINT single_row CHECK (id = 1)
		)`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about JSONB`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about_me_title TEXT`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about_me_aka TEXT`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about_me_description JSONB`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about_me_links JSONB`,
		`ALTER TABLE site_info ADD COLUMN IF NOT EXISTS about_me_contact JSONB`,
		`UPDATE site_info SET about = jsonb_build_object(
			'title', COALESCE(about_me_title, 'no-data'),
			'aka', COALESCE(about_me_aka, 'no-data'),
			'description', COALESCE(about_me_description, '["no-data"]'::jsonb),
			'links', COALESCE(about_me_links, '[{"href":"https://google.com/","name":"no-links-yet"}]'::jsonb)
		)
		WHERE id = 1 AND (about IS NULL OR about = '{}'::jsonb)`,
		`INSERT INTO site_info (id, about)
		VALUES (1, jsonb_build_object(
			'title', 'no-data',
			'aka', 'no-data',
			'description', '["no-data"]'::jsonb,
			'links', '[{"href":"https://google.com/","name":"no-links-yet"}]'::jsonb
		))
		ON CONFLICT (id) DO NOTHING`,
		`CREATE TABLE IF NOT EXISTS shouts (
			id SERIAL PRIMARY KEY,
			model_name TEXT NOT NULL DEFAULT '',
			details TEXT NOT NULL DEFAULT '',
			content TEXT NOT NULL,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`ALTER TABLE shouts ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT false`,
		`ALTER TABLE shouts ADD COLUMN IF NOT EXISTS ip_address TEXT NOT NULL DEFAULT ''`,
		`CREATE TABLE IF NOT EXISTS projects (
			id SERIAL PRIMARY KEY,
			title TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			url TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS donate_methods (
			id SERIAL PRIMARY KEY,
			group_name TEXT NOT NULL,
			method_name TEXT NOT NULL,
			content TEXT NOT NULL,
			qrtip TEXT NOT NULL DEFAULT '',
			description TEXT NOT NULL DEFAULT '',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS questionnaires (
			id SERIAL PRIMARY KEY,
			title TEXT NOT NULL,
			summary TEXT,
			banner TEXT,
			tags TEXT[],
			kind TEXT NOT NULL DEFAULT 'survey',
			definition JSONB NOT NULL DEFAULT '{"questions":[]}'::jsonb,
			access JSONB NOT NULL DEFAULT '[]'::jsonb,
			stats JSONB NOT NULL DEFAULT '{}'::jsonb,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS questionnaire_submissions (
			id SERIAL PRIMARY KEY,
			questionnaire_id INTEGER NOT NULL REFERENCES questionnaires(id) ON DELETE CASCADE,
			ip_address TEXT NOT NULL DEFAULT '',
			nickname VARCHAR(20),
			answers JSONB NOT NULL DEFAULT '{}'::jsonb,
			outcome_id TEXT,
			outcome_scores JSONB,
			share_token TEXT NOT NULL UNIQUE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS questionnaire_submissions_qid_ip
		 ON questionnaire_submissions (questionnaire_id, ip_address)
		 WHERE ip_address <> ''`,
	}
	for _, stmt := range stmts {
		if _, err := client.Exec(ctx, stmt); err != nil {
			return err
		}
	}
	return nil
}

func Available() bool {
	return Pool != nil
}

type rowsCancel struct {
	pgx.Rows
	cancel context.CancelFunc
}

func (r *rowsCancel) Close() {
	r.Rows.Close()
	if r.cancel != nil {
		r.cancel()
		r.cancel = nil
	}
}

func Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error) {
	if Pool == nil {
		return nil, fmt.Errorf("database unavailable")
	}
	cctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	rows, err := Pool.Query(cctx, sql, args...)
	if err != nil {
		cancel()
		return nil, err
	}
	return &rowsCancel{Rows: rows, cancel: cancel}, nil
}
