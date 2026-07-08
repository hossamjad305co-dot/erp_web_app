---
name: "Shared Troubleshooting Template"
description: "Standard diagnostic processes for failures."
---
# Troubleshooting Standard Operating Procedure
1. **Identify**: Isolate the exact failing module or database statement.
2. **Reproduce**: Execute the workflow with minimal parameters in a dry-run or testing database transaction.
3. **Log**: Inspect logs for stack traces, database lock status, or HTTP errors.
4. **Fix**: Apply patch, verify locally or in a staging environment.
5. **Verify**: Run unit and integration tests to ensure no regressions occur.
