# Verification by impact

- For a reproducible bug or a clear business rule, write a failing test first. Check the failure reason. Test observable behavior. Keep exploratory UI work flexible.
- Run quick local checks on affected files when available. Choose the smallest checks covering the risk. Use `python .harness/run.py check NAME` for a configured command. Check the profile before running defaults. Report missing checks.
- For a route change, test success, permissions and relevant errors. For persistence, verify the stored result and recovery. For UI, use targeted visual checks and relevant existing browser tests. Agent-driven browser exploration requires an explicit request.
- Expand coverage for shared components, authentication, migrations, unexpected dependencies and uncertain scope. Combine related integration checks after merging work. Run the full suite and build for a release.
- Keep failures visible. Record what passed, failed, was skipped or remains unverified. Keep sensitive data out of evidence. A review-only request does not authorize file changes.
