---
name: TypeScript 7 and source index
description: Runtime constraints for generating a compact source inventory in this workspace.
---

In this workspace, the installed TypeScript 7 package root export exposes version metadata but not the legacy JavaScript Compiler API such as `createSourceFile` and `ScriptTarget`. For a compact navigation index, use static signature and route extraction unless a supported parser API is intentionally added.

**Why:** The first generator attempt failed at runtime even though the project has TypeScript installed; adding a legacy parser dependency would increase maintenance and context cost for a metadata-only tool.

**How to apply:** Before using TypeScript programmatic parsing, check the installed package's exports and runtime API. Re-check this note when the package version changes.
