#!/bin/bash
# Vercel Ignore Command: Prevents preview builds for sanitized feature branches.
# Exit 0 = skip build (ignore); Exit 1 = proceed with build.

case "$VERCEL_GIT_COMMIT_REF" in
  "phase4/private-storage-audit-backup-sanitized"|"phase5/subscriptions-entitlements"|"phase6/tenant-onboarding-admin")
    echo "VERCEL BUILD SKIPPED: Branch $VERCEL_GIT_COMMIT_REF is configured to skip preview build."
    exit 0
    ;;
  *)
    echo "VERCEL BUILD PERMITTED: Branch $VERCEL_GIT_COMMIT_REF is build-enabled."
    exit 1
    ;;
esac
