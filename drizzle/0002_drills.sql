CREATE TABLE qa_app_meta (id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL CHECK(rev>=0), initialized INTEGER NOT NULL DEFAULT 0 CHECK(initialized IN (0,1)));
--> statement-breakpoint
CREATE TABLE qa_units (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE qa_years (year INTEGER PRIMARY KEY, locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0,1)));
--> statement-breakpoint
CREATE TABLE qa_accounts (id TEXT PRIMARY KEY, auth_kind TEXT NOT NULL DEFAULT 'site' CHECK(auth_kind IN ('site','local')), email TEXT NOT NULL UNIQUE COLLATE NOCASE, principal TEXT UNIQUE, role TEXT NOT NULL CHECK(role IN ('owner','dev','institute','unit')), unit_id TEXT REFERENCES qa_units(id), name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL, CHECK((role='unit' AND unit_id IS NOT NULL) OR (role<>'unit' AND unit_id IS NULL)));
--> statement-breakpoint
CREATE TABLE qa_kpis (id TEXT PRIMARY KEY, unit_id TEXT NOT NULL REFERENCES qa_units(id), year INTEGER NOT NULL REFERENCES qa_years(year), code TEXT NOT NULL, no INTEGER NOT NULL, title TEXT NOT NULL, metrics TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), source_row INTEGER, UNIQUE(year,code));
--> statement-breakpoint
CREATE TABLE qa_reports (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES qa_kpis(id), actor_id TEXT NOT NULL REFERENCES qa_accounts(id), actor_label TEXT NOT NULL, metrics TEXT NOT NULL, vals TEXT NOT NULL, notes TEXT NOT NULL, report_date TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE qa_evidence (id TEXT PRIMARY KEY, report_id TEXT NOT NULL, kpi_id TEXT NOT NULL REFERENCES qa_kpis(id), actor_id TEXT NOT NULL REFERENCES qa_accounts(id), name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size>0), mime TEXT NOT NULL, sha256 TEXT NOT NULL, drive_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('pending','uploaded','committed')), created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE qa_reviews (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES qa_kpis(id), actor_id TEXT NOT NULL REFERENCES qa_accounts(id), actor_label TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('comment','request')), message TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('posted','open','responded','resolved')), created_at TEXT NOT NULL, resolved_at TEXT, resolved_by TEXT REFERENCES qa_accounts(id));
--> statement-breakpoint
CREATE TABLE qa_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_label TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE qa_drive_config (id INTEGER PRIMARY KEY CHECK(id=1), client_id TEXT NOT NULL, client_secret_enc TEXT NOT NULL, refresh_enc TEXT, google_email TEXT, root_id TEXT, connected_at TEXT);
--> statement-breakpoint
CREATE TABLE qa_drive_folders (path_key TEXT PRIMARY KEY, drive_id TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE qa_local_credentials (
 account_id TEXT PRIMARY KEY REFERENCES qa_accounts(id),
 username TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_mac TEXT NOT NULL,
 created_at TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE qa_local_sessions (
 token_hash TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES qa_accounts(id),
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE qa_login_throttle (key TEXT PRIMARY KEY, bucket INTEGER NOT NULL, attempts INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX qa_one_owner ON qa_accounts(role) WHERE role='owner';
--> statement-breakpoint
CREATE TABLE dr_units (id TEXT PRIMARY KEY, data TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE dr_years (year INTEGER PRIMARY KEY, locked INTEGER NOT NULL DEFAULT 0 CHECK(locked IN (0,1)));
--> statement-breakpoint
CREATE TABLE dr_accounts (id TEXT PRIMARY KEY, auth_kind TEXT NOT NULL DEFAULT 'site' CHECK(auth_kind IN ('site','local')), email TEXT NOT NULL UNIQUE COLLATE NOCASE, principal TEXT UNIQUE, role TEXT NOT NULL CHECK(role IN ('owner','dev','institute','unit')), unit_id TEXT REFERENCES dr_units(id), name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL, CHECK((role='unit' AND unit_id IS NOT NULL) OR (role<>'unit' AND unit_id IS NULL)));
--> statement-breakpoint
CREATE TABLE dr_kpis (id TEXT PRIMARY KEY, unit_id TEXT NOT NULL REFERENCES dr_units(id), year INTEGER NOT NULL REFERENCES dr_years(year), code TEXT NOT NULL, no INTEGER NOT NULL, title TEXT NOT NULL, metrics TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), source_row INTEGER, UNIQUE(year,code));
--> statement-breakpoint
CREATE TABLE dr_reports (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES dr_kpis(id), actor_id TEXT NOT NULL REFERENCES dr_accounts(id), actor_label TEXT NOT NULL, metrics TEXT NOT NULL, vals TEXT NOT NULL, notes TEXT NOT NULL, report_date TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE dr_evidence (id TEXT PRIMARY KEY, report_id TEXT NOT NULL, kpi_id TEXT NOT NULL REFERENCES dr_kpis(id), actor_id TEXT NOT NULL REFERENCES dr_accounts(id), name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size>0), mime TEXT NOT NULL, sha256 TEXT NOT NULL, drive_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL CHECK(state IN ('pending','uploaded','committed')), created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE dr_reviews (id TEXT PRIMARY KEY, kpi_id TEXT NOT NULL REFERENCES dr_kpis(id), actor_id TEXT NOT NULL REFERENCES dr_accounts(id), actor_label TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('comment','request')), message TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('posted','open','responded','resolved')), created_at TEXT NOT NULL, resolved_at TEXT, resolved_by TEXT REFERENCES dr_accounts(id));
--> statement-breakpoint
CREATE TABLE dr_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_label TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE dr_drive_config (id INTEGER PRIMARY KEY CHECK(id=1), client_id TEXT NOT NULL, client_secret_enc TEXT NOT NULL, refresh_enc TEXT, google_email TEXT, root_id TEXT, connected_at TEXT);
--> statement-breakpoint
CREATE TABLE dr_drive_folders (path_key TEXT PRIMARY KEY, drive_id TEXT NOT NULL UNIQUE);
--> statement-breakpoint
CREATE TABLE dr_local_credentials (
 account_id TEXT PRIMARY KEY REFERENCES dr_accounts(id),
 username TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password_mac TEXT NOT NULL,
 created_at TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX dr_one_owner ON dr_accounts(role) WHERE role='owner';
