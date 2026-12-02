# Changelog

## Unreleased

## v1.2.14 - 2026-12-02
- Customer stages can have their own steps (Lépések, Beállítások > Ügyfelek): tick them off in the customer panel (with who and when), the board card shows a segmented progress bar and the next open step
- Optional customer owner (Felelős), off by default (Beállítások > Ügyfelek): pick a team member by typing their name in the new customer window and the customer panel, the owner's avatar shows on the card, and the board gets a person filter
- The new customer window now asks before discarding typed text when closed by an outside click, Escape or Mégse
- Added a GET /healthz endpoint ({ ok, name, version }, 503 if the database is unreachable) outside session/CSRF/rate limiting, plus a Docker HEALTHCHECK on it

## v1.2.13 - 2026-11-30
- The new task window now asks before discarding typed text (title or description) when closed by an outside click, Escape or Mégse

## v1.2.12 - 2026-11-27
- Popups (modals, side panels, dropdowns, confirm dialogs) now close when clicking outside them, via one shared useClickOutside hook; only the topmost layer closes, and the unsaved-changes warning still applies
- Added an inventory page (Leltár): track stock items with a total count and notes, hand units over to anyone (split across several holders), take them back, and see who holds what; clicking an item opens one panel listing every business with how many they hold, editable and saved at once

## v1.2.11 - 2026-11-25
- Added an unsaved-changes warning when closing the task or customer detail panel (unsaved description, unsent comment); closing with Escape now also saves the save-on-blur fields
- Assignee picker is now type-to-search (accent-insensitive): typing highlights the best match, Enter selects it, arrow keys move

## v1.2.10 - 2026-11-03
- Fixed CRITICAL image CVEs: updated proxy-addr to 2.0.8 and removed npm (with its bundled tar) from the runtime image

## v1.2.9 - 2026-10-31
- Changed the changelog to per-release sections (## vX.Y.Z - date) and updated the in-app changelog viewer to match

## v1.2.8 - 2026-10-31
- Fixed the changelog order: release markers now sit below the entries they shipped, so every entry is listed under the right version

## v1.2.7 - 2026-10-31
- New task is scrolled into view with a highlight and opens its detail panel; added a "Még egy feladat" checkbox to create several tasks in a row

## v1.2.6 - 2026-10-30
- Added editable customer and task stages in Beállítások (rename, recolor, reorder, add, remove; "Default" restores the built-in set; Done stays fixed for auto-close)
- Fixed auto-close skipping tasks without done_at (e.g. created straight into Done); sweep now falls back to updated_at

## v1.2.5 - 2026-10-18
- Added a Rendezetlen view next to Havi/Összes on the expenses page, listing every unsettled expense across all periods

## v1.2.4 - 2026-10-18
- Fixed trust proxy accepting spoofed X-Forwarded-For (rate-limit bypass, ERR_ERL_PERMISSIVE_TRUST_PROXY): now only private-network proxies are trusted, overridable via TRUST_PROXY
- Moved the settings tabs into a left-side vertical menu with icons (Feather, bundled locally)

## v1.2.3 - 2026-10-18
- Added optional expense splitting (Költségmegosztás): per-expense participants, payer share deducted automatically, a who-owes-whom card and a one-click settle-up

## v1.2.2 - 2026-10-18
- Added an Elszámolva (settled) mark to expenses: one-click check per row, an Elszámolatlan filter, and per-person "still owed" amounts in the summary
- Added a Költségek (expenses) page: log who bought what, for how much and when, with monthly totals, per-person and per-category breakdowns, filters and CSV export

## v1.2.1 - 2026-10-03
- Gave subtasks their own centralized accent color (plum) instead of reusing the interactive brand teal, and showed the parent task's title in the subtask panel header
- Fixed a broken (white) subtask panel border and blocked nesting subtasks inside subtasks
- Moved the Backlogba button to the footer and gave the subtask detail panel a subtle visual distinction
- Fixed subtask position (now inserts under its parent), stale progress badge counts, and the badge icon
- Added a "Kész" close reason for customers and a reason filter on the Lezárva list; closed cards no longer show the priority/motivation badge
- Added a changelog viewer in Settings and a clearer red drag-over-trash warning when deleting a note

## v1.2.0 - 2026-09-30
- Added subtasks: create sub-tasks under a task, draggable on the board like any other task and labeled with their parent
- Settings now warns before closing with unsaved changes

## v1.1.0 - 2026-09-29
- Added a setting for which field (name or business) shows first on customer cards and the detail panel

## v1.0.0 - 2026-09-29
- Added task search, backlog quick-move, description update button, unassigned filter, auto-close for stale Done tasks (configurable), and app version display
