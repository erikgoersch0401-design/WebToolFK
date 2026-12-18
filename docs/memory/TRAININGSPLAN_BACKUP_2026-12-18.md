# Trainingsplan-Code Backup & Rollback-Memory (`WebToolFK` / Member-WebApp & Windows-Apps – 18.12.2026)

Dieser Memory-Eintrag sichert die **exakten Pre-Refactor Git-Stände** für die Member-WebApp (`app/webapp.html`) sowie beide gespiegelten Windows-Apps vor der Vereinheitlichung des Trainingsplan-Codecs, Geräte-Katalogs und der Biomechanik-Prüfung.

## Exakte Git-Stände vor der Umstrukturierung
- **`WebToolFK`** (Branch `master`): Commit `9cace31` (`app/webapp.html`)
- **`WebToolFKWindowsApp`** (Branch `main`): Commit `6196ca7` (`renderer/webapp.html`)
- **`WebAppFKWindowsApp`** (Branch `main`): Commit `34925b2` (`renderer/webapp.html`)
- **`FitnessKindV6`** (Branch `master`): Commit `5b89c30` + vollständige Dateikopien in `FitnessKindV6/docs/memory/trainingsplan-backup-2026-12-18/`

## 1-Befehl-Rollback (Member-WebApp & Windows-Apps)
```bash
git -C WebToolFK checkout 9cace31 -- app/webapp.html
git -C WebToolFKWindowsApp checkout 6196ca7 -- renderer/webapp.html
git -C WebAppFKWindowsApp checkout 34925b2 -- renderer/webapp.html
```
