---
name: "Shared Validation Component"
description: "Reusable validation rules and sanitization schemas."
---
# Validation Standards
- **Data Completeness**: Validate that all required properties are present.
- **Input Sanitization**: Block cross-site scripting (XSS) triggers and sanitize HTML inputs using DOMPurify.
- **SQL Protection**: Ensure all dynamic values use prepared statements or ORM binding parameters.
- **Type Safety**: Enforce strict TypeScript typing and runtime schema validations using Zod.
