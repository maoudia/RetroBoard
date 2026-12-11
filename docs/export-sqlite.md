# SQLite export

Export dialog, Files, "SQLite (.sqlite)" (advanced mode). The file is built in the browser by `packages/exporters/src/sqlite.ts`, a small writer of the published [SQLite file format](https://www.sqlite.org/fileformat2.html): table b-trees only, no index, no WebAssembly, no dependency.

`PRAGMA user_version` holds the schema version, `1`. A change of a table or a column raises it and updates this page and the snapshot test (`packages/exporters/test/sqlite.test.ts`).

```sql
CREATE TABLE "board" ("title" TEXT, "exported_at" TEXT);
CREATE TABLE "columns" ("id" TEXT, "title" TEXT, "position" INTEGER);
CREATE TABLE "groups" ("id" TEXT, "column_id" TEXT, "title" TEXT);
CREATE TABLE "notes" ("id" TEXT, "column_id" TEXT, "group_id" TEXT, "text" TEXT, "author" TEXT);
CREATE TABLE "votes" ("target_id" TEXT, "target_kind" TEXT, "votes" INTEGER, "ups" INTEGER, "downs" INTEGER);
CREATE TABLE "actions" ("id" TEXT, "text" TEXT, "owner" TEXT, "status" TEXT, "due" TEXT, "carried_from" TEXT);
```

- `votes.target_kind` is `note` or `group`. Hidden counts (a secret vote not closed) give no row.
- `notes.author` is `NULL` for an anonymous note: the file holds what the person exporting sees, nothing more.
- With "Actions only", `columns`, `groups`, `notes` and `votes` are empty.
