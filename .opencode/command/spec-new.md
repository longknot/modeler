---
description: Scaffold a new modeler-v2 spec from the template with correct metadata and numbering.
agent: build
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first.

Create a new specification named "$ARGUMENTS" in `spec/`.

Load the `spec-authoring` skill before drafting.

1. Read `spec/_template.md` and `spec/0000-conventions.md`.
2. Choose the next unused four-digit number in increments of 5 (`0010`, `0015`,
   `0020`, …) and a kebab-case filename: `NNNN-<kebab-name>.md`.
3. Fill the frontmatter: `id: SPEC-NNNN`, `title`, `status: Draft`,
   `owners`, `created`/`updated` = today (YYYY-MM-DD from the environment).
4. Keep every required section heading, even if the body starts as `TBD`.
5. Give each proposed behavior a stable `AREA-RNNN` ID and use RFC 2119
   keywords, using the area codes from the conventions file.
6. Do not implement code. Do not mark the spec `Approved`.

Report the created path and the requirement IDs you assigned.
