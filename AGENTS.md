# Shiftline maintenance

When changing stored data, references, status transitions, derived staffing calculations or privacy behavior, update docs/data-model.md in the same change. Keep docs/storage.schema.json and docs/example.json aligned with stored records. Document compatibility, defaults and any migration in the revision table. Validate the fixture and a fresh browser save against the schema, and check an existing record survives reload. Use synthetic records only.
