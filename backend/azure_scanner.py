import json
import subprocess


class AzureCliNotFoundError(Exception):
    """Azure CLI (az) is not installed or not on PATH."""


class AzureAuthError(Exception):
    """Not logged in to Azure."""


class ResourceGroupNotFoundError(Exception):
    """The requested resource group does not exist."""


def _run_az(args: list[str]) -> list | dict:
    try:
        result = subprocess.run(
            ["az", *args],
            capture_output=True,
            text=True,
            timeout=120,
        )
    except FileNotFoundError:
        raise AzureCliNotFoundError(
            "Azure CLI (az) is not installed or not found on PATH."
        )
    except subprocess.TimeoutExpired:
        raise RuntimeError("Azure CLI command timed out after 120s.")

    if result.returncode != 0:
        stderr = result.stderr.lower()
        if "az login" in stderr or "not logged in" in stderr:
            raise AzureAuthError("Not logged in to Azure. Run 'az login' first.")
        if "resourcegroupnotfound" in stderr or (
            "resource group" in stderr and "could not be found" in stderr
        ):
            raise ResourceGroupNotFoundError(result.stderr.strip())
        raise RuntimeError(f"Azure CLI failed: {result.stderr.strip()}")

    return json.loads(result.stdout)


def list_resource_groups() -> list[dict]:
    data = _run_az(["group", "list", "-o", "json"])
    return [
        {"name": g.get("name"), "location": g.get("location")} for g in data
    ]


def list_resources(resource_group: str) -> list[dict]:
    data = _run_az(
        ["resource", "list", "--resource-group", resource_group, "-o", "json"]
    )
    resources = []
    for r in data:
        sku = r.get("sku")
        if isinstance(sku, dict):
            sku = sku.get("name")
        resources.append(
            {
                "name": r.get("name"),
                "type": r.get("type"),
                "location": r.get("location"),
                "sku": sku,
                "tags": r.get("tags"),
            }
        )
    return resources
