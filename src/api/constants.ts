/** Id del dev que representa al bot auto-fixer del MCP. Se usa para
 *  distinguirlo visualmente en el UI (chip 🤖, label "Auto-fixer") cuando
 *  aparece como `author_dev_id` en `ProgressEntry`, `PlanEvent`, etc.
 *  Acoplado a un id de BD porque el bot es una entidad estable del catálogo;
 *  si el BE llega a exponer `LocalDev.is_bot`, migrar la comparación a eso. */
export const AUTO_FIXER_DEV_ID = 29;
