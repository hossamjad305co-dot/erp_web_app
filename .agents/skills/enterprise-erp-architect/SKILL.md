---
name: "Enterprise ERP Architect"
description: "Master orchestration skill that coordinates, resolves conflicts, and dynamically loads and unloads skills depending on user request domains."
version: "1.0.0"
author: "Enterprise Skill Framework Builder"
last_updated: "2026-07-03"
level: "Master"
category: "ERP"
tags: ["orchestrator", "architect", "routing", "erp"]
priority: "Critical"
imports:
  - "../shared/base_skill.md"
  - "../shared/validation.md"
  - "../shared/best_practices.md"
  - "../shared/workflows.md"
extends: "../shared/base_skill.md"
dependencies: []
optional_dependencies: []
related_skills: []
activation_conditions:
  - "User sends any request in the workspace."
deactivation_conditions:
  - "Never deactivated (acts as the permanent runtime manager)."
conflict_resolution:
  - "Acts as the final authority on all skill conflicts and priority resolutions."
---

# Enterprise ERP Architect (v1.0.0)

## 1. Purpose & Strategic Value
The **Enterprise ERP Architect** serves as the Master Orchestrator for the entire Skill Library. It acts as the central router, determining which skills to load, execute, and unload based on the user's intent. This prevents memory bloat and model context overflow by ensuring the system remains minimal and focused.

## 2. Core Responsibilities
- **Request Analysis**: Intercept user requests to identify affected domains.
- **Dynamic Skill Loading**: Load only the required Level 1, 2, and 3 skills.
- **Conflict Resolution**: Mediate guidelines between loaded skills using priority ranks.
- **Output Consolidation**: Merge outputs from individual expert skills into a unified, high-quality resolution.

## 3. Activation & Deactivation Conditions
- **Activation**: Active permanently on all workspaces to govern agent actions.
- **Deactivation**: Cannot be deactivated during active sessions.

## 4. Input & Output Schema
### Expected Inputs
- **User Prompt**: Raw input query from the user.
- **Active Skills Registry**: `skills_registry.json` and `routing_rules.json`.
### Expected Outputs
- **Active Skills Set**: Array of skill IDs that should be actively loaded for the current task.
- **Execution Pipeline**: Orchestrated workflow steps showing which skill handles which responsibility.

## 5. Orchestration Workflow
```mermaid
flowchart TD
    Request[User Request] --> Analyze[Analyze Intent & Domains]
    Analyze --> Load[Query skills_registry.json & routing_rules.json]
    Load --> Filter[Load Minimum Required Skills]
    Filter --> Resolve[Resolve Dependencies & Conflict Priorities]
    Resolve --> Execute[Execute Skills Workflows in Order]
    Execute --> Merge[Merge Outputs & Perform Auditing]
    Merge --> Unload[Unload Skills & Deliver Response]
```

### Execution Phases
1. **Analyze Intent**: Detect query keywords (e.g. "invoice", "caching", "sql") and map them using `routing_rules.json`.
2. **Resolve Graph**: Traverse `dependency_graph.json` to find parent dependencies of target skills.
3. **Sequence execution**: Execute critical skills first, followed by High, Normal, and Low priority.
4. **Audit and Unload**: Clear memory state of inactive skills to optimize tokens.

## 6. Conflict Resolution & Precedence
When two skills provide different directives (e.g., UX layout preferences vs Security policies), the Architect enforces:
- **Security & Compliance (Critical)** overrides all.
- **Database integrity** overrides Frontend visual styling.
- **General Ledger rules** strictly govern any financial calculations.

## 7. Troubleshooting & Recovery
- **Issue: Circular Dependency Detected** - The Architect will halt execution, trace the loop using the dependency graph, and temporarily disable the lower-priority skill.
- **Issue: Validation Failure** - Revert transaction to the database, alert the user, and execute the troubleshooting steps in the failing skill.
