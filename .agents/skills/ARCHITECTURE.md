# Enterprise Skill Framework Architecture

This document defines the architectural blueprints, hierarchical structures, routing patterns, and dependency networks of the **Enterprise Skill Framework**.

## 1. System Topology Overview
The Enterprise Skill Framework is organized into a directed acyclic graph (DAG) of capabilities, divided into three distinct conceptual layers to maximize separation of concerns and reuse, and managed by a centralized Master Orchestration engine.

```mermaid
flowchart TD
    subgraph Layer 0: Runtime Orchestration
        Master[Enterprise ERP Architect]
    end

    subgraph Layer 1: Core Technologies
        UI[UI/UX Core]
        FE[Frontend Core]
        BE[Backend Core]
        DB[Database Core]
        SEC[Security Core]
        DO[DevOps Core]
        QA[Testing/QA Core]
    end

    subgraph Layer 2: Business Domains
        ERP[ERP Core]
        ACT[Accounting Domain]
        FIN[Finance Domain]
        INV[Inventory Domain]
        POS[POS Domain]
        HR[HR Domain]
        CRM[CRM Domain]
    end

    subgraph Layer 3: Specializations
        FM[Framer Motion Expert]
        JWT[JWT Security Expert]
        FIFO[FIFO Valuation Expert]
        TAX[VAT/Tax Expert]
        OFF[Offline POS Expert]
    end

    Master --> |Orchestrates & Routes| Layer1
    Master --> |Orchestrates & Routes| Layer2
    
    %% Dependencies
    ACT --> |Extends| ERP
    FIN --> |Extends| ACT
    INV --> |Integrates| ACT
    POS --> |Integrates| INV
    POS --> |Integrates| ACT
    
    FM --> |Depends on| UI
    JWT --> |Depends on| BE
    JWT --> |Depends on| SEC
    FIFO --> |Depends on| INV
    TAX --> |Depends on| ACT
    OFF --> |Depends on| POS
```

---

## 2. Hierarchical Layers

### Level 1: Core Skills
Level 1 skills represent foundational, domain-agnostic engineering, styling, and process methodologies. 
- **Key Modules**: `react-expert`, `typescript-expert`, `postgresql-expert`, `owasp-expert`, `git-expert`, `business-analyst`.
- **Characteristics**: High reusability, strict technology focus, minimal business rules awareness.

### Level 2: Domain Skills
Level 2 skills bridge technology layers with functional business vertical models.
- **Key Modules**: `erp-architect`, `senior-accountant`, `inventory-management-expert`, `sales-expert`, `hr-expert`.
- **Characteristics**: Focus on process flows, business state transformations, transactional integrity rules (e.g. double-entry, supplier chains), and role constraints.

### Level 3: Specialized Skills
Level 3 skills represent highly granular capabilities targeting specific tools, calculations, or standards.
- **Key Modules**: `framer-motion-expert`, `fifo-expert`, `vat-expert`, `receipt-printing-expert`, `offline-pos-expert`.
- **Characteristics**: Complete detail libraries, execution-specific validation rules, exact mathematical equations (e.g. straight-line depreciation formulas, weighted average valuation), and hardware drivers.

---

## 3. Dynamic Execution & Lifecycle

The Master Orchestrator (`Enterprise ERP Architect`) is responsible for managing the lifecycle of skills throughout a session.

### Intent Analysis and Routing
1. **Keyword Extraction**: Parses incoming queries for semantic tokens.
2. **Registry Lookup**: Queries `skills_registry.json` and maps tags and categories.
3. **Intent Rules Resolution**: Inspects `routing_rules.json` to resolve default groupings.

### Load, Execute, and Unload Lifecycle
- **Step 1: Resolve Dependencies**: Using `dependency_graph.json`, it traverses the DAG to find prerequisites. For example, loading `vat-expert` automatically triggers loading `senior-accountant` and `certified-public-accountant`.
- **Step 2: Priority Sorting**: Orders the loading queue:
  1. `Critical` (Security, Compliance, Financial Close)
  2. `High` (Core DB operations, core UI APIs)
  3. `Normal` (Default business processes)
  4. `Low` (Optional prototype styling/animation)
- **Step 3: Conflict Mitigation**: Resolves competing rules using the prioritization matrix.
- **Step 4: Unload**: Safely releases capabilities once the context transitions to an unrelated domain.

---

## 4. Scalability & Extensibility Blueprint
The framework is designed for future additions without necessitating modifications to existing modules.
- **Decoupled Registries**: Adding a new skill requires placing the new folder inside `skills/<new-skill-id>/SKILL.md`. Running `generate_skills.js` automatically indexes, routes, and updates the manifests.
- **Shared Contracts**: Every skill inherits from the interfaces defined in `shared/base_skill.md`. Compliance is enforced at compilation boundaries.
