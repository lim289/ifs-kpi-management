# IFS KPI • Public demo roadmap
The repository uses synthetic records. Deployment configuration and operational logs stay outside this demo.

| Version | Implemented | Verification |
|---|---|---|
| 0.7 | Catalog protection, stale report rejection and session checks | Model and API tests |
| 0.8 | Evidence integrity and manifest export | Simulated interrupted uploads and offline checks |
| 0.9 | Annual target import and CSV export | Year isolation, preview, validation and export filters |
| 0.10 | Weekly backup on owner visit, JSON batch restore, directory export and offline recovery | 22 automated tests using local fixtures and mocked services |

## Next checks
- Exercise the directory picker and file export on supported browsers.
- Validate mobile layouts and spreadsheet compatibility on physical devices.
- Rehearse recovery with an isolated hosted database and synthetic files.
- Evaluate unattended scheduling within free quotas.
