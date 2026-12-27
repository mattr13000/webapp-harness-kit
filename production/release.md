# Release sheet

The kit's own settings for the web-release procedure.

## Version

- Version source: `package.json`
- Bump command: `npm version X.Y.Z --no-git-tag-version`
- Version check: `node -p "require('./package.json').version"` prints X.Y.Z (there is no build)

## Changelog

- File: `CHANGELOG.md`
- Audience: people who install the kit in their projects
- Format: one `## X.Y.Z — YYYY-MM-DD` heading per release, newest first, one short line per change the audience notices.

## Checks before a release

- Commands: `npm test`, then an install with `--apply` and `--verify` into an empty directory

## Delivery

- Channel: push of `dev`, `main` and the tag to GitHub
- What a release interrupts: nothing. Installed projects keep their copy until they are updated by hand.
- How to check the delivered version: `git ls-remote origin` shows `main` and the tag on the released commit

## Rollback

- Fastest rollback and who does it: check out the previous tag before installing, done by the person who installs
- In Git: ship the fix as a new patch release through the same procedure. Never move or delete a pushed tag.
