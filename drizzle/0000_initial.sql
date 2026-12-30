CREATE TABLE app_meta (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL CHECK(rev>=0), initialized INTEGER NOT NULL DEFAULT 0 CHECK(initialized IN (0,1)));
--> statement-breakpoint
CREATE TABLE units (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE years (year INTEGER PRIMARY KEY, locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0,1)));
--> statement-breakpoint
CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, principal TEXT UNIQUE, role TEXT NOT NULL CHECK(role IN ('owner','dev','institute','unit')), unit_id TEXT REFERENCES units(id), name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL, CHECK((role='unit' AND unit_id IS NOT NULL) OR (role<>'unit' AND unit_id IS NULL)));
--> statement-breakpoint
CREATE UNIQUE INDEX accounts_single_owner ON accounts(role) WHERE role='owner';
--> statement-breakpoint
CREATE TABLE kpis (id TEXT PRIMARY KEY, unit_id TEXT NOT NULL REFERENCES units(id), year INTEGER NOT NULL REFERENCES years(year), code TEXT NOT NULL, no INTEGER NOT NULL, title TEXT NOT NULL, metrics TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), source_row INTEGER, UNIQUE(year,code));
--> statement-breakpoint
CREATE INDEX kpis_unit_year ON kpis(unit_id,year);
--> statement-breakpoint
CREATE TABLE reports (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES kpis(id), actor_id TEXT NOT NULL REFERENCES accounts(id), actor_label TEXT NOT NULL, metrics TEXT NOT NULL, vals TEXT NOT NULL, notes TEXT NOT NULL, report_date TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX reports_kpi_created ON reports(kpi_id,created_at);
--> statement-breakpoint
CREATE TABLE evidence (id TEXT PRIMARY KEY, report_id TEXT NOT NULL, kpi_id TEXT NOT NULL REFERENCES kpis(id), actor_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size>0), mime TEXT NOT NULL, sha256 TEXT NOT NULL, drive_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('pending','uploaded','committed')), created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX evidence_report ON evidence(report_id,state);
--> statement-breakpoint
CREATE TABLE reviews (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES kpis(id), actor_id TEXT NOT NULL REFERENCES accounts(id), actor_label TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('comment','request')), message TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('posted','open','responded','resolved')), created_at TEXT NOT NULL, resolved_at TEXT, resolved_by TEXT REFERENCES accounts(id));
--> statement-breakpoint
CREATE INDEX reviews_kpi_created ON reviews(kpi_id,created_at);
--> statement-breakpoint
CREATE TABLE audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_label TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX audit_created ON audit(created_at);
--> statement-breakpoint
CREATE TABLE drive_config (id INTEGER PRIMARY KEY CHECK(id=1), client_id TEXT NOT NULL, client_secret_enc TEXT NOT NULL, refresh_enc TEXT, google_email TEXT, root_id TEXT, connected_at TEXT);
--> statement-breakpoint
CREATE TABLE oauth_states (state_hash TEXT PRIMARY KEY, principal TEXT NOT NULL, verifier_enc TEXT NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE drive_folders (path_key TEXT PRIMARY KEY, drive_id TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TRIGGER reports_immutable_update BEFORE UPDATE ON reports BEGIN SELECT RAISE(ABORT,'Report revisions are immutable'); END;
--> statement-breakpoint
CREATE TRIGGER reports_immutable_delete BEFORE DELETE ON reports BEGIN SELECT RAISE(ABORT,'Report revisions are immutable'); END;
--> statement-breakpoint
CREATE TRIGGER audit_immutable_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'Audit is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER audit_immutable_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'Audit is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER evidence_committed_immutable BEFORE UPDATE ON evidence WHEN OLD.state='committed' BEGIN SELECT RAISE(ABORT,'Committed evidence is immutable'); END;
--> statement-breakpoint
CREATE TRIGGER evidence_committed_no_delete BEFORE DELETE ON evidence WHEN OLD.state='committed' BEGIN SELECT RAISE(ABORT,'Committed evidence is immutable'); END;
