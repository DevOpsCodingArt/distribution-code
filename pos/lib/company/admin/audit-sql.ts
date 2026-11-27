export const AUDIT_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
),
p AS (
  SELECT
    NULLIF($2->>'module', '') AS mod_f,
    NULLIF($2->>'actorId', '')::uuid AS actor_f,
    NULLIF($2->>'entityId', '')::uuid AS entity_f,
    ($2->>'highRiskOnly')::boolean AS hr_only,
    NULLIF($2->>'rangeStartIso', '')::timestamptz AS start_ts,
    NULLIF($2->>'qPattern', '') AS q_pat,
    ($2->>'limit')::int AS lim,
    ($2->>'offset')::int AS off_n,
    ($2->>'incAudit')::boolean AS inc_audit,
    ($2->>'incSessions')::boolean AS inc_sess
),
members_cte AS (
  SELECT DISTINCT ON (gu.id)
    gu.id,
    gu.full_name AS "fullName",
    tm.role_type AS "roleType"
  FROM _rls CROSS JOIN tenant_memberships tm
  INNER JOIN global_users gu ON gu.id = tm.global_user_id
  WHERE _rls.ok IS NOT NULL AND tm.tenant_id = $1::uuid
  ORDER BY gu.id, gu.full_name ASC
),
filtered_logs AS (
  SELECT al.*
  FROM _rls CROSS JOIN p CROSS JOIN immutable_audit_logs al
  WHERE _rls.ok IS NOT NULL
    AND al.tenant_id = $1::uuid
    AND (p.mod_f IS NULL OR al.module_name = p.mod_f)
    AND (p.actor_f IS NULL OR al.actor_user_id = p.actor_f)
    AND (p.entity_f IS NULL OR al.entity_id = p.entity_f)
    AND (p.start_ts IS NULL OR al.created_at >= p.start_ts)
    AND (
      NOT p.hr_only
      OR lower(al.module_name) = 'rbac'
      OR al.action_type ~* '^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE'
    )
    AND (
      p.q_pat IS NULL
      OR al.action_type ILIKE p.q_pat
      OR al.entity_table ILIKE p.q_pat
      OR al.module_name ILIKE p.q_pat
      OR al.entity_id::text ILIKE p.q_pat
      OR COALESCE(al.ip_address, '') ILIKE p.q_pat
      OR COALESCE(al.reason, '') ILIKE p.q_pat
    )
),
paged_logs AS (
  SELECT
    fl.id,
    fl.actor_user_id AS "actorUserId",
    CASE
      WHEN fl.actor_user_id IS NULL THEN 'System'
      ELSE COALESCE(m."fullName", gu.full_name, 'System User')
    END AS "actorName",
    m."roleType" AS "actorRole",
    fl.module_name AS "moduleName",
    fl.action_type AS "actionType",
    fl.entity_table AS "entityTable",
    fl.entity_id::text AS "entityId",
    fl.reason,
    fl.ip_address AS "ipAddress",
    fl.device_info AS "deviceInfo",
    to_jsonb(fl.created_at)#>>'{}' AS "createdAt"
  FROM (
    SELECT f.* FROM filtered_logs f CROSS JOIN p
    WHERE p.inc_audit
    ORDER BY f.created_at DESC, f.id DESC
    LIMIT (SELECT lim FROM p) OFFSET (SELECT off_n FROM p)
  ) fl
  LEFT JOIN members_cte m ON m.id = fl.actor_user_id
  LEFT JOIN global_users gu ON gu.id = fl.actor_user_id
  ORDER BY fl.created_at DESC, fl.id DESC
),
sessions_cte AS (
  SELECT
    rt.id,
    rt.global_user_id AS "userId",
    gu.full_name AS "userName",
    COALESCE(gu.phone, '') AS "userPhone",
    m."roleType" AS "roleType",
    rt.device_name AS "deviceName",
    rt.ip_address AS "ipAddress",
    rt.is_revoked AS "isRevoked",
    to_jsonb(rt.expires_at)#>>'{}' AS "expiresAt",
    to_jsonb(rt.created_at)#>>'{}' AS "createdAt"
  FROM _rls CROSS JOIN p CROSS JOIN auth_refresh_tokens rt
  INNER JOIN global_users gu ON gu.id = rt.global_user_id
  LEFT JOIN members_cte m ON m.id = rt.global_user_id
  WHERE _rls.ok IS NOT NULL
    AND p.inc_sess
    AND rt.active_tenant_id = $1::uuid
    AND rt.expires_at > NOW()
  ORDER BY rt.created_at DESC
  LIMIT 100
)
SELECT jsonb_build_object(
  'total', COALESCE((SELECT COUNT(*)::int FROM filtered_logs), 0),
  'sensitive', COALESCE((SELECT COUNT(*) FILTER (WHERE lower(module_name) IN ('rbac','staff','settings','audit','finance'))::int FROM filtered_logs), 0),
  'highRisk', COALESCE((
    SELECT COUNT(*) FILTER (
      WHERE lower(module_name) = 'rbac'
      OR action_type ~* '^(AUTH_LOGIN_FAILED|REVOKE_|DELETE_|PREEMPT_|APPROVE_|REJECT_|LIFT_|POST_MANUAL_JOURNAL|TOGGLE_STATUS|OVERRIDE_)|PIN_OVERRIDE|REJECT|DELETE'
    )::int FROM filtered_logs
  ), 0),
  'activeSessionsCount', COALESCE((
    SELECT COUNT(*)::int FROM _rls CROSS JOIN auth_refresh_tokens rt
    WHERE _rls.ok IS NOT NULL AND rt.active_tenant_id = $1::uuid AND rt.is_revoked = false AND rt.expires_at > NOW()
  ), 0),
  'actors', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', m.id, 'fullName', m."fullName") ORDER BY m."fullName" ASC) FROM members_cte m), '[]'::jsonb),
  'logs', COALESCE((SELECT jsonb_agg(row_to_json(pl)) FROM paged_logs pl), '[]'::jsonb),
  'sessions', COALESCE((SELECT jsonb_agg(row_to_json(sc)) FROM sessions_cte sc), '[]'::jsonb)
) AS payload
FROM _rls WHERE _rls.ok IS NOT NULL
`;

export const AUDIT_DIFF_SINGLE_RTT_SQL = `
WITH _rls AS MATERIALIZED (
  SELECT set_config('app.current_tenant_id', $1::text, true) AS ok
)
SELECT jsonb_build_object(
  'oldValues', al.old_values,
  'newValues', al.new_values
) AS payload
FROM _rls CROSS JOIN immutable_audit_logs al
WHERE _rls.ok IS NOT NULL
  AND al.tenant_id = $1::uuid
  AND al.id = ($2->>'logId')::uuid
LIMIT 1
`;
