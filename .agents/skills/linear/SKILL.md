---
name: linear
description: Manage issues, projects & team workflows in Linear. Use this whenever the user wants to read, create, update, triage, or search Linear tickets, plan sprints/cycles, manage projects, or audit Linear documentation — even if they don't say "Linear" explicitly but refer to issues, tickets, backlog, sprints, or a team's workflow board.
---

# Linear

## Overview

This skill provides a structured workflow for managing issues, projects, and team workflows in Linear via the official Linear MCP server. The server offers natural-language access to issues, projects, documentation, cycles, and team collaboration.

## Prerequisites

- The Linear MCP server must be connected to Claude Code (see Step 0).
- Confirm access to the relevant Linear workspace, teams, and projects.

## Required Workflow

**Follow these steps in order. Do not skip steps.**

### Step 0: Connect Linear MCP (if not already configured)

If any MCP call fails because Linear is not connected, pause and set it up. The official server is hosted by Linear and uses OAuth — no API key or feature flags required.

1. Register the server (run in the terminal):

   ```bash
   claude mcp add --transport http linear https://mcp.linear.app/mcp
   ```

   Add a scope flag if you want it beyond the current project:
   - `-s user` — available in all your projects (personal).
   - `-s project` — writes a shared `.mcp.json` your teammates pick up.

2. Open a Claude Code session and run `/mcp`, then complete the OAuth flow in the browser.

3. Verify with `claude mcp list` (should show `linear`) and `claude mcp get linear` for details.

After authentication the tools are available immediately in the session — no restart needed.

### Step 1: Clarify goal and scope

Clarify the user's goal and scope (e.g., issue triage, sprint planning, documentation audit, workload balance). Confirm team/project, priority, labels, cycle, and due dates as needed.

### Step 2: Select workflow and confirm identifiers

Select the appropriate workflow (see Practical Workflows below) and identify the Linear MCP tools you'll need. Confirm required identifiers (issue ID, project ID, team key) before calling tools.

### Step 3: Execute tool calls in logical batches

- **Read first** (`list_*` / `get_*` / `search_*`) to build context.
- **Create or update next** (issues, projects, labels, comments) with all required fields.
- For bulk operations, explain the grouping logic before applying changes.

### Step 4: Summarize and propose next actions

Summarize results, call out remaining gaps or blockers, and propose next actions (additional issues, label changes, assignments, or follow-up comments).

## Available Tools

**Issue Management:** `list_issues`, `get_issue`, `create_issue`, `update_issue`, `list_my_issues`, `list_issue_statuses`, `list_issue_labels`, `create_issue_label`

**Project & Team:** `list_projects`, `get_project`, `create_project`, `update_project`, `list_teams`, `get_team`, `list_users`

**Documentation & Collaboration:** `list_documents`, `get_document`, `search_documentation`, `list_comments`, `create_comment`, `list_cycles`

> Exact tool names are surfaced by the server at connection time and the set expands over time (recent additions include initiatives, project milestones, and project updates). If a tool name above doesn't resolve, check what the connected server exposes rather than guessing.

## Practical Workflows

- **Sprint Planning:** Review open issues for a target team, pick top items by priority, and create a new cycle (e.g., "Q1 Performance Sprint") with assignments.
- **Bug Triage:** List critical/high-priority bugs, rank by user impact, and move the top items to "In Progress."
- **Documentation Audit:** Search documentation (e.g., API auth), then open issues labeled "documentation" for gaps or outdated sections with detailed fixes.
- **Team Workload Balance:** Group active issues by assignee, flag anyone with high load, and suggest or apply redistributions.
- **Release Planning:** Create a project (e.g., "v2.0 Release") with milestones (feature freeze, beta, docs, launch) and generate issues with estimates.
- **Cross-Project Dependencies:** Find all "blocked" issues, identify blockers, and create linked issues if missing.
- **Automated Status Updates:** Find your issues with stale updates and add status comments based on current state/blockers.
- **Smart Labeling:** Analyze unlabeled issues, suggest/apply labels, and create missing label categories.
- **Sprint Retrospectives:** Generate a report for the last completed cycle, note completed vs. pushed work, and open discussion issues for patterns.

## Tips for Maximum Productivity

- Batch operations for related changes; consider templates for recurring issue structures.
- Use natural queries when possible ("Show me what John is working on this week").
- Leverage context: reference prior issues in new requests.
- Break large updates into smaller batches to avoid rate limits; reuse filters when listing frequently.

## Troubleshooting

- **Authentication / expired token:** Re-run `/mcp` in the session and re-authenticate through Linear. Tokens expire, so this is the first thing to try on `FORBIDDEN`/auth errors.
- **Server not listed:** Run `claude mcp list`. If `linear` is missing, re-run the Step 0 `claude mcp add` command. Remove and re-add with `claude mcp remove linear` if it's in a bad state.
- **Wrong scope:** If the server isn't available in a project you expected, you likely added it at local scope. Re-add with `-s user` (all projects) or `-s project` (shared with the repo).
- **Missing data:** Verify workspace access, check for archived projects, and confirm you're targeting the correct team key.
- **Performance / rate limits:** The official server budgets complexity per hour. Batch bulk operations, use specific filters, and avoid broad unfiltered list calls.
