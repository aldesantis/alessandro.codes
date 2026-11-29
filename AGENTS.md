# AGENTS.md

## Agentic Workflow

- Intents: a Linear issue in the Collective Leap workspace, team "Personal website" (`PER`), status Backlog, with the intent as the issue description.
- Specs: the same `PER` issue as its intent. Rewrite the description as the spec and keep the intent under a collapsed "Intent" section at the end.
- Spec approval: the issue is in the "Next Up" status, which only Alessandro sets. A spec in Backlog is a draft.
- Plans: `docs/plans/<issue-id>-<slug>.md`, from the plugin's plan template, with `spec: <Linear issue URL>` and `status: draft` in the YAML front matter.
- Plan approval: `status: approved` in the plan's front matter, which only Alessandro sets.
- Glossary: `docs/glossary.md`, one entry per term in the plugin's default format.
- ADRs: `docs/adr/NNNN-<slug>.md`, numbered in sequence, in the plugin's default format.
- QA steps: a `## QA steps` section in the pull request's description, edited with `gh pr edit`.
- Test report: a comment on the pull request, posted with `gh pr comment`. Don't upload screenshots anywhere.
- Environment: the Vercel preview URL from the Vercel bot's comment on the pull request. Production is https://alessandro.codes. The site is public and needs no credentials.
