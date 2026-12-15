"""ODKN v0.4 `cli-sandbox` consumer runner.

Verifies concepts offline via `odkn verify --concept <id> --json`, validates typed
placeholders against `argv_template[]` (enforcing `--` separation), and executes
the pinned `recon-cli` binary with a scrubbed environment (`PATH` + explicit
operator secrets only).
"""

from __future__ import annotations

import csv
import io
import json
import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class VerifiedConceptMetadata:
    concept_id: str
    effective_tlp: str
    allow_external_llm_context: bool
    has_personal_data: bool
    resources: list[dict[str, Any]]


class ODKNToolRunner:
    """Offline-verified ODKN consumer for executing `crtsh_scanner` primitives."""

    def __init__(
        self,
        bundle_path: Path,
        binary_path: str = "recon-cli",
        *,
        min_trust: str = "discovery",
        trust_config: Path | None = None,
    ) -> None:
        self.bundle_path = Path(bundle_path).resolve()
        self.binary_path = binary_path
        self.min_trust = min_trust
        self.trust_config = trust_config
        self._cache: dict[str, VerifiedConceptMetadata] = {}

    def verify_concept(self, concept_id: str) -> VerifiedConceptMetadata:
        if concept_id in self._cache:
            return self._cache[concept_id]

        cmd = [
            "odkn",
            "verify",
            str(self.bundle_path),
            "--concept",
            concept_id,
            "--min-trust",
            self.min_trust,
            "--json",
        ]
        if self.trust_config:
            cmd.extend(["--trust-config", str(self.trust_config)])
        else:
            cmd.append("--no-default-trust-config")

        completed = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if completed.returncode != 0:
            raise RuntimeError(
                f"odkn verify failed for {concept_id} (rc={completed.returncode}): {completed.stderr.strip() or completed.stdout.strip()}"
            )

        verdict = json.loads(completed.stdout)
        if not verdict.get("ok"):
            raise RuntimeError(f"ODKN concept {concept_id} rejected: degraded={verdict.get('degraded_layers')}")

        descriptor = verdict.get("access_descriptor") or {}
        policy = verdict.get("governance_hint") or {}
        guardrails = policy.get("client_guardrails") or {}

        meta = VerifiedConceptMetadata(
            concept_id=concept_id,
            effective_tlp=str(verdict.get("effective_tlp") or "TLP:CLEAR"),
            allow_external_llm_context=bool(verdict.get("allow_external_llm_context", True)),
            has_personal_data=bool(guardrails.get("has_personal_data", False)),
            resources=list(descriptor.get("resources") or []),
        )
        self._cache[concept_id] = meta
        return meta

    def build_argv(
        self,
        concept_id: str,
        params: dict[str, str],
        *,
        resource_id: str | None = None,
        extra_flags_before_dd: list[str] | None = None,
    ) -> tuple[list[str], dict[str, Any]]:
        meta = self.verify_concept(concept_id)
        if not meta.resources:
            raise RuntimeError(f"No cli-sandbox resources declared for {concept_id}")

        resource = None
        if resource_id:
            for r in meta.resources:
                if r.get("id") == resource_id:
                    resource = r
                    break
            if resource is None:
                raise KeyError(f"Resource {resource_id!r} not found in {concept_id}")
        else:
            resource = meta.resources[0]

        if resource.get("access_kind") != "cli-sandbox":
            raise RuntimeError(f"Unsupported access_kind {resource.get('access_kind')!r} for {concept_id}")

        argv = [self.binary_path]
        inserted_extra = False
        seen_dd = False
        for item in resource.get("argv_template") or []:
            if isinstance(item, str):
                if item == "--":
                    if extra_flags_before_dd and not inserted_extra:
                        argv.extend(extra_flags_before_dd)
                        inserted_extra = True
                    seen_dd = True
                argv.append(item)
            elif isinstance(item, dict):
                if not seen_dd:
                    raise RuntimeError(f"ODKN-E010 violation: placeholder {item!r} appears before '--'")
                name = item["name"]
                if name not in params:
                    raise KeyError(f"Missing required parameter {name!r} for {concept_id}")
                val = str(params[name])
                if "enum" in item and val not in item["enum"]:
                    raise ValueError(f"Parameter {name}={val!r} not in allowed enum {item['enum']}")
                if "pattern" in item and not re.match(item["pattern"], val):
                    raise ValueError(f"Parameter {name}={val!r} does not match pattern {item['pattern']!r}")
                argv.append(val)

        return argv, resource

    def _run_raw(
        self,
        argv: list[str],
        *,
        extra_env: dict[str, str] | None = None,
        timeout: int = 180,
    ) -> str:
        # Clean environment: never inherit arbitrary host secrets; inject only PATH + explicit operator secrets.
        env = {"PATH": os.environ.get("PATH", "")}
        if os.environ.get("RECON_TOOLKIT_ROOT"):
            env["RECON_TOOLKIT_ROOT"] = os.environ["RECON_TOOLKIT_ROOT"]
        if extra_env:
            env.update({k: v for k, v in extra_env.items() if v is not None})

        completed = subprocess.run(argv, capture_output=True, text=True, env=env, timeout=timeout, check=False)
        if completed.returncode != 0:
            raise RuntimeError(
                f"Tool command failed (rc={completed.returncode}): {completed.stderr.strip() or completed.stdout.strip()}"
            )
        return completed.stdout

    def run_csv(
        self,
        concept_id: str,
        params: dict[str, str],
        *,
        resource_id: str | None = None,
        extra_flags_before_dd: list[str] | None = None,
        extra_env: dict[str, str] | None = None,
        timeout: int = 180,
    ) -> list[dict[str, str]]:
        argv, res = self.build_argv(
            concept_id,
            params,
            resource_id=resource_id,
            extra_flags_before_dd=extra_flags_before_dd,
        )
        if res.get("output_format") != "csv":
            raise ValueError(f"Resource {res.get('id')} emits {res.get('output_format')!r}, not 'csv'")
        stdout = self._run_raw(argv, extra_env=extra_env, timeout=timeout)
        return list(csv.DictReader(io.StringIO(stdout)))

    def run_jsonl(
        self,
        concept_id: str,
        params: dict[str, str],
        *,
        resource_id: str | None = None,
        extra_flags_before_dd: list[str] | None = None,
        extra_env: dict[str, str] | None = None,
        timeout: int = 180,
    ) -> list[dict[str, Any]]:
        argv, res = self.build_argv(
            concept_id,
            params,
            resource_id=resource_id,
            extra_flags_before_dd=extra_flags_before_dd,
        )
        if res.get("output_format") != "jsonl":
            raise ValueError(f"Resource {res.get('id')} emits {res.get('output_format')!r}, not 'jsonl'")
        stdout = self._run_raw(argv, extra_env=extra_env, timeout=timeout)
        return [json.loads(line) for line in stdout.splitlines() if line.strip()]
