# Offline archive verification
Use local test data. Choose a private directory in a browser that supports directory selection. Keep the archive on encrypted storage. A complete export includes page manifests, UUID-named files and complete.json.

Run `node scripts/recover-files.mjs /path/to/archive` to verify completeness and checksums. Supply an additional new output directory to recover files by year and report. Existing destinations are rejected. The tool does not upload files or modify a database.
