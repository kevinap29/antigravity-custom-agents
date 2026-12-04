# Architecture Notes
- **Primary Backend Stack:** C# / .NET 6–11 (CQRS, Vertical Slice, DDD, EF Core/LINQ, SQLite WAL / SQL Server) & legacy .NET Framework / ASP.NET WebForms.
- **Primary Frontend & Mobile Stack:** TypeScript, SvelteKit, Tailwind CSS, .NET MAUI Hybrid Blazor.
- **Central Memory:** Hosted on Ubuntu VPS (`<VPS_IP>`) Qdrant native binary (`<QDRANT_URL>`, e.g., `http://127.0.0.1:6333` via SSH tunnel or HTTPS port 443, collection `agent_hub_memory`). Embeddings run locally via `fastembed` (`BAAI/bge-small-en-v1.5`).
- **Staleness Policy:** Blueprint vectors store a structural `blueprint_fingerprint` (manifest + directory digest) with `git_tree_hash` fallback; by default `memory_search` (`include_stale_blueprints=True`) returns hits flagged with `stale: true/false` (and `stale_reason` when stale), while setting `include_stale_blueprints=False` filters out stale blueprints.
