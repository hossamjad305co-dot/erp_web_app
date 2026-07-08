# Enterprise Skill Orchestration Guide

This document describes how the **Enterprise ERP Architect** master skill handles orchestration, routing, dependency resolution, conflict management, and dynamic lifecycle handling in the workspace agent context.

---

## 1. Routing System Architecture

The orchestration engine leverages `routing_rules.json` to resolve user intents. This file associates specific intent keywords with a pre-configured queue of domain expertise.

### Sample Intent Mapping from `routing_rules.json`
- **"create invoice"** maps to: `["invoice-expert", "accounts-receivable-expert", "vat-expert", "pdf-generation-expert"]`.
- **"optimize dashboard"** maps to: `["dashboard-ux-expert", "react-performance-expert", "framer-motion-expert", "nextjs-performance-expert"]`.
- **"database problem"** maps to: `["postgresql-expert", "database-optimization-expert", "query-optimization-expert", "database-security-expert"]`.

When a request arrives, the engine performs key token matches to filter potential skills.

---

## 2. Dependency Graph Parsing

Once a set of candidate skills is identified, the orchestration engine traverses `dependency_graph.json` recursively to gather and resolve all dependency requirements.

### Dependency Resolution Workflow
```
[User Request]
     │
     ▼
[Matched Skills] ──> [Query dependency_graph.json] ──> [Resolve Parent Dependencies]
                                                             │
                                                             ▼
                                                    [Total Required Set]
```

- **Core Prerequisites**: If a skill relies on another (e.g. `caching-expert` depends on `database-optimization-expert`), the prerequisite is added to the active queue.
- **Cycle Prevention**: Circular references are resolved by sorting the loaded skills by priority and breaking cycles at the lowest priority interface boundaries.

---

## 3. Priority & Loading System

Skills are assigned to one of four priority ranks:
1. **Critical**: Loaded immediately, overrides all other behaviors. Includes: `certified-public-accountant`, `general-ledger-expert`, `database-security-expert`, `authentication-security-expert`.
2. **High**: Crucial technological frameworks. Includes: `react-expert`, `supabase-expert`, `tailwind-css-expert`.
3. **Normal**: Standard business flow controls. Includes: `project-manager`, `lead-management-expert`.
4. **Low**: Styling variations or micro-interactions. Includes: `wireframe-expert`, `lottie-expert`.

### Priority-Ordered Execution Queue
When multiple actions are execution-ready, the engine schedules them based on priority rank to ensure safety:
- **Security Check -> DB transaction -> Business Logic -> Frontend Render -> Motion UI**.

---

## 4. Conflict Resolution Protocol

When loaded skills make conflicting claims (for example, a performance skill requests caching a table, but a security skill demands real-time token invalidation), the engine resolves them using this priority-based matrix:

| Active Domain Conflict | Resolution Path | Authority |
| :--- | :--- | :--- |
| **Security vs Performance** | Performance modifications must defer to Zero-Trust constraints. | `database-security-expert` |
| **Accounting vs UI/UX** | Ledger values cannot be rounded or deferred to suit design mockups. | `general-ledger-expert` |
| **Compliance vs Speed** | Audit logs must write synchronously before returning API responses. | `compliance-auditor` |

---

## 5. Memory Management (Unloading Skills)

To avoid context pollution and token exhaustion, the orchestrator actively unloads skills that are no longer in scope:
1. **Scope Check**: Inspects the active folder paths being modified.
2. **Deactivation Match**: Evaluates if the `deactivation_conditions` specified in the skill's YAML header are met.
3. **Purge**: Clears the corresponding constraints, workflows, and templates from the active system instructions.
