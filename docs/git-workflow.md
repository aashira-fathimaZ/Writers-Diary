# Git Workflow Conventions

## Strategy: Trunk-Based / Short-Lived Feature Branches

1. **Main Branch (`main`)**: Always contains production-ready code. No direct commits allowed.
2. **Feature Branches**: Created off `main` for short-lived tasks (e.g., `feat/auth-setup`, `fix/login-bug`).
3. **Pull Requests**: All changes are merged into `main` via Pull Requests (PRs).