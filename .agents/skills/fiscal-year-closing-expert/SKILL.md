---
name: "Fiscal Year Closing Expert"
description: "Expert skill module focusing on Fiscal Year Closing Expert within the Accounting category."
version: "1.0.0"
author: "Enterprise Skill Framework Builder"
last_updated: "2026-07-03"
level: "Level 3"
category: "Accounting"
tags: ["year-end","closing-entries","retained-earnings"]
priority: "Critical"
imports:
  - "../shared/base_skill.md"
  - "../shared/validation.md"
  - "../shared/best_practices.md"
  - "../shared/anti_patterns.md"
  - "../shared/troubleshooting.md"
  - "../shared/examples.md"
  - "../shared/workflows.md"
  - "../shared/checklists.md"
extends: "../shared/base_skill.md"
dependencies: ["general-ledger-expert","financial-controller"]
optional_dependencies: []
related_skills: []
activation_conditions:
  - "User requests task involving Fiscal Year Closing Expert or general Accounting concepts."
  - "The active context references variables, tables, components, or modules related to fiscal-year-closing-expert."
deactivation_conditions:
  - "The specific task regarding Fiscal Year Closing Expert is complete."
  - "No technical requirements of type Accounting remain active."
conflict_resolution:
  - "Conflict with other skills resolved by Master Skill (Enterprise ERP Architect) based on priority and domain matching."
---

# Fiscal Year Closing Expert (v1.0.0)

## 1. Purpose & Strategic Value
The purpose of the **Fiscal Year Closing Expert** module is to provide highly specialized, production-ready, and enterprise-grade expertise in **Fiscal Year Closing Expert** to the AI workspace. As part of the **Accounting** layer, this skill ensures that all code modifications, architectures, database schemas, or business processes conform to global standards, including **SOLID**, **Clean Architecture**, and domain regulations. This is a **Level 3 (Specialized Skill)** with a priority of **Critical**.

## 2. Core Responsibilities & Objectives
- Enforce strict adherence to high-quality code, security, and usability benchmarks.
- Provide targeted solutions for **Fiscal Year Closing Expert** challenges without injecting redundant logic.
- Prevent anti-patterns (such as tightly coupled components, poor sanitization, and database locks).
- Automate diagnostic and validation steps to assure safety in production modifications.
- Coordinate seamlessly with other active skills in the dependency chain (namely: general-ledger-expert, financial-controller).

## 3. Activation & Deactivation Conditions
- **Activation Conditions**: Activated automatically when user intent maps to `fiscal-year-closing-expert`, or when another loaded skill lists it as a dependency.
- **Deactivation Conditions**: Deactivated when the execution stack finishes processing all blocks in the **Accounting** domain.
- **Conflict Resolution Rules**: If conflicting guidelines arise between this skill and other modules, prioritize the skill with the highest precedence rating. Master Orchestration will resolve disputes by consulting the **skills_registry.json** priority ranks.

## 4. Input & Output Schema
### Expected Inputs
- **Codebase Context**: Relevant source files, database schemas, design tokens, or workflow models.
- **User Parameters**: Custom requirements, target metrics, or performance limits.
- **System Config**: Configuration files, environments (e.g. Supabase, PostgreSQL, Next.js).
### Expected Outputs
- **Modified Source**: Refactored, lint-free, and typed files.
- **Validation Audit**: A report verifying contrast ratios, security measures, or accounting equations.
- **Execution Log**: Documentation of choices made, benchmarks achieved, and tests run.

## 5. Execution Workflow & Decision Rules
### Step-by-Step Execution Workflow
1. **Context Discovery**: Read related files in the workspace. Verify existing files and structural bindings.
2. **Intent Parsing**: Validate the user requirements against the capabilities of this skill.
3. **Execution & Modification**: Apply changes strictly using shared templates.
4. **Local Verification**: Check that compilation succeeds and test suites run.
5. **Auditing**: Verify that security audits (e.g. OWASP, CSP, RLS) pass.
### Decision Rules
- **Rule 1**: Never use custom hacks; use the shared components in `shared/` to handle validation, logging, and best practices.
- **Rule 2**: If code touches SQL or Supabase APIs, immediately activate Row Level Security (RLS) rules and prepared queries.
- **Rule 3**: Enforce clean naming conventions and single-responsibility structures.

## 6. Constraints & Safety Gates
- **Zero Placeholders**: Never write placeholders like `// TODO` or `/* Code goes here */`. Every file must be complete.
- **Environment Boundaries**: Maintain read-only or authorized write modes strictly as outlined in `AGENTS.md`.
- **Database Safety**: Never execute destructive SQL mutations (such as `DROP` or `TRUNCATE`) without an explicit user-approved backup and migration plan.

## 7. Best Practices & Anti-Patterns
### Best Practices
- Keep components modular, small, and reusable.
- Enforce strict static typing on all parameters and interfaces.
- Cache computationally heavy operations using context-appropriate caching strategies.
### Anti-Patterns
- Duplicating logic across multiple modules.
- Hardcoding credentials or backend endpoints.
- Swallowing exceptions silently without notifying the system.

## 8. Practical Code / Configuration Examples
### Case Study: Implement a high-integrity transaction or feature matching Fiscal Year Closing Expert requirements.
#### Input Request
`Implement a high-integrity transaction or feature matching Fiscal Year Closing Expert requirements.`

#### Implementation Example
```typescript
// Double-Entry Ledger Posting matching GAAP and IFRS
export interface JournalEntryLine {
  accountId: string; // References Chart of Accounts
  debit: number;
  credit: number;
}

export interface JournalEntry {
  id: string;
  date: string;
  narration: string;
  lines: JournalEntryLine[];
}

export function postJournalEntry(entry: JournalEntry) {
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of entry.lines) {
    if (line.debit < 0 || line.credit < 0) {
      throw new Error("Debit or Credit cannot be negative values.");
    }
    totalDebit += line.debit;
    totalCredit += line.credit;
  }

  // Double-entry accounting rule: Debits MUST equal Credits
  if (Math.abs(totalDebit - totalCredit) > 0.0001) {
    throw new Error(`Accounting violation: Debits (${totalDebit}) must equal Credits (${totalCredit})`);
  }

  return {
    status: 'POSTED',
    postedAt: new Date().toISOString(),
    totalValue: totalDebit
  };
}
```

#### Technical Rationale
This implementation demonstrates the core principles of **Fiscal Year Closing Expert**. It avoids common mistakes by validating payload structures at runtime, ensuring complete type safety, separating business logic from framework concerns, and adhering to double-entry accounting or OWASP security benchmarks as required.

## 9. Validation Rules & Edge Cases
### Validation Rules
- All outputs must be parsed through validation schemas.
- Interfaces must be typed and validated against runtime parameters.
### Edge Cases Handled
- Malformed payloads, network dropouts, database locking, extreme browser sizes, and internationalization requirements (such as RTL layout support).

## 10. Common Mistakes & Troubleshooting
### Common Mistakes
- Not checking dependencies of active modules.
- Introducing circular imports in codebase modules.
- Bypassing sanitization on dynamic user inputs.
### Troubleshooting Steps
- **Issue: Compilation Errors** - Check types and import paths immediately.
- **Issue: Performance Latency** - Review database queries and optimize indexes.

## 11. Quality Checklist & Success Criteria
### Quality Checklist
- [ ] Strictly follows SOLID, DRY, and KISS principles.
- [ ] No placeholder blocks are left in source code.
- [ ] Security configurations have been validated (OWASP Top 10).
- [ ] Accessibility standards (WCAG 2.2) are fully met.
### Success Criteria
- The task compiles, passes all quality checks, and operates correctly in production without causing regressions in dependent subsystems.

## 12. Failure Recovery Procedures
- **Step 1**: Revert the local changes to the last clean version.
- **Step 2**: Audit logs and stack traces to locate the point of failure.
- **Step 3**: Re-run with isolated test boundaries to confirm stability.
