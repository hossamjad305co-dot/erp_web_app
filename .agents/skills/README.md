# Enterprise Skill Framework (v1.0.0)

This is the official **Enterprise Skill Framework** for the project. It provides a modular, dependency-aware, and dynamically orchestratable library of 230 skills organized into 25 domains.

---

## 1. Directory Blueprint

- **[shared/](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/shared)**: Reusable components (checklists, guidelines, validation).
- **[enterprise-erp-architect/](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/enterprise-erp-architect)**: Master orchestration skill.
- **[skills_registry.json](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/skills_registry.json)**: Queryable index of all skills.
- **[routing_rules.json](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/routing_rules.json)**: Maps user intent to loaded skills.
- **[dependency_graph.json](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/dependency_graph.json)**: Skill dependency mapping.

---

## 2. Documentation Index

To explore the architecture and developer guidelines, read these resources:
- [ARCHITECTURE.md](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/ARCHITECTURE.md) - Topology and hierarchical design.
- [DEVELOPER_GUIDE.md](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/DEVELOPER_GUIDE.md) - Workflows and integration rules.
- [SKILL_DEVELOPMENT_GUIDE.md](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/SKILL_DEVELOPMENT_GUIDE.md) - Standard operating instructions for creating new skills.
- [ORCHESTRATION_GUIDE.md](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/ORCHESTRATION_GUIDE.md) - Routing engine, priorities, and conflict resolution rules.
- [changelog.md](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/changelog.md) - Version audit history.

---

## 3. How to Use the Framework

The workspace agent automatically coordinates with the Master orchestrator (**Enterprise ERP Architect**) on every request:
1. **Routing**: Matches user request keyword (e.g. "deploy", "general ledger") with target skills.
2. **Dependency Resolution**: Checks the graph and loads parent skills.
3. **Execution**: Applies constraints, code patterns, and validation checks.
4. **Validation**: Verifies outcomes against audit checklists.

To add or update skills, please see the [Skill Development Guide](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/.agents/skills/SKILL_DEVELOPMENT_GUIDE.md).
