# CodeMap: clipboard-history

A map of this repository stored in Neo4j (database `neo4j`). It reflects commit `1a1f78d`. Line numbers go out of date as the code changes.

## 1. Architecture

A Mac menu bar app, written in JavaScript on Electron, that keeps a history of copied text, images and screenshots.

```
 POPUP (renderer)               BRIDGE            MAIN PROCESS
 renderer/index.html            preload.js        main.js  (entry point)
 renderer/renderer.js  ──────►  window.api  ────► message handlers
 renderer/view-model.js ◄─────  "refresh"  ◄───── toggleWindow
                                                    │ creates and connects
                                                    ▼
   src/clipboard-watcher.js   src/screenshot-watcher.js   src/change-counter.js
               │                         │                 (osascript helper)
               └──────────► src/history.js ◄── src/image.js makes the decoder
                                  │
                      history.json and images/
```

- **Entry point:** `main.js` (`start`, line 154).
- **Connecting the parts:** `src/` modules export factory functions such as `createHistory`. `main.js` creates them and passes them to each other.
- **Not present:** HTTP endpoints, databases or tables. The only classes are three stand-ins in `test/helpers/electron-stub.js`. No interfaces, inheritance or implementations were found.
- **Dependencies:** Electron and electron-builder (both development dependencies), Node built-ins, and the Mac tools `osascript`, `defaults` and `xattr`.

## 2. Graph schema

Every item has the label `CodeMap` plus one label below. `id` is unique (constraint `codemap_id`) and has the form `clipboard-history::<path>::<qualified name>` for code.

| Label | Meaning | Main properties |
|---|---|---|
| `Repository`, `Package`, `Directory`, `File` | Containers | `name`, `path`, `language`, `lines`, `category` |
| `Module` | One JavaScript file's code | `path`, `description`, `category` |
| `Function`, `Method`, `Class` | Code | `qualifiedName`, `path`, `line`, `endLine`, `parameters`, `async`, `visibility`, `description`, `category` |
| `ApiEndpoint` | Message between popup and main process (not a web address) | `name`, `direction`, `style` |
| `DataStore` | Saved files, folders and the system clipboard | `name`, `kind` |
| `ExternalDependency` | Package, Node built-in or Mac tool | `name`, `kind`, `version` |

`category` is `app` or `test` for code, and `app`, `test`, `docs` or `config` for files. `description` comes only from source comments, apart from `DataStore` and `Package` items. JavaScript declares no types, so there is no return type.

| Relationship | Direction | Extra properties |
|---|---|---|
| `CONTAINS` | parent → child | |
| `IMPORTS` | module or page → what it loads | |
| `DEPENDS_ON` | dependent → dependency | `scope` |
| `CALLS` | caller → callee (including messages) | `via`, `note` |
| `PASSES_AS_CALLBACK` | function → function it hands over to run later | |
| `EXPOSES` | module or factory → what it makes available | `member` |
| `HANDLED_BY` | message → the code that handles it | |
| `INJECTS` | thing handed in → part that receives it | `param` |
| `ACCESSES` | code → data store | `mode` (`read`, `write`, `read-write`) |

Every relationship has `evidence` (usually `file:line`) and `method`: `parsed` (found by the parser) or `checked-by-hand`. `EXTENDS` and `IMPLEMENTS` are absent because none exist.

## 3. Counts

**286 items**

| Label | App | Test | Total |
|---|---|---|---|
| Function | 74 | 32 | 106 |
| Method | 25 | 71 | 96 |
| Module | 9 | 8 | 17 |
| Class | 0 | 3 | 3 |
| File | 11 | 8 | 27 (with 4 docs, 4 config) |
| ExternalDependency | | | 14 |
| Directory | | | 9 |
| ApiEndpoint | | | 7 |
| DataStore | | | 5 |
| Package | | | 1 |
| Repository | | | 1 |

**669 relationships:** `CONTAINS` 276, `CALLS` 198, `IMPORTS` 61, `EXPOSES` 52, `DEPENDS_ON` 25, `PASSES_AS_CALLBACK` 21, `ACCESSES` 19, `INJECTS` 10, `HANDLED_BY` 7. Of these, 573 are parsed and 96 were added by hand.

## 4. Module dependencies (app code)

| Module | Depends on | Outside imports |
|---|---|---|
| `main.js` | `preload.js`, `history`, `clipboard-watcher`, `screenshot-watcher`, `change-counter`, `image` | `electron`, `path`, `fs` |
| `preload.js` | | `electron` |
| `renderer/renderer.js` | `view-model`, `preload` (both through `window`, not `require`) | |
| `renderer/view-model.js` | | |
| `src/history.js` | | `fs`, `path`, `crypto` |
| `src/clipboard-watcher.js` | | `crypto` |
| `src/screenshot-watcher.js` | `history` (for the size limit) | `fs`, `path`, `child_process` |
| `src/change-counter.js` | | `child_process` |
| `src/image.js` | | |

## 5. Main flows

**Start** (`main.js` `start`): load the history → create the decoder, change counter and clipboard watcher → create the window and menu bar icon → register Cmd+Shift+H → start watching the clipboard and screenshots.

**Something is copied:** `tick` → `checkOnce` (skips if the change number is the same, and skips copies marked secret) → `record` → `addText` or `addImage` → `add` or `touch` → `save`.

**A screenshot is taken:** `scan` → `consider` → `take` → `addImage` → `add` or `touch` → `save`.

**The popup opens:** `toggleWindow` → message `refresh` → `refresh` → `getHistory` → message `get-history` → `viewItems`.

**An item is chosen:** `copy` → `copyItem` → message `copy-item` → handler → `writeAndRemember` and `putOnClipboard` → `touch` → `save`.

**Pin or delete:** `togglePin` or `remove` in the popup → message `toggle-pin` or `delete-item` → `togglePin` or `remove` in `history` → `save`.

| Data | Written by | Read by |
|---|---|---|
| `history.json` | `save`, `load` (file permissions), `setAside` | `load` |
| `images/` | `addImage`, `deleteFiles`, `removeUnusedImages`, `setAside` | `dataUrl`, `putOnClipboard`, `usable`, `removeUnusedImages` |
| System clipboard | `putOnClipboard` | `isSecret`, `readPng`, `readContent`, change-counter helper |
| Screenshot folder | never | `start`, `scan`, `take` |

## 6. Queries

Run these in Neo4j Browser.

Module dependency picture:
```cypher
MATCH p = (:Module:CodeMap {category:'app'})-[:DEPENDS_ON]->(:Module) RETURN p
```

Who calls a function directly (change the `id`):
```cypher
MATCH (c)-[r:CALLS|PASSES_AS_CALLBACK]->(f:CodeMap {id:'clipboard-history::src/history.js::createHistory.save'})
RETURN c.name, type(r), r.evidence
```

What could be affected by changing it:
```cypher
MATCH (c:CodeMap {category:'app'})-[:CALLS|HANDLED_BY|PASSES_AS_CALLBACK*1..10]->(f:CodeMap {id:'clipboard-history::src/history.js::createHistory.save'})
RETURN DISTINCT c.path, c.name ORDER BY c.path, c.name
```

The path from a copy to the saved file:
```cypher
MATCH p = (:CodeMap {id:'clipboard-history::src/clipboard-watcher.js::createClipboardWatcher.tick'})
  -[:CALLS*1..6]->(:CodeMap {id:'clipboard-history::src/history.js::createHistory.save'})
RETURN p
```

Popup messages and their handlers:
```cypher
MATCH (s)-[:CALLS {via:'ipc'}]->(c:ApiEndpoint)-[:HANDLED_BY]->(h)
RETURN c.name, c.direction, s.name AS sentBy, h.name, h.path, h.line
```

What touches saved data:
```cypher
MATCH (a)-[r:ACCESSES]->(d:DataStore) RETURN d.name, r.mode, a.name, r.evidence ORDER BY d.name
```

What is handed to each part:
```cypher
MATCH (a)-[r:INJECTS]->(b) RETURN b.name AS receiver, r.param, a.name AS given, r.evidence
```

Links to double-check after editing code:
```cypher
MATCH (a:CodeMap)-[r {method:'checked-by-hand'}]->(b) RETURN a.name, type(r), b.name, r.evidence
```

## 7. Limitations

- **Static analysis only.** Nothing was run, so the map shows what the code can do, not what happened.
- **Hand-added links** that cite a line were checked for the expected text on that line. That does not prove the interpretation.
- **Anonymous callbacks** are mostly credited to the named function or module around them.
- **Not mapped:** individual calls into Electron, Node or the web page; event wiring such as DOM listeners, beyond named callbacks; variables and constants; CSS rules; the contents of documents.
- **Tests** have parsed links only, so some are missing. Do not read a missing test link as missing test coverage.
- **Repeated links** between the same two items are one relationship with several `evidence` entries.
- **No automatic updates.** The extraction scripts were temporary and are not part of the repository. Updating the map needs a new extraction; adding to it alone would leave removed code in the graph.

## Validation results

286 items with 286 distinct IDs; no duplicate relationships; no unconnected items; no relationship without evidence; every JavaScript file has a module. Fingerprints (MD5 checksums) of every label and relationship type matched the extracted data.
