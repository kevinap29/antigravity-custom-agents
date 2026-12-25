import importlib.util
import json
import re
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parent.parent
MCP_DIR = REPO_ROOT / "mcp"


def _ensure_mcp_dependency_stubs() -> None:
    """Install minimal module stubs when fastembed/fastmcp/qdrant_client are absent in CI."""
    if importlib.util.find_spec("fastembed") is None and "fastembed" not in sys.modules:
        fastembed_mod = types.ModuleType("fastembed")

        class _StubTextEmbedding:
            def __init__(self, model_name: str = "") -> None:
                self.model_name = model_name

            def embed(self, texts):
                return [[0.0] * 384 for _ in texts]

        fastembed_mod.TextEmbedding = _StubTextEmbedding
        sys.modules["fastembed"] = fastembed_mod

    if importlib.util.find_spec("fastmcp") is None and "fastmcp" not in sys.modules:
        fastmcp_mod = types.ModuleType("fastmcp")

        class _StubFastMCP:
            def __init__(self, name: str = "") -> None:
                self.name = name

            def tool(self, fn=None, **_kwargs):
                if fn is not None:
                    return fn
                return lambda f: f

            def run(self) -> None:
                return None

        fastmcp_mod.FastMCP = _StubFastMCP
        sys.modules["fastmcp"] = fastmcp_mod

    if importlib.util.find_spec("qdrant_client") is None and "qdrant_client" not in sys.modules:
        qdrant_mod = types.ModuleType("qdrant_client")
        models_mod = types.ModuleType("qdrant_client.models")

        class _StubQdrantClient:
            def __init__(self, *args, **kwargs) -> None:
                pass

        class _StubDataClass:
            def __init__(self, *args, **kwargs) -> None:
                for k, v in kwargs.items():
                    setattr(self, k, v)

        class _StubDistance:
            COSINE = "Cosine"

        class _StubPayloadSchemaType:
            KEYWORD = "keyword"

        qdrant_mod.QdrantClient = _StubQdrantClient
        qdrant_mod.models = models_mod

        models_mod.Distance = _StubDistance
        models_mod.PayloadSchemaType = _StubPayloadSchemaType
        models_mod.FieldCondition = _StubDataClass
        models_mod.Filter = _StubDataClass
        models_mod.MatchAny = _StubDataClass
        models_mod.MatchValue = _StubDataClass
        models_mod.PointStruct = _StubDataClass
        models_mod.VectorParams = _StubDataClass

        sys.modules["qdrant_client"] = qdrant_mod
        sys.modules["qdrant_client.models"] = models_mod


_ensure_mcp_dependency_stubs()
if str(MCP_DIR) not in sys.path:
    sys.path.insert(0, str(MCP_DIR))

import central_memory_mcp  # noqa: E402


def _unwrap_tool(func_or_tool):
    """Return underlying Python callable whether or not FastMCP wrapped it."""
    return getattr(func_or_tool, "fn", func_or_tool)


class CentralMemoryMcpTests(unittest.TestCase):
    def test_require_writer_allows_expected_roles(self) -> None:
        for role in ("antigravity", "hermes"):
            with self.subTest(role=role):
                with mock.patch.object(central_memory_mcp, "AGENT_ROLE", role):
                    central_memory_mcp._require_writer()

    def test_require_writer_denies_untrusted_roles(self) -> None:
        for role in ("readonly", "guest", ""):
            with self.subTest(role=role):
                with mock.patch.object(central_memory_mcp, "AGENT_ROLE", role):
                    with self.assertRaises(PermissionError):
                        central_memory_mcp._require_writer()

    def test_default_agent_role_is_readonly_and_git_repo_path_is_validated(self) -> None:
        source_text = (MCP_DIR / "central_memory_mcp.py").read_text(encoding="utf-8")
        self.assertIn('os.environ.get("AGENT_ROLE", "readonly")', source_text)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            regular_file = tmp_path / "not-a-dir.txt"
            regular_file.write_text("hi", encoding="utf-8")
            missing_dir = tmp_path / "does-not-exist"

            with mock.patch.object(central_memory_mcp.subprocess, "run") as run_mock:
                for bad_path in ("", "   ", "-C", "--upload-pack=evil", "a\x00b", str(regular_file), str(missing_dir)):
                    with self.subTest(bad_path=bad_path):
                        self.assertIsNone(central_memory_mcp._resolve_git_repo_dir(bad_path))
                        self.assertIsNone(central_memory_mcp._git_tree_hash(bad_path))
                        self.assertIsNone(central_memory_mcp._blueprint_fingerprint(bad_path))
                run_mock.assert_not_called()

            self.assertEqual(
                central_memory_mcp._resolve_git_repo_dir(str(tmp_path)),
                str(tmp_path.resolve()),
            )

    def test_memory_get_rules_scopes_and_missing_files(self) -> None:
        get_rules = _unwrap_tool(central_memory_mcp.memory_get_rules)

        with tempfile.TemporaryDirectory() as tmp:
            hub_dir = Path(tmp)
            mem_dir = hub_dir / "memory"
            mem_dir.mkdir(parents=True, exist_ok=True)
            (mem_dir / "GLOBAL_RULES.md").write_text("# Global\nrule-1", encoding="utf-8")
            (mem_dir / "ARCHITECTURE_NOTES.md").write_text("# Arch\nnote-1", encoding="utf-8")

            with (
                mock.patch.object(central_memory_mcp, "HUB_DIR", hub_dir),
                mock.patch.object(central_memory_mcp, "MEMORY_DIR", mem_dir),
                mock.patch.object(central_memory_mcp, "AGENT_ROLE", "antigravity"),
            ):
                res_global = get_rules("global")
                self.assertEqual(res_global["role"], "antigravity")
                self.assertEqual(res_global["rules"], {"global": "# Global\nrule-1"})

                res_arch = get_rules("architecture")
                self.assertEqual(res_arch["rules"], {"architecture": "# Arch\nnote-1"})

                res_all = get_rules("all")
                self.assertEqual(
                    res_all["rules"],
                    {
                        "global": "# Global\nrule-1",
                        "architecture": "# Arch\nnote-1",
                    },
                )

                # Missing file returns empty string gracefully
                (mem_dir / "ARCHITECTURE_NOTES.md").unlink()
                res_missing = get_rules("all")
                self.assertEqual(res_missing["rules"]["global"], "# Global\nrule-1")
                self.assertEqual(res_missing["rules"]["architecture"], "")

    def test_memory_get_rules_prefers_engineering_rules_over_global_rules(self) -> None:
        get_rules = _unwrap_tool(central_memory_mcp.memory_get_rules)

        with tempfile.TemporaryDirectory() as tmp:
            hub_dir = Path(tmp)
            mem_dir = hub_dir / "memory"
            rules_dir = hub_dir / "config" / "plugins" / "antigravity-sdlc" / "rules"
            mem_dir.mkdir(parents=True, exist_ok=True)
            rules_dir.mkdir(parents=True, exist_ok=True)

            (mem_dir / "GLOBAL_RULES.md").write_text("# Stub\nfallback-rule", encoding="utf-8")
            eng_file = rules_dir / "ENGINEERING_RULES.md"
            eng_file.write_text("# Canonical\nprimary-rule", encoding="utf-8")

            with (
                mock.patch.object(central_memory_mcp, "HUB_DIR", hub_dir),
                mock.patch.object(central_memory_mcp, "MEMORY_DIR", mem_dir),
                mock.patch.object(central_memory_mcp, "AGENT_ROLE", "antigravity"),
            ):
                res_primary = get_rules("global")
                self.assertEqual(res_primary["rules"], {"global": "# Canonical\nprimary-rule"})

                # Empty canonical file falls back to GLOBAL_RULES.md
                eng_file.write_text("   \n", encoding="utf-8")
                res_empty_fallback = get_rules("global")
                self.assertEqual(res_empty_fallback["rules"], {"global": "# Stub\nfallback-rule"})

                # Absent canonical file falls back to GLOBAL_RULES.md
                eng_file.unlink()
                res_missing_fallback = get_rules("global")
                self.assertEqual(res_missing_fallback["rules"], {"global": "# Stub\nfallback-rule"})

    def test_blueprint_fingerprint_ignores_non_structural_edits_and_detects_manifest_or_dir_changes(
        self,
    ) -> None:
        base_tree = "\n".join(
            [
                "100644 blob aaa111\tREADME.md",
                "100644 blob bbb111\tpackage.json",
                "100644 blob ccc111\tsrc/app.ts",
                "100644 blob ddd111\tsrc/api/routes/users.ts",
                "100644 blob eee111\tsrc/Api/Api.csproj",
            ]
        )
        non_structural_edit = "\n".join(
            [
                "100644 blob aaa999\tREADME.md",
                "100644 blob bbb111\tpackage.json",
                "100644 blob ccc999\tsrc/app.ts",
                "100644 blob ddd111\tsrc/api/routes/users.ts",
                "100644 blob fff222\tsrc/api/routes/orders.ts",
                "100644 blob eee111\tsrc/Api/Api.csproj",
            ]
        )
        manifest_package_edit = base_tree.replace("bbb111\tpackage.json", "bbb999\tpackage.json")
        manifest_csproj_edit = base_tree.replace("eee111\tsrc/Api/Api.csproj", "eee999\tsrc/Api/Api.csproj")
        new_depth2_dir = base_tree + "\n100644 blob ggg111\tsrc/billing/service.ts"
        new_depth1_dir = base_tree + "\n100644 blob hhh111\tdocs/guide.md"

        with tempfile.TemporaryDirectory() as tmp:
            repo_dir = str(Path(tmp).resolve())

            def _fp_for(stdout: str) -> str | None:
                completed = types.SimpleNamespace(returncode=0, stdout=stdout)
                with mock.patch.object(central_memory_mcp.subprocess, "run", return_value=completed):
                    return central_memory_mcp._blueprint_fingerprint(repo_dir)

            fp_base = _fp_for(base_tree)
            self.assertIsNotNone(fp_base)
            self.assertTrue(fp_base.startswith("struct:"))
            self.assertEqual(len(fp_base), len("struct:") + 16)

            self.assertEqual(_fp_for(non_structural_edit), fp_base)
            self.assertNotEqual(_fp_for(manifest_package_edit), fp_base)
            self.assertNotEqual(_fp_for(manifest_csproj_edit), fp_base)
            self.assertNotEqual(_fp_for(new_depth2_dir), fp_base)
            self.assertNotEqual(_fp_for(new_depth1_dir), fp_base)

    def test_blueprint_fingerprint_subdir_scoping_and_error_handling(self) -> None:
        self.assertIsNone(central_memory_mcp._blueprint_fingerprint(""))

        with tempfile.TemporaryDirectory() as tmp:
            repo_dir = Path(tmp).resolve()
            sub_dir = repo_dir / "services" / "api"
            sub_dir.mkdir(parents=True, exist_ok=True)
            resolved_repo = str(repo_dir)

            fail_res = types.SimpleNamespace(returncode=128, stdout="")
            with mock.patch.object(central_memory_mcp.subprocess, "run", return_value=fail_res):
                self.assertIsNone(central_memory_mcp._blueprint_fingerprint(resolved_repo))

            # Nonexistent subdir returns empty ls-tree stdout with exit 0 -> must return None
            empty_res = types.SimpleNamespace(returncode=0, stdout="   \n")
            with mock.patch.object(central_memory_mcp.subprocess, "run", return_value=empty_res):
                self.assertIsNone(central_memory_mcp._blueprint_fingerprint(resolved_repo, subdir="missing/dir"))

            scoped_stdout = "\n".join(
                [
                    "100644 blob 111aaa\tservices/api/package.json",
                    "100644 blob 222bbb\tservices/api/src/routes/health.ts",
                ]
            )
            ok_res = types.SimpleNamespace(returncode=0, stdout=scoped_stdout)
            for variant in ("services/api/", r"services\api", "./services/api", r".\services\api\\"):
                with self.subTest(subdir=variant):
                    with mock.patch.object(
                        central_memory_mcp.subprocess, "run", return_value=ok_res
                    ) as run_mock:
                        fp_scoped = central_memory_mcp._blueprint_fingerprint(resolved_repo, subdir=variant)

                    self.assertEqual(
                        run_mock.call_args.args[0],
                        [
                            "git",
                            "--no-pager",
                            "-c",
                            "core.fsmonitor=false",
                            "-C",
                            resolved_repo,
                            "ls-tree",
                            "-r",
                            "HEAD",
                            "--",
                            "services/api",
                        ],
                    )
                    self.assertEqual(run_mock.call_args.kwargs.get("encoding"), "utf-8")
                    self.assertEqual(run_mock.call_args.kwargs.get("errors"), "replace")

            # Unscoped equivalent inside services/api should produce the exact same fingerprint
            root_stdout = "\n".join(
                [
                    "100644 blob 111aaa\tpackage.json",
                    "100644 blob 222bbb\tsrc/routes/health.ts",
                ]
            )
            ok_root_res = types.SimpleNamespace(returncode=0, stdout=root_stdout)
            with mock.patch.object(central_memory_mcp.subprocess, "run", return_value=ok_root_res):
                fp_root = central_memory_mcp._blueprint_fingerprint(str(sub_dir), subdir=".")

            self.assertEqual(fp_scoped, fp_root)

    def test_memory_search_flags_stale_blueprints_by_default_and_discards_when_disabled(self) -> None:
        search_fn = _unwrap_tool(central_memory_mcp.memory_search)

        stale_blueprint = types.SimpleNamespace(
            id="bp-stale",
            score=0.95,
            payload={
                "document": "Old blueprint",
                "category": "blueprint",
                "git_tree_hash": "tree-old",
                "blueprint_fingerprint": "struct:old0000000000000",
            },
        )
        fresh_blueprint = types.SimpleNamespace(
            id="bp-fresh",
            score=0.91,
            payload={
                "document": "Fresh blueprint",
                "category": "blueprint",
                "git_tree_hash": "tree-old",
                "blueprint_fingerprint": "struct:curr000000000000",
            },
        )
        decision_hit = types.SimpleNamespace(
            id="dec-1",
            score=0.88,
            payload={
                "document": "Keep architectural decision",
                "category": "decision",
                "git_tree_hash": "tree-old",
            },
        )
        pattern_hit = types.SimpleNamespace(
            id="pat-1",
            score=0.85,
            payload={
                "document": "Global pattern",
                "category": "pattern",
                "git_tree_hash": None,
            },
        )

        mock_client = mock.MagicMock()
        mock_client.collection_exists.return_value = True
        mock_client.query_points.return_value = types.SimpleNamespace(
            points=[stale_blueprint, fresh_blueprint, decision_hit, pattern_hit]
        )

        with mock.patch.object(central_memory_mcp, "_qdrant", return_value=mock_client), mock.patch.object(
            central_memory_mcp, "_embed", return_value=[0.1] * 384
        ), mock.patch.object(
            central_memory_mcp, "_git_tree_hash", return_value="tree-current"
        ), mock.patch.object(
            central_memory_mcp, "_blueprint_fingerprint", return_value="struct:curr000000000000"
        ):
            # Default: include_stale_blueprints=True returns stale blueprint flagged
            res_default = search_fn(query="dropdown architecture", repo_path="/repo")
            # Opt-out: include_stale_blueprints=False discards stale blueprints
            res_filtered = search_fn(
                query="dropdown architecture",
                repo_path="/repo",
                include_stale_blueprints=False,
            )

        self.assertEqual(res_default["git_tree_hash"], "tree-current")
        self.assertEqual(res_default["blueprint_fingerprint"], "struct:curr000000000000")
        self.assertEqual(
            [hit["id"] for hit in res_default["hits"]],
            ["bp-stale", "bp-fresh", "dec-1", "pat-1"],
        )
        self.assertTrue(res_default["hits"][0]["stale"])
        self.assertEqual(res_default["hits"][0]["stale_reason"], "structural_change")
        self.assertFalse(res_default["hits"][1]["stale"])
        self.assertNotIn("stale_reason", res_default["hits"][1])
        self.assertFalse(res_default["hits"][2]["stale"])
        self.assertFalse(res_default["hits"][3]["stale"])

        self.assertEqual(
            [hit["id"] for hit in res_filtered["hits"]],
            ["bp-fresh", "dec-1", "pat-1"],
        )
        self.assertEqual(res_filtered["hits"][0]["document"], "Fresh blueprint")
        self.assertNotIn("document", res_filtered["hits"][0]["metadata"])

    def test_memory_search_legacy_blueprint_fallback_to_git_tree_hash(self) -> None:
        search_fn = _unwrap_tool(central_memory_mcp.memory_search)

        legacy_stale = types.SimpleNamespace(
            id="bp-legacy-stale",
            score=0.93,
            payload={
                "document": "Legacy blueprint",
                "category": "blueprint",
                "git_tree_hash": "tree-old",
            },
        )
        legacy_fresh = types.SimpleNamespace(
            id="bp-legacy-fresh",
            score=0.90,
            payload={
                "document": "Legacy fresh blueprint",
                "category": "blueprint",
                "git_tree_hash": "tree-current",
            },
        )

        mock_client = mock.MagicMock()
        mock_client.collection_exists.return_value = True
        mock_client.query_points.return_value = types.SimpleNamespace(
            points=[legacy_stale, legacy_fresh]
        )

        with mock.patch.object(central_memory_mcp, "_qdrant", return_value=mock_client), mock.patch.object(
            central_memory_mcp, "_embed", return_value=[0.1] * 384
        ), mock.patch.object(
            central_memory_mcp, "_git_tree_hash", return_value="tree-current"
        ), mock.patch.object(
            central_memory_mcp, "_blueprint_fingerprint", return_value="struct:curr000000000000"
        ):
            res_default = search_fn(query="legacy", repo_path="/repo")
            res_filtered = search_fn(
                query="legacy", repo_path="/repo", include_stale_blueprints=False
            )

        self.assertTrue(res_default["hits"][0]["stale"])
        self.assertEqual(res_default["hits"][0]["stale_reason"], "git_tree_mismatch")
        self.assertFalse(res_default["hits"][1]["stale"])
        self.assertEqual([hit["id"] for hit in res_filtered["hits"]], ["bp-legacy-fresh"])

    def test_ensure_collection_creates_category_and_repo_name_indexes(self) -> None:
        mock_client = mock.MagicMock()
        mock_client.collection_exists.return_value = False

        central_memory_mcp._ensure_collection(mock_client)

        mock_client.create_collection.assert_called_once()
        indexed_fields = [
            (call.kwargs["field_name"], call.kwargs["field_schema"])
            for call in mock_client.create_payload_index.call_args_list
        ]
        self.assertEqual(
            indexed_fields,
            [
                ("category", central_memory_mcp.PayloadSchemaType.KEYWORD),
                ("repo_name", central_memory_mcp.PayloadSchemaType.KEYWORD),
            ],
        )

    def test_memory_search_repo_name_filtering_variants(self) -> None:
        search_fn = _unwrap_tool(central_memory_mcp.memory_search)

        def _run_search(**kwargs):
            mock_client = mock.MagicMock()
            mock_client.collection_exists.return_value = True
            mock_client.query_points.return_value = types.SimpleNamespace(points=[])
            with mock.patch.object(
                central_memory_mcp, "_qdrant", return_value=mock_client
            ), mock.patch.object(
                central_memory_mcp, "_embed", return_value=[0.1] * 384
            ):
                search_fn(query="auth pattern", **kwargs)
            return mock_client.query_points.call_args.kwargs["query_filter"]

        # repo_name with default include_global=True -> MatchAny(["billing-api", "global"])
        flt_with_global = _run_search(repo_name="billing-api")
        self.assertIsNotNone(flt_with_global)
        self.assertEqual(len(flt_with_global.must), 1)
        cond_with_global = flt_with_global.must[0]
        self.assertEqual(cond_with_global.key, "repo_name")
        self.assertIsInstance(cond_with_global.match, central_memory_mcp.MatchAny)
        self.assertEqual(cond_with_global.match.any, ["billing-api", "global"])

        # repo_name with include_global=False -> MatchValue("billing-api")
        flt_repo_only = _run_search(repo_name="billing-api", include_global=False)
        self.assertIsNotNone(flt_repo_only)
        self.assertEqual(len(flt_repo_only.must), 1)
        cond_repo_only = flt_repo_only.must[0]
        self.assertEqual(cond_repo_only.key, "repo_name")
        self.assertIsInstance(cond_repo_only.match, central_memory_mcp.MatchValue)
        self.assertEqual(cond_repo_only.match.value, "billing-api")

        # repo_name="global" with include_global=True -> MatchValue("global")
        flt_global_only = _run_search(repo_name="global", include_global=True)
        self.assertIsNotNone(flt_global_only)
        self.assertEqual(flt_global_only.must[0].key, "repo_name")
        self.assertIsInstance(flt_global_only.must[0].match, central_memory_mcp.MatchValue)
        self.assertEqual(flt_global_only.must[0].match.value, "global")

        # Empty repo_name -> no repo_name filter (query_filter is None when category="any")
        flt_empty = _run_search(repo_name="")
        self.assertIsNone(flt_empty)

    def test_memory_search_overfetches_when_excluding_stale_blueprints(self) -> None:
        search_fn = _unwrap_tool(central_memory_mcp.memory_search)

        stale_points = [
            types.SimpleNamespace(
                id=f"bp-stale-{i}",
                score=0.99 - i * 0.01,
                payload={
                    "document": f"Stale blueprint {i}",
                    "category": "blueprint",
                    "blueprint_fingerprint": "struct:old0000000000000",
                    "git_tree_hash": "tree-old",
                },
            )
            for i in range(5)
        ]
        valid_points = [
            types.SimpleNamespace(
                id="dec-valid",
                score=0.85,
                payload={
                    "document": "Valid decision",
                    "category": "decision",
                    "git_tree_hash": "tree-old",
                },
            ),
            types.SimpleNamespace(
                id="pat-valid",
                score=0.82,
                payload={
                    "document": "Valid pattern",
                    "category": "pattern",
                    "git_tree_hash": None,
                },
            ),
            types.SimpleNamespace(
                id="pat-extra",
                score=0.80,
                payload={
                    "document": "Extra pattern beyond limit",
                    "category": "pattern",
                    "git_tree_hash": None,
                },
            ),
        ]

        mock_client = mock.MagicMock()
        mock_client.collection_exists.return_value = True
        mock_client.query_points.return_value = types.SimpleNamespace(
            points=stale_points + valid_points
        )

        with mock.patch.object(central_memory_mcp, "_qdrant", return_value=mock_client), mock.patch.object(
            central_memory_mcp, "_embed", return_value=[0.1] * 384
        ), mock.patch.object(
            central_memory_mcp, "_git_tree_hash", return_value="tree-current"
        ), mock.patch.object(
            central_memory_mcp, "_blueprint_fingerprint", return_value="struct:curr000000000000"
        ):
            result = search_fn(
                query="architecture",
                repo_path="/repo",
                limit=2,
                include_stale_blueprints=False,
            )

        self.assertEqual(mock_client.query_points.call_args.kwargs["limit"], 15)
        self.assertEqual([hit["id"] for hit in result["hits"]], ["dec-valid", "pat-valid"])

    def test_memory_store_deterministic_doc_ids_and_blueprint_fingerprint(self) -> None:
        store_fn = _unwrap_tool(central_memory_mcp.memory_store)

        mock_client = mock.MagicMock()
        mock_client.collection_exists.return_value = True

        with mock.patch.object(central_memory_mcp, "AGENT_ROLE", "antigravity"), mock.patch.object(
            central_memory_mcp, "_qdrant", return_value=mock_client
        ), mock.patch.object(
            central_memory_mcp, "_embed", return_value=[0.1] * 384
        ), mock.patch.object(
            central_memory_mcp, "_git_tree_hash", return_value="tree-abc"
        ), mock.patch.object(
            central_memory_mcp, "_blueprint_fingerprint", return_value="struct:1234567890abcdef"
        ):
            # 1. Blueprint without topic_key overwrites cleanly for same (repo_name, subdir)
            bp_v1 = store_fn(
                content="Blueprint v1",
                category="blueprint",
                repo_name="billing-api",
                repo_path="/repo",
                subdir="src",
            )
            bp_v2 = store_fn(
                content="Blueprint v2 with updated layout",
                category="blueprint",
                repo_name="billing-api",
                repo_path="/repo",
                subdir="src",
            )
            self.assertEqual(bp_v1["id"], bp_v2["id"])
            self.assertIsNone(bp_v1["metadata"]["topic_key"])
            self.assertEqual(bp_v1["metadata"]["blueprint_fingerprint"], "struct:1234567890abcdef")

            # 2. Decision WITH topic_key overwrites cleanly for same (repo_name, subdir, topic_key)
            dec_key_v1 = store_fn(
                content="Use JWT v1",
                category="decision",
                repo_name="billing-api",
                subdir=".",
                topic_key="auth-flow",
            )
            dec_key_v2 = store_fn(
                content="Use JWT v2 with refresh rotation",
                category="decision",
                repo_name="billing-api",
                subdir=".",
                topic_key=" auth-flow ",
            )
            self.assertEqual(dec_key_v1["id"], dec_key_v2["id"])
            self.assertEqual(dec_key_v2["metadata"]["topic_key"], "auth-flow")
            self.assertIsNone(dec_key_v1["metadata"]["blueprint_fingerprint"])

            # 3. Decision WITHOUT topic_key keeps distinct doc_ids for different content
            dec_a = store_fn(
                content="Decision alpha",
                category="decision",
                repo_name="billing-api",
                subdir=".",
            )
            dec_b = store_fn(
                content="Decision beta",
                category="decision",
                repo_name="billing-api",
                subdir=".",
            )
            self.assertNotEqual(dec_a["id"], dec_b["id"])
            self.assertIsNone(dec_a["metadata"]["topic_key"])


class RuleConsistencyTests(unittest.TestCase):
    def test_engineering_rules_is_single_source_of_truth(self) -> None:
        global_rules_path = REPO_ROOT / "memory" / "GLOBAL_RULES.md"
        eng_rules_path = REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "ENGINEERING_RULES.md"
        ui_standards_path = REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "UI_STANDARDS.md"
        ratio_profiles_path = REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "RATIO_PROFILES.md"
        arch_notes_path = REPO_ROOT / "memory" / "ARCHITECTURE_NOTES.md"

        self.assertTrue(ui_standards_path.is_file(), "UI_STANDARDS.md must exist")
        self.assertTrue(ratio_profiles_path.is_file(), "RATIO_PROFILES.md must exist")

        global_text = global_rules_path.read_text(encoding="utf-8")
        eng_text = eng_rules_path.read_text(encoding="utf-8")
        ui_text = ui_standards_path.read_text(encoding="utf-8")
        ratio_text = ratio_profiles_path.read_text(encoding="utf-8")
        arch_text = arch_notes_path.read_text(encoding="utf-8")

        eng_lower = eng_text.lower()
        self.assertIn("Testing & Safety", eng_text)
        self.assertIn("db-first", eng_lower)
        self.assertIn("LINQ/EF", eng_text)
        self.assertIn("git commit", eng_lower)
        self.assertIn("git clean -fd", eng_lower)
        # ENGINEERING_RULES.md must not carry UI dropdown thresholds (moved to UI_STANDARDS.md)
        self.assertNotIn("> 15", eng_text)
        self.assertNotIn("dropdownPolicy", eng_text)

        # UI_STANDARDS.md is the SSOT for Pragmatic KISS dropdown tiers & third-party fallback
        ui_lower = ui_text.lower()
        self.assertIn("> 15", ui_text)
        self.assertTrue("8–15" in ui_text or "8-15" in ui_text)
        self.assertIn("<= 7", ui_text)
        self.assertIn("dropdownPolicy", ui_text)
        self.assertIn("debounced", ui_lower)
        self.assertIn("searchable", ui_lower)
        self.assertIn("third-party-relaxed", ui_text)
        self.assertIn("Third-Party UI Library Pragmatic Fallback", ui_text)

        # RATIO_PROFILES.md is the on-demand SSOT for delegation ratios & pushback rules
        self.assertIn("Direct (100-0)", ratio_text)
        self.assertIn("50-50", ratio_text)
        self.assertIn("30-70", ratio_text)
        self.assertIn("Ratio Sanity-Check", ratio_text)

        # frontend-mobile-patterns/SKILL.md must reference UI_STANDARDS.md with zero stale `> 7` drift
        fe_skill_text = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "skills" / "frontend-mobile-patterns" / "SKILL.md"
        ).read_text(encoding="utf-8")
        self.assertIn("UI_STANDARDS.md", fe_skill_text)
        self.assertNotIn("> 7", fe_skill_text)

        # memory/GLOBAL_RULES.md must be a concise pointer stub without duplicating thresholds
        self.assertIn("ENGINEERING_RULES.md", global_text)
        self.assertIn("UI_STANDARDS.md", global_text)
        self.assertIn("RATIO_PROFILES.md", global_text)
        self.assertNotIn("> 15", global_text)
        self.assertNotIn("8–15", global_text)
        self.assertNotIn("8-15", global_text)
        self.assertNotIn("<= 7", global_text)

        # memory/ARCHITECTURE_NOTES.md documents structural staleness policy
        self.assertIn("blueprint_fingerprint", arch_text)
        self.assertIn("stale", arch_text.lower())

    def test_qa_auditor_dropdown_thresholds(self) -> None:
        qa_path = REPO_ROOT / "agents" / "qa-auditor.md"
        qa_text = qa_path.read_text(encoding="utf-8")
        self.assertIn("[CRITICAL]", qa_text)
        self.assertIn("[WARNING]", qa_text)
        self.assertIn("UI_STANDARDS.md", qa_text)
        self.assertIn("dropdownPolicy", qa_text)

    def test_per_repo_opt_out_documented_in_rules_and_qa_auditor(self) -> None:
        eng_rules_text = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "ENGINEERING_RULES.md"
        ).read_text(encoding="utf-8")
        ui_standards_text = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "UI_STANDARDS.md"
        ).read_text(encoding="utf-8")
        qa_text = (REPO_ROOT / "agents" / "qa-auditor.md").read_text(encoding="utf-8")

        for token in (".antigravity-sdlc.json", "allowEfMigrations", "allowDirectDbCli"):
            with self.subTest(file="ENGINEERING_RULES.md", token=token):
                self.assertIn(token, eng_rules_text)

        for token in (".antigravity-sdlc.json", "dropdownPolicy"):
            with self.subTest(file="UI_STANDARDS.md", token=token):
                self.assertIn(token, ui_standards_text)

        for token in (".antigravity-sdlc.json", "allowEfMigrations", "dropdownPolicy"):
            with self.subTest(file="qa-auditor.md", token=token):
                self.assertIn(token, qa_text)

    def test_readme_docs_and_plugin_version_in_sync(self) -> None:
        plugin_json = json.loads(
            (REPO_ROOT / "plugins" / "antigravity-sdlc" / "plugin.json").read_text(encoding="utf-8")
        )
        plugin_version = plugin_json["version"]
        self.assertEqual(plugin_version, "2.5.0")

        for name in ("README.md", "README.id.md"):
            with self.subTest(file=name):
                text = (REPO_ROOT / name).read_text(encoding="utf-8")
                self.assertIn("3-Lane", text)
                self.assertNotIn("4-Lane", text)
                self.assertNotIn("5-Lane", text)
                self.assertIn(f"v{plugin_version}", text)

    def test_gemini_template_relocated_from_repo_root(self) -> None:
        self.assertFalse(
            (REPO_ROOT / "GEMINI.md").exists(),
            "Root GEMINI.md must be removed so Antigravity does not auto-load it as a workspace rule.",
        )
        self.assertTrue(
            (REPO_ROOT / "templates" / "GEMINI.md").is_file(),
            "templates/GEMINI.md must exist as the installer template source.",
        )

    def test_subagent_rule_deduplication_and_output_format_gate(self) -> None:
        for name in ("dotnet-backend.md", "db-engineer.md", "devops-release.md"):
            with self.subTest(agent=name):
                text = (REPO_ROOT / "agents" / name).read_text(encoding="utf-8")
                self.assertIn("ENGINEERING_RULES.md", text)
                self.assertNotIn("dropdown", text.lower())

        explorer_text = (REPO_ROOT / "agents" / "code-explorer.md").read_text(encoding="utf-8")
        self.assertNotIn("dropdown", explorer_text.lower())

        pr_fixer_text = (REPO_ROOT / "agents" / "pr-fixer.md").read_text(encoding="utf-8")
        self.assertIn("ENGINEERING_RULES.md", pr_fixer_text)
        self.assertIn("UI_STANDARDS.md", pr_fixer_text)
        self.assertNotIn("> 15", pr_fixer_text)
        self.assertNotIn("8–15", pr_fixer_text)
        self.assertNotIn("<= 7", pr_fixer_text)

        ui_proto_text = (REPO_ROOT / "agents" / "ui-prototyper.md").read_text(encoding="utf-8")
        self.assertIn("ENGINEERING_RULES.md", ui_proto_text)
        self.assertIn("UI_STANDARDS.md", ui_proto_text)
        self.assertNotIn("> 15", ui_proto_text)

        team_lead_path = REPO_ROOT / "agents" / "team-lead.md"
        self._assert_team_lead_size_budget(team_lead_path)
        team_lead_text = team_lead_path.read_text(encoding="utf-8")
        output_section = team_lead_text.split("# Mandatory Final Output Format", 1)[1]
        self.assertIn("`Lane 1 (Direct)`", output_section)
        self.assertIn("**skip** the 3 handover tables", output_section)
        self.assertIn("`Lane 2 (Small)` & `Lane 3 (Full SDLC)`", output_section)

    def _assert_team_lead_size_budget(self, team_lead_path: Path) -> None:
        raw_bytes = team_lead_path.read_bytes()
        self.assertNotIn(
            b"\r\n",
            raw_bytes,
            "team-lead.md must use LF line endings only (enforced by .gitattributes: `agents/*.md text eol=lf`)",
        )
        raw_size = len(raw_bytes)
        self.assertLessEqual(
            raw_size,
            10000,
            f"team-lead.md thin kernel must stay <= 10000 bytes (got {raw_size})",
        )
        crlf_projected_size = len(raw_bytes.replace(b"\n", b"\r\n"))
        self.assertLessEqual(
            crlf_projected_size,
            10000,
            f"team-lead.md CRLF-projected size must stay <= 10000 bytes for Windows checkout headroom (got {crlf_projected_size})",
        )

    @staticmethod
    def _parse_frontmatter(agent_path: Path) -> str:
        text = agent_path.read_text(encoding="utf-8")
        match = re.match(r"^---\r?\n(.*?)\r?\n---", text, flags=re.DOTALL)
        assert match is not None, f"Missing YAML frontmatter in {agent_path}"
        return match.group(1)

    def test_agent_frontmatter_names_match_filenames_and_count(self) -> None:
        agent_files = sorted((REPO_ROOT / "agents").glob("*.md"))
        self.assertEqual(len(agent_files), 11)

        for agent_file in agent_files:
            with self.subTest(agent=agent_file.name):
                fm = self._parse_frontmatter(agent_file)
                name_match = re.search(r"^name:\s*(.+?)\s*$", fm, flags=re.MULTILINE)
                self.assertIsNotNone(name_match, f"Missing 'name:' in {agent_file.name}")
                self.assertEqual(name_match.group(1), agent_file.stem)

    def test_team_lead_references_valid_subagents_and_gates(self) -> None:
        agent_files = sorted((REPO_ROOT / "agents").glob("*.md"))
        agent_stems = {p.stem for p in agent_files}
        subagent_stems = set()
        for agent_file in agent_files:
            fm = self._parse_frontmatter(agent_file)
            if re.search(r"^subagent:\s*true\s*$", fm, flags=re.MULTILINE):
                subagent_stems.add(agent_file.stem)

        team_lead_text = (REPO_ROOT / "agents" / "team-lead.md").read_text(encoding="utf-8")
        for subagent in sorted(subagent_stems):
            with self.subTest(subagent=subagent):
                self.assertIn(f"`{subagent}`", team_lead_text)

        legacy_names = (
            "sdlc-team-lead",
            "pr-review-fixer",
            "db-data-engineer",
            "dotnet-cqrs-dev",
            "dotnet-webforms-dev",
            "frontend-mobile-dev",
            "devops-git-ops",
            "qa-code-reviewer",
        )
        for legacy in legacy_names:
            with self.subTest(legacy=legacy):
                self.assertNotIn(legacy, team_lead_text)

        # Every backticked hyphenated agent-like reference in Delegation / Workflow must exist in agents/
        expected_subagents = {
            "code-explorer",
            "ui-prototyper",
            "db-engineer",
            "dotnet-backend",
            "webforms-legacy",
            "frontend-mobile",
            "fullstack-engineer",
            "devops-release",
            "qa-auditor",
        }
        self.assertTrue(expected_subagents.issubset(agent_stems))
        self.assertEqual(subagent_stems, expected_subagents)

        self.assertIn("30-70", team_lead_text)
        self.assertIn("50-50", team_lead_text)
        self.assertIn("Ratio Sanity-Check", team_lead_text)
        self.assertIn("RATIO_PROFILES.md", team_lead_text)
        self.assertIn("TEAM_LEAD_OPTIONAL_GATES.md", team_lead_text)
        for lane_token in ("Lane 1 (Direct)", "Lane 2 (Small)", "Lane 3 (Full SDLC)"):
            with self.subTest(lane=lane_token):
                self.assertIn(lane_token, team_lead_text)

    def test_code_explorer_is_strictly_read_only_and_graphify_aware(self) -> None:
        explorer_path = REPO_ROOT / "agents" / "code-explorer.md"
        fm = self._parse_frontmatter(explorer_path)
        text = explorer_path.read_text(encoding="utf-8")

        self.assertRegex(fm, r"(?m)^mainAgent:\s*false\s*$")
        self.assertRegex(fm, r"(?m)^subagent:\s*true\s*$")
        self.assertRegex(fm, r"(?m)^inheritMcp:\s*true\s*$")
        self.assertRegex(fm, r"(?m)^model:\s*flash\s*$")

        tools_match = re.search(r"(?ms)^tools:\s*\r?\n((?:\s+-\s+.+\r?\n?)+)", fm)
        self.assertIsNotNone(tools_match, "Missing tools list in code-explorer.md frontmatter")
        tools = re.findall(r"^\s+-\s+(\S+)", tools_match.group(1), flags=re.MULTILINE)
        self.assertEqual(tools, ["read_file", "run_command"])
        self.assertNotIn("write_file", tools)
        self.assertNotIn("edit_file", tools)

        self.assertIn("Graphify:", text)
        self.assertIn("NOT_FOUND", text)
        self.assertNotIn("MCP Fit:", text)
        self.assertIn("apply_edits", text)
        self.assertIn("run_checks", text)
        self.assertRegex(text, r"(?i)forbidden.*apply_edits")
        self.assertRegex(text, r"(?i)forbidden.*run_checks")

    def _parse_agent_tools(self, agent_name: str) -> list[str]:
        agent_path = REPO_ROOT / "agents" / agent_name
        fm = self._parse_frontmatter(agent_path)
        tools_match = re.search(r"(?ms)^tools:\s*\r?\n((?:\s+-\s+.+\r?\n?)+)", fm)
        self.assertIsNotNone(tools_match, f"Missing tools list in {agent_name} frontmatter")
        return re.findall(r"^\s+-\s+(\S+)", tools_match.group(1), flags=re.MULTILINE)

    def test_code_nav_mcp_allowlist_and_read_only_boundaries(self) -> None:
        # No agent may declare call_mcp_tool in frontmatter tools: (executor rejects unknown static tool)
        for agent_path in sorted((REPO_ROOT / "agents").glob("*.md")):
            with self.subTest(no_static_call_mcp_tool=agent_path.name):
                self.assertNotIn("call_mcp_tool", self._parse_agent_tools(agent_path.name))

        # qa-auditor must inherit MCP while remaining strictly read-only
        qa_fm = self._parse_frontmatter(REPO_ROOT / "agents" / "qa-auditor.md")
        self.assertRegex(qa_fm, r"(?m)^inheritMcp:\s*true\s*$")
        qa_tools = self._parse_agent_tools("qa-auditor.md")
        self.assertEqual(qa_tools, ["read_file", "run_command"])
        self.assertNotIn("write_file", qa_tools)
        self.assertNotIn("edit_file", qa_tools)

        # Agents allowed to inherit MCP servers via inheritMcp: true
        for agent_name in (
            "code-explorer.md",
            "pr-fixer.md",
            "dotnet-backend.md",
            "frontend-mobile.md",
            "fullstack-engineer.md",
            "ui-prototyper.md",
            "devops-release.md",
        ):
            with self.subTest(included=agent_name):
                fm = self._parse_frontmatter(REPO_ROOT / "agents" / agent_name)
                self.assertRegex(fm, r"(?m)^inheritMcp:\s*true\s*$")

        # Excluded agents must NOT inherit MCP
        for agent_name in (
            "webforms-legacy.md",
            "db-engineer.md",
        ):
            with self.subTest(excluded=agent_name):
                fm = self._parse_frontmatter(REPO_ROOT / "agents" / agent_name)
                self.assertNotRegex(fm, r"(?m)^inheritMcp:\s*true\s*$")

    def test_docs_ui_and_url_gated_mcp_integration(self) -> None:
        ui_proto_text = (REPO_ROOT / "agents" / "ui-prototyper.md").read_text(encoding="utf-8")
        for token in ("mobbin_mobbin", "modern-web-guidance", "chrome_devtools", "browse", "Silent Skip"):
            with self.subTest(agent="ui-prototyper.md", token=token):
                self.assertIn(token, ui_proto_text)

        devops_text = (REPO_ROOT / "agents" / "devops-release.md").read_text(encoding="utf-8")
        for token in ("context7_context7", "resolve-library-id", "query-docs", "deprecated", "Silent Skip"):
            with self.subTest(agent="devops-release.md", token=token):
                self.assertIn(token, devops_text)

        dotnet_text = (REPO_ROOT / "agents" / "dotnet-backend.md").read_text(encoding="utf-8")
        for token in ("context7_context7", "resolve-library-id", "query-docs"):
            with self.subTest(agent="dotnet-backend.md", token=token):
                self.assertIn(token, dotnet_text)

        fe_text = (REPO_ROOT / "agents" / "frontend-mobile.md").read_text(encoding="utf-8")
        for token in (
            "context7_context7",
            "mobbin_mobbin",
            "list-sections",
            "get-documentation",
            "svelte-autofixer",
            "modern-web-guidance",
        ):
            with self.subTest(agent="frontend-mobile.md", token=token):
                self.assertIn(token, fe_text)

        qa_text = (REPO_ROOT / "agents" / "qa-auditor.md").read_text(encoding="utf-8")
        for token in ("svelte-autofixer", "chrome_devtools", "browse", "Silent Skip"):
            with self.subTest(agent="qa-auditor.md", token=token):
                self.assertIn(token, qa_text)

        team_lead_text = (REPO_ROOT / "agents" / "team-lead.md").read_text(encoding="utf-8")
        # team-lead thin kernel must not duplicate per-phase MCP lists owned by subagents
        for token in ("mobbin_mobbin", "modern-web-guidance", "context7_context7", "svelte-autofixer", "chrome_devtools"):
            with self.subTest(team_lead_dedup=token):
                self.assertNotIn(token, team_lead_text)

        fe_skill_text = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "skills" / "frontend-mobile-patterns" / "SKILL.md"
        ).read_text(encoding="utf-8")
        for token in ("context7_context7", "mobbin_mobbin", "list-sections", "svelte-autofixer"):
            with self.subTest(skill="frontend-mobile-patterns", token=token):
                self.assertIn(token, fe_skill_text)

    def test_code_nav_thresholds_and_anti_stale_graphify_prompts(self) -> None:
        team_lead_text = (REPO_ROOT / "agents" / "team-lead.md").read_text(encoding="utf-8")
        self.assertIn("TEAM_LEAD_OPTIONAL_GATES.md", team_lead_text)
        # team-lead thin kernel must stay free of agy-fast tool lists
        for token in ("batch_search", "quick_outline", "read_slices", "apply_edits", "run_checks"):
            with self.subTest(team_lead_no_agy_fast_tools=token):
                self.assertNotIn(token, team_lead_text)

        optional_gates_path = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "TEAM_LEAD_OPTIONAL_GATES.md"
        )
        self.assertTrue(optional_gates_path.is_file(), "TEAM_LEAD_OPTIONAL_GATES.md must exist")
        optional_gates_text = optional_gates_path.read_text(encoding="utf-8")
        for token in (
            "pip install graphifyy",
            "/graphify .",
            "/graphify . --watch",
            "/graphify . --update",
            "graphify hook install",
            "memory_search",
            "memory_store",
            "memory_forget",
        ):
            with self.subTest(token=token):
                self.assertIn(token, optional_gates_text)

        # Zero-residual sweep across agents/ and plugins/antigravity-sdlc/rules/
        residual_pattern = re.compile(r"jcodemunch|tokensave|serena|mcp fit", re.IGNORECASE)
        sweep_files = sorted((REPO_ROOT / "agents").glob("*.md")) + sorted(
            (REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules").glob("*.md")
        )
        for md_path in sweep_files:
            with self.subTest(zero_residual=md_path.relative_to(REPO_ROOT).as_posix()):
                content = md_path.read_text(encoding="utf-8")
                self.assertIsNone(
                    residual_pattern.search(content),
                    f"Residual removed MCP / MCP Fit reference found in {md_path}",
                )

        # Optional agy-fast integration across the 6 enabled agents
        for agent_name in (
            "code-explorer.md",
            "qa-auditor.md",
            "pr-fixer.md",
            "fullstack-engineer.md",
            "dotnet-backend.md",
            "frontend-mobile.md",
        ):
            with self.subTest(agy_fast_agent=agent_name):
                text = (REPO_ROOT / "agents" / agent_name).read_text(encoding="utf-8")
                for token in ("agy-fast", "Silent Skip", "batch_search", "quick_outline", "read_slices", "rg"):
                    self.assertIn(token, text, f"Missing '{token}' in {agent_name}")

        # Read-only subagent lock on code-explorer & qa-auditor
        for ro_agent in ("code-explorer.md", "qa-auditor.md"):
            with self.subTest(read_only_lock=ro_agent):
                text = (REPO_ROOT / "agents" / ro_agent).read_text(encoding="utf-8")
                self.assertRegex(text, r"(?is)forbidden[^\n]*apply_edits[^\n]*run_checks")
        qa_text = (REPO_ROOT / "agents" / "qa-auditor.md").read_text(encoding="utf-8")
        self.assertIn("run_command", qa_text)

        # Managed agy-fast guardrail bridge template validation (LF, UTF-8 no BOM, complete guardrails)
        bridge_path = REPO_ROOT / "templates" / "agy-fast.AGENTS.local.md"
        self.assertTrue(bridge_path.is_file(), "templates/agy-fast.AGENTS.local.md must exist")
        raw_bytes = bridge_path.read_bytes()
        self.assertFalse(raw_bytes.startswith(b"\xef\xbb\xbf"), "agy-fast template must not have UTF-8 BOM")
        self.assertNotIn(b"\r\n", raw_bytes, "templates/agy-fast.AGENTS.local.md must use LF line endings only")
        bridge_text = raw_bytes.decode("utf-8")
        for token in (
            "trigger: always_on",
            "<!-- antigravity-custom-agents: managed-agy-fast-guardrail-bridge -->",
            "Silent Skip",
            "DB-First Mandatory",
            "dotnet ef migrations",
            "git commit",
            "git push --force",
            "git reset --hard",
            "git clean",
            "git checkout .",
            "git restore .",
            "git branch -D",
            "git stash clear",
            "rm -rf",
            "Remove-Item",
            "code-explorer",
            "qa-auditor",
            "apply_edits",
            "run_checks",
            "team-lead",
            "rg",
        ):
            with self.subTest(bridge_token=token):
                self.assertIn(token, bridge_text)

    def test_mcp_config_example_valid_json_and_pruned_servers(self) -> None:
        config_path = REPO_ROOT / "mcp_config.example.json"
        data = json.loads(config_path.read_text(encoding="utf-8"))
        servers = data.get("mcpServers", {})
        expected_servers = ("context7", "central_memory", "central_memory_local")
        self.assertEqual(set(servers.keys()), set(expected_servers))
        for name in expected_servers:
            with self.subTest(server=name):
                self.assertIn(name, servers)
                self.assertIn("command", servers[name])
                self.assertIsInstance(servers[name]["args"], list)
        for removed in ("jcodemunch", "tokensave", "serena", "fetch", "sqlite"):
            with self.subTest(removed_server=removed):
                self.assertNotIn(removed, servers)

    def test_installer_verifier_and_uninstaller_agent_lists_match_repo(self) -> None:
        manifest_path = REPO_ROOT / "bundle.manifest.json"
        self.assertTrue(manifest_path.is_file(), "bundle.manifest.json must exist at repo root")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

        plugin_json = json.loads(
            (REPO_ROOT / "plugins" / "antigravity-sdlc" / "plugin.json").read_text(encoding="utf-8")
        )
        self.assertEqual(manifest.get("schemaVersion"), 1)
        self.assertEqual(manifest.get("bundleVersion"), plugin_json["version"])

        expected_agent_files = sorted(p.name for p in (REPO_ROOT / "agents").glob("*.md"))
        self.assertEqual(len(expected_agent_files), 11)
        manifest_agents = sorted(
            list(manifest.get("coreAgents", [])) + list(manifest.get("stackPacks", {}).values())
        )
        self.assertEqual(len(manifest.get("coreAgents", [])), 7)
        self.assertEqual(len(manifest.get("stackPacks", {})), 4)
        self.assertEqual(manifest_agents, expected_agent_files)

        sdlc_root = REPO_ROOT / "plugins" / "antigravity-sdlc"
        actual_sdlc_files = sorted(
            p.relative_to(sdlc_root).as_posix() for p in sdlc_root.rglob("*") if p.is_file()
        )
        self.assertEqual(sorted(manifest.get("sdlcFiles", [])), actual_sdlc_files)

        rtk_root = REPO_ROOT / "plugins" / "rtk"
        actual_rtk_files = sorted(
            p.relative_to(rtk_root).as_posix() for p in rtk_root.rglob("*") if p.is_file()
        )
        self.assertEqual(sorted(manifest.get("rtkFiles", [])), actual_rtk_files)

        # Thin wrappers must delegate to scripts/cli.mjs without duplicating agent or SDLC file lists
        wrapper_forbidden_patterns = [
            ("verify.ps1", [r"\$expectedAgents\s*=", r"\$expectedSdlcFiles\s*="]),
            ("verify.sh", [r"EXPECTED_AGENTS=", r"EXPECTED_SDLC_FILES="]),
            ("uninstall.ps1", [r"\$bundleAgents\s*="]),
            ("uninstall.sh", [r"BUNDLE_AGENTS="]),
        ]
        for filename, forbidden_patterns in wrapper_forbidden_patterns:
            with self.subTest(wrapper=filename):
                content = (REPO_ROOT / filename).read_text(encoding="utf-8")
                self.assertIn("cli.mjs", content, f"{filename} must delegate to scripts/cli.mjs")
                for pattern in forbidden_patterns:
                    self.assertIsNone(
                        re.search(pattern, content),
                        f"{filename} must not duplicate manifest array matching {pattern}",
                    )

    def test_core_fallback_skills_and_phase0_preset_stack_pack_gates(self) -> None:
        skills_root = REPO_ROOT / "plugins" / "antigravity-sdlc" / "skills"
        expected_skills = {
            "dotnet-webforms-patterns",
            "frontend-mobile-patterns",
            "portainer-harbor-deploy",
            "dotnet-cqrs-patterns",
            "db-sql-patterns",
        }
        actual_skills = {p.parent.name for p in skills_root.glob("*/SKILL.md")}
        self.assertEqual(actual_skills, expected_skills)

        for fallback_skill in ("dotnet-cqrs-patterns", "db-sql-patterns"):
            skill_path = skills_root / fallback_skill / "SKILL.md"
            self.assertTrue(skill_path.is_file(), f"Missing fallback skill: {skill_path}")
            line_count = len(skill_path.read_text(encoding="utf-8").splitlines())
            self.assertLessEqual(
                line_count,
                120,
                f"{fallback_skill}/SKILL.md should stay <= 120 lines (got {line_count})",
            )

        optional_gates_text = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "TEAM_LEAD_OPTIONAL_GATES.md"
        ).read_text(encoding="utf-8")
        for token in (
            "Repo Preset Offer Gate",
            "code-first",
            "third-party-relaxed",
            "Stack-Pack Missing-Offer Gate",
            "-AddStacks",
            "--add-stacks",
            "fullstack-engineer",
            "new chat session",
        ):
            with self.subTest(optional_gates_token=token):
                self.assertIn(token, optional_gates_text)

        explorer_text = (REPO_ROOT / "agents" / "code-explorer.md").read_text(encoding="utf-8")
        self.assertIn("Repo Preset Fit:", explorer_text)
        self.assertIn("Recommended Stack Pack:", explorer_text)
        for ui_lib in ("@mui/material", "antd", "primevue", "daisyui", "select2"):
            with self.subTest(explorer_ui_lib=ui_lib):
                self.assertIn(ui_lib, explorer_text)

    def test_expected_sdlc_files_include_new_rules_in_sync(self) -> None:
        manifest = json.loads(
            (REPO_ROOT / "bundle.manifest.json").read_text(encoding="utf-8")
        )
        manifest_sdlc = sorted(manifest.get("sdlcFiles", []))
        for required in (
            "rules/ENGINEERING_RULES.md",
            "rules/RATIO_PROFILES.md",
            "rules/TEAM_LEAD_OPTIONAL_GATES.md",
            "rules/UI_STANDARDS.md",
        ):
            with self.subTest(required_rule=required):
                self.assertIn(required, manifest_sdlc)

        cli_text = (REPO_ROOT / "scripts" / "cli.mjs").read_text(encoding="utf-8")
        self.assertIn("bundle.manifest.json", cli_text)
        self.assertNotRegex(
            cli_text,
            r"EXPECTED_SDLC_FILES\s*=\s*Object\.freeze\(\[\s*\"",
            "scripts/cli.mjs must load EXPECTED_SDLC_FILES from bundle.manifest.json instead of hardcoding",
        )

    def test_phase0_scope_estimation_and_post_discovery_auto_downgrade(self) -> None:
        explorer_text = (REPO_ROOT / "agents" / "code-explorer.md").read_text(encoding="utf-8")
        self.assertIn("Scope & Lane Estimation:", explorer_text)
        self.assertIn("Estimated Scope:", explorer_text)
        self.assertIn("Suggested Lane:", explorer_text)
        self.assertNotIn("dropdown", explorer_text.lower())

        team_lead_path = REPO_ROOT / "agents" / "team-lead.md"
        self._assert_team_lead_size_budget(team_lead_path)
        team_lead_text = team_lead_path.read_text(encoding="utf-8")
        self.assertIn("Estimated Scope", team_lead_text)
        self.assertIn("auto-downgrade", team_lead_text.lower())
        self.assertIn("inline plan", team_lead_text)

    def test_av_edr_hygiene_critical_rules_and_ssot_sync(self) -> None:
        ui_standards_path = REPO_ROOT / "plugins" / "antigravity-sdlc" / "rules" / "UI_STANDARDS.md"
        ui_proto_path = REPO_ROOT / "agents" / "ui-prototyper.md"
        dotnet_skill_path = (
            REPO_ROOT / "plugins" / "antigravity-sdlc" / "skills" / "dotnet-cqrs-patterns" / "SKILL.md"
        )
        dotnet_agent_path = REPO_ROOT / "agents" / "dotnet-backend.md"
        devops_agent_path = REPO_ROOT / "agents" / "devops-release.md"
        qa_agent_path = REPO_ROOT / "agents" / "qa-auditor.md"

        # All AV/EDR guardrail markdown files must preserve LF line endings
        for md_path in (
            ui_standards_path,
            ui_proto_path,
            dotnet_skill_path,
            dotnet_agent_path,
            devops_agent_path,
            qa_agent_path,
        ):
            with self.subTest(lf_check=md_path.relative_to(REPO_ROOT).as_posix()):
                self.assertNotIn(
                    b"\r\n",
                    md_path.read_bytes(),
                    f"{md_path.relative_to(REPO_ROOT).as_posix()} must use LF line endings",
                )

        ui_text = ui_standards_path.read_text(encoding="utf-8")
        ui_proto_text = ui_proto_path.read_text(encoding="utf-8")
        dotnet_skill_text = dotnet_skill_path.read_text(encoding="utf-8")
        dotnet_text = dotnet_agent_path.read_text(encoding="utf-8")
        devops_text = devops_agent_path.read_text(encoding="utf-8")
        qa_text = qa_agent_path.read_text(encoding="utf-8")

        # 1. Prototype HTML / Inline JS AV/EDR-Safe Mock Data ([CRITICAL])
        for token in (
            "AV/EDR-Safe Mock Data",
            "[CRITICAL]",
            "_prototypes/*.html",
            "<script>",
            "db-cli-client --action schema-drop",
            "[outside-root]/env-secrets",
            ".jsonl",
        ):
            with self.subTest(file="UI_STANDARDS.md", token=token):
                self.assertIn(token, ui_text)

        for token in ("AV/EDR-Safe Mock Data", "UI_STANDARDS.md", "[CRITICAL]", "<script>"):
            with self.subTest(file="ui-prototyper.md", token=token):
                self.assertIn(token, ui_proto_text)

        for token in ("AV/EDR-Safe Mock Data", "UI_STANDARDS.md", "_prototypes/*.html", "[CRITICAL]"):
            with self.subTest(file="qa-auditor.md", mock_data_token=token):
                self.assertIn(token, qa_text)

        # 2. Windows AV/EDR-Hostile Behavioral Patterns ([CRITICAL]) & Packaging Hygiene ([WARNING])
        self.assertLessEqual(
            len(dotnet_skill_text.splitlines()),
            120,
            "dotnet-cqrs-patterns/SKILL.md must remain <= 120 lines",
        )
        for token in (
            "Windows AV/EDR",
            "[CRITICAL]",
            "[WARNING]",
            "conhost.exe --headless",
            "<Hidden>true</Hidden>",
            "NtQueryInformationProcess",
            "OpenProcess",
            "WinExe",
            "UseWindowsService()",
            "EventWaitHandle",
            "VersionInfo",
            "PublishSingleFile",
            "EnableCompressionInSingleFile",
            "IncludeNativeLibrariesForSelfExtract",
            "Authenticode",
        ):
            with self.subTest(file="dotnet-cqrs-patterns/SKILL.md", token=token):
                self.assertIn(token, dotnet_skill_text)

        for token in (
            "[CRITICAL]",
            "[WARNING]",
            "conhost.exe --headless",
            "<Hidden>true</Hidden>",
            "NtQueryInformationProcess",
            "OpenProcess",
            "WinExe",
            "EventWaitHandle",
            "VersionInfo",
            "PublishSingleFile",
        ):
            with self.subTest(file="dotnet-backend.md", token=token):
                self.assertIn(token, dotnet_text)
        self.assertNotIn("dropdown", dotnet_text.lower())

        for token in (
            "[CRITICAL]",
            "[WARNING]",
            "conhost.exe --headless",
            "<Hidden>true</Hidden>",
            "SHA-256",
            "VersionInfo",
            "PublishSingleFile",
            "IncludeNativeLibrariesForSelfExtract",
            "EnableCompressionInSingleFile",
            "Authenticode",
        ):
            with self.subTest(file="devops-release.md", token=token):
                self.assertIn(token, devops_text)
        self.assertNotIn("dropdown", devops_text.lower())

        for token in (
            "[CRITICAL]",
            "[WARNING]",
            "conhost.exe --headless",
            "<Hidden>true</Hidden>",
            "NtQueryInformationProcess",
            "OpenProcess",
            "WinExe",
            "EventWaitHandle",
            "VersionInfo",
            "PublishSingleFile",
            "IncludeNativeLibrariesForSelfExtract",
            "EnableCompressionInSingleFile",
        ):
            with self.subTest(file="qa-auditor.md", win_edr_token=token):
                self.assertIn(token, qa_text)


if __name__ == "__main__":
    unittest.main()
