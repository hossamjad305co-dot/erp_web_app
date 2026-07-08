---
name: "Shared Anti-patterns"
description: "Common architectural and coding mistakes to avoid."
---
# Anti-Patterns to Avoid
- **God Objects**: Massive classes or components carrying multiple distinct responsibilities.
- **Hardcoded Configurations**: Inlining API URLs, secret keys, or environment settings instead of using processes variables.
- **Silent Failures**: Catching exceptions without logging or reporting, leading to untraceable bugs.
- **State Pollution**: Mutating global state objects directly instead of using pure actions or setters.
- **Direct Database Manipulation**: Running manual raw SQL mutations without going through auditing or migration gates.
