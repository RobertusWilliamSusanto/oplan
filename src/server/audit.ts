export type AuditAction = 
  | 'AUTH_LOGIN_SUCCESS' 
  | 'AUTH_LOGIN_FAILED' 
  | 'TASK_DELETE' 
  | 'REMINDER_MUTATION' 
  | 'SETTINGS_UPDATE';

export async function logAuditEvent(
  userId: string, 
  action: AuditAction, 
  details?: Record<string, unknown>
) {
  try {
    console.log(`[AUDIT LOG] [${new Date().toISOString()}] User: ${userId} | Action: ${action}`, details || {});
  } catch (error) {
    console.error('Failed to record audit log:', error);
  }
}