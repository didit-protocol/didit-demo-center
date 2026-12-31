# didit-demo-center

Read README.md for the shared Didit client, demo shell, live layer and local checks. Edit vendored website assets upstream and re-sync.

## URLs are permanent (Alex, 2026-10-28)

Preserve published paths, product IDs and legacy mappings across brand changes. Choose permanent lowercase, hyphenated buyer-facing paths without dates, versions or codenames. Append new pages to data/published-urls.json. Only Alex may approve an exception, in writing on the issue. Ship a one-hop 308 to the closest equivalent. Reserve 307 for flow steps.

Give each indexable page its own canonical, unique title and unique 120–160 character description. Include it in indexablePaths() and link it from the hub. Keep production open to search and AI crawlers, staging closed and flow plumbing excluded. Keep the biometric evaluation harness crawlable, noindex and off the hub and sitemap.

State what the demo shows and which Didit products it uses in its server-rendered heading and opening sentence. Show prices, products and counts as text consistent with didit.me/pricing and docs.didit.me. Link the matching product and guide descriptively.

## Linear tasks

Read the complete issue, attachments and comments. State the target repo and environment. Stop on a routing mismatch. For a session UUID, inspect the session and attempt artifact download with scripts/staff/pull_problematic_images.py or didit-staff-cli. Stop if staff access is unavailable. Reproduce before editing. Use the session artifact for OCR bugs or explain its absence.

Keep regression fixtures in the PR, including binaries. If Cloud cannot publish them, use Copy git apply in a clean checkout and publish with the fixtures. Unless investigation only, deliver a PR to the normal base, run targeted checks and follow CI to green or document the external blocker. Report issue and PR links, CI, sessions inspected, fixture paths, tests and blockers.
