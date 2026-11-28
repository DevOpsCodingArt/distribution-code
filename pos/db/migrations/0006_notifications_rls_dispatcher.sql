-- Allow server-side notification dispatcher to run cross-recipient ON CONFLICT DO UPDATE coalescing
-- strictly within the same tenant while preserving strict recipient isolation for normal user reads/updates.
DROP POLICY IF EXISTS notifications_recipient_select_policy ON in_app_notifications;
CREATE POLICY notifications_recipient_select_policy ON in_app_notifications
  FOR SELECT
  USING (
    tenant_id = current_tenant_uuid()
    AND (
      recipient_user_id = current_user_uuid()
      OR current_setting('app.is_notification_dispatcher', true) = 'true'
    )
  );

DROP POLICY IF EXISTS notifications_recipient_update_policy ON in_app_notifications;
CREATE POLICY notifications_recipient_update_policy ON in_app_notifications
  FOR UPDATE
  USING (
    tenant_id = current_tenant_uuid()
    AND (
      recipient_user_id = current_user_uuid()
      OR current_setting('app.is_notification_dispatcher', true) = 'true'
    )
  )
  WITH CHECK (
    tenant_id = current_tenant_uuid()
    AND (
      recipient_user_id = current_user_uuid()
      OR current_setting('app.is_notification_dispatcher', true) = 'true'
    )
  );
