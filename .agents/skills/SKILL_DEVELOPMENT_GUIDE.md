# Enterprise Skill Development Guide

This guide describes how to author new skills and extend existing ones inside the Enterprise Skill Framework.

---

## 1. Skill Design Rules

Every skill in the framework must satisfy the following criteria:
1. **Single Responsibility**: Focus on a single topic, tool, standard, or process.
2. **Versioned (v1.0.0)**: Define the version explicitly in the frontmatter.
3. **No Duplicate Logic**: Reference files inside `shared/` rather than re-writing universal guidelines.
4. **Rich Content**: Provide concrete, production-ready code examples, edge cases, error messages, and troubleshooting steps.
5. **No Placeholders**: Placeholders like `// TODO` or `/* implementation here */` are strictly prohibited.

---

## 2. Frontmatter Schema

Every skill's `SKILL.md` must start with a YAML frontmatter section:

```yaml
---
name: "Skill Display Name"
description: "High-level description of what the skill does."
version: "1.0.0"
author: "Author Name"
last_updated: "YYYY-MM-DD"
level: "Level 1" # or "Level 2", "Level 3"
category: "CategoryName" # Must match one of the 25 categories
tags: ["tag1", "tag2"]
priority: "Normal" # Critical, High, Normal, Low
imports:
  - "../shared/base_skill.md"
  - "../shared/validation.md"
  - "../shared/best_practices.md"
extends: "../shared/base_skill.md"
dependencies: [] # Array of dependent skill IDs
optional_dependencies: []
related_skills: []
activation_conditions:
  - "Condition that activates this skill"
deactivation_conditions:
  - "Condition that deactivates this skill"
conflict_resolution:
  - "Rules for resolving conflicts with other skills"
---
```

---

## 3. Mandatory Document Structure

The markdown body must follow these exact headings:

- **# [Skill Name] (v1.0.0)**
- **## 1. Purpose & Strategic Value**: Elaborate on the business or technical motivation (100+ words).
- **## 2. Core Responsibilities & Objectives**: Bullet points defining what the skill achieves (100+ words).
- **## 3. Activation & Deactivation Conditions**: Detailing lifecycle triggers.
- **## 4. Input & Output Schema**: Exact data inputs and outputs.
- **## 5. Execution Workflow & Decision Rules**: Clear sequential phases.
- **## 6. Constraints & Safety Gates**: Hard bounds (e.g. no sandbox writes, read-only permissions).
- **## 7. Best Practices & Anti-Patterns**: What to do and what to avoid.
- **## 8. Practical Code / Configuration Examples**: High-fidelity code block with full validation and error checks.
- **## 9. Validation Rules & Edge Cases**: Explicit data-validation checks and edge cases (e.g. zero values, timezone offsets).
- **## 10. Common Mistakes & Troubleshooting**: Diagnostic procedures.
- **## 11. Quality Checklist & Success Criteria**: Complete checklist.
- **## 12. Failure Recovery Procedures**: Step-by-step rolling back actions.

---

## 4. Registering a New Skill

1. Create a subdirectory under `.agents/skills/` using the naming convention `kebab-case` (e.g., `audit-logging-expert`).
2. Author your `SKILL.md` matching the structure above.
3. Open `generate_skills.js`, add your new skill metadata definition to the `skillsData` array.
4. Run `node generate_skills.js` to automatically update the registry, manifests, dependency graph, and categories map.
5. Commit the new skill directory and files.
