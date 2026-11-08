# Temporary / One-Time Scripts Directory (`pos/scripts/temp/`)

**MANDATORY HYGIENE RULE (Section 6 of `AGENTS.md`):**
1. Place any one-time or temporary script inside a domain subfolder here (e.g., `pos/scripts/temp/db-check/one-off.ts`).
2. **IMMEDIATELY DELETE** the temporary file and its subfolder (`Remove-Item`) as soon as its one-time execution is finished to keep the workspace clean and save disk space.
