# Backend authorization contract

## T015: Global authentication and scoped authorization

- `JwtAuthGuard` and `PolicyGuard` are registered globally in `AppModule`, in
  that order. Protected requests require a valid access token for an active
  account and active session; requests without one receive `401`.
- `@Public()` bypasses only the global authentication guard. Route-specific
  guards on public controllers still apply.
- Every protected operation with a permission uses `@RequirePermission`.
  Global permissions (currently `user:manage`) are checked against the
  authenticated account's global role.
- Team-scoped permissions must identify the target record using one route
  parameter or body field in `@RequirePermission`. The policy guard resolves
  the target's owning team from persisted data and checks membership/leadership
  through `TeamScopeService`; a caller-supplied `teamId` is never authoritative.
- Missing records return `404`. A record outside the caller's team returns
  `403` by default. Callers may opt into `404` for cross-team resources where
  hiding existence is required.
- Team leads are team-scoped membership/leadership, not a global account role.
  Leader access is therefore evaluated against the target resource's team.

The current backend contains no team, project, sprint, or issue API controllers
or services. Any such API must use the scoped `@RequirePermission` metadata and
must base record access on the persisted resource ID, not a request-supplied
team ID.
