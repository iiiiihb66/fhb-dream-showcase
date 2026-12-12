# Portfolio project notes

Before editing this repository, read [the portfolio change log and handoff](docs/portfolio-change-log.md).

For every user-requested change, add an entry to that document in the same commit. Record the date, the user's reason or goal in plain language, what changed, the commit, the backup tag when one exists, and the publication status or address. Keep user-stated reasons distinct from implementation choices. Mark open questions as unconfirmed instead of filling them in.

Keep the formal production site and independent previews separate. As of 2026-12-12, `main` serves the promoted `v2` continuous-curator portfolio at `https://fhb-dream-showcase.pages.dev/` (historical previews remain on `v2` and `codex/portfolio-cold-chain-archive`). For new experimental changes, branch off `main` with a short preview branch name rather than editing or deploying directly to `main`, unless the user explicitly asks. Before a new round of edits, check Git status, fetch remote branches/tags, and create a dated backup tag. Preserve existing uncommitted work.
