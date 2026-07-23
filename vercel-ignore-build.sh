#!/bin/sh
# Vercel Ignore Command: Prevents preview builds for sanitized feature branches.
# Exit 0 = skip build (ignore); Exit 1 = proceed with build.

case "$VERCEL_GIT_COMMIT_REF" in
  "phase4/private-storage-audit-backup-sanitized"|"phase5/subscriptions-entitlements"|"phase6/tenant-onboarding-admin"|"phase7/accounting-foundation-coa"|"phase8/journal-posting-double-entry")
    echo "VERCEL BUILD SKIPPED"
    exit 0
    ;;
  *)
    echo "VERCEL BUILD PERMITTED"
    exit 1
    ;;
esac
