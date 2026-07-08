# Enterprise Skill Framework Developer Guide

Welcome to the **Developer Guide** for the Enterprise Skill Framework. This guide outlines how to interact with, utilize, and verify the skill library in day-to-day development.

---

## 1. Directory Structure

The framework is situated inside the `.agents/` customization root of the project:

```
.agents/
  AGENTS.md               <- Global operating guidelines for the workspace agents
  skills/
    README.md             <- Quick-start user manual
    ARCHITECTURE.md       <- System topological design and dependency mapping
    DEVELOPER_GUIDE.md    <- This guide
    SKILL_DEVELOPMENT_GUIDE.md <- How to create new skills
    ORCHESTRATION_GUIDE.md <- Detailed internals of the ERP Architect router
    skills_registry.json  <- Master registry file for all capabilities
    routing_rules.json    <- Maps user intents to target skills
    dependency_graph.json <- Resolved DAG of skill dependencies
    skill_manifest.json   <- Global metadata and versioning manifest
    shared/               <- Reusable template fragments
      base_skill.md
      validation.md
      best_practices.md
      ...
    [skill-id]/           <- Individual skill packages
      SKILL.md            <- Declarative frontmatter & custom implementation details
```

---

## 2. Using the Skills Registry

The `skills_registry.json` file is a searchable index mapping skills to their priorities, tags, and activation triggers. When writing code, the workspace agent queries this registry to fetch constraints, validation rules, or design systems.

### Querying the Registry Programmatically (For Tool Integration)
```javascript
const fs = require('fs');
const registry = JSON.parse(fs.readFileSync('.agents/skills/skills_registry.json', 'utf8'));

// Find skills related to "inventory"
const inventorySkills = registry.filter(skill => skill.tags.includes('inventory'));
console.log(inventorySkills.map(s => s.name));
```

---

## 3. Integrating Skills with the Codebase

All skills are designed to act as guardrails. When writing or refactoring code in the enterprise application, make sure to read the active skill's constraints:
- **UI & UX changes**: Ensure compliance with WCAG 2.2 and Apple HIG / Material Design 3 guidelines.
- **Database changes**: Apply migrations using the guidelines in `migration-expert/SKILL.md` and enforce row-level security (RLS) policies defined in `database-security-expert/SKILL.md`.
- **Accounting operations**: Enforce the financial closing and journal verification rules in `journal-entry-expert/SKILL.md`.

---

## 4. Verification & Linting

Before pushing modifications to production:
1. Run the local build script to verify typescript checks:
   ```bash
   npm run build
   ```
2. Verify that there are no circular imports or broken dependencies inside the skill framework:
   ```bash
   node generate_skills.js
   ```
3. Check the audit checklist inside `shared/checklists.md` to ensure your deliverables comply with the quality gates.
