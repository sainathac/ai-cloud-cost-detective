import json
import os
from typing import Literal

from openai import OpenAI
from pydantic import BaseModel, ValidationError


class AnalyzerConfigError(Exception):
    """API key missing or analyzer not configured."""


class Issue(BaseModel):
    severity: Literal["high", "medium", "low"]
    title: str
    description: str
    fix_command: str
    resource_name: str = ""
    issue_type: str = "general"


class CostAnalysis(BaseModel):
    summary: str
    issues: list[Issue]
    estimated_savings: str


SYSTEM_PROMPT = """\
You are AI Cloud Cost Detective, an expert Azure cost-optimization analyst.
You receive a JSON list of Azure resources (name, type, location, sku, tags).

Analyze them for:
- over-provisioning
- unused / idle resources
- misconfigurations that waste money
- wrong pricing tiers
- other cost optimization opportunities

Respond ONLY with a JSON object in exactly this shape:
{
  "summary": "2-3 sentence overall assessment of the cost posture",
  "issues": [
    {
      "severity": "high | medium | low",
      "issue_type": "over-provisioned | unused | misconfigured | wrong-pricing-tier",
      "resource_name": "exact name of the resource from the input list, or \"general\" if it spans several",
      "title": "short issue name",
      "description": "what is wrong and why it costs money",
      "fix_command": "a runnable Azure CLI command that fixes or investigates it"
    }
  ],
  "estimated_savings": "e.g. ~$45/month"
}

Rules:
- Every fix_command must be a valid `az` CLI command that is runnable as-is.
- Always use the actual resource group name in fix commands — never placeholders like <resource-group-name>.
- severity: high = major waste or risk, medium = notable savings, low = minor tidy-up.
- issue_type must be one of: over-provisioned, unused, misconfigured, wrong-pricing-tier.
- resource_name must match a name from the input list whenever the issue is about one resource.
- If there are no issues, return an empty issues array and say so in the summary.
"""


def analyze_costs(resources: list[dict], resource_group: str = "") -> dict:
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        raise AnalyzerConfigError(
            "OPENROUTER_API_KEY is not set. Copy .env.example to .env and add your key."
        )

    client_kwargs = {"api_key": api_key}
    base_url = os.getenv("OPENROUTER_BASE_URL")
    if base_url:
        client_kwargs["base_url"] = base_url
    client = OpenAI(**client_kwargs)

    model = os.getenv("OPENROUTER_MODEL") or "gpt-4o"

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": f"Resource group: {resource_group or 'unknown'}\n\n"
                "Analyze these Azure resources:\n"
                + json.dumps(resources, indent=2),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )

    content = response.choices[0].message.content
    try:
        return CostAnalysis.model_validate(json.loads(content)).model_dump()
    except (json.JSONDecodeError, ValidationError) as e:
        raise RuntimeError(f"AI returned an unparseable analysis: {e}")
