/**
 * `@mrmeg/ops`: definitions and refusals. Safe in any runtime (Hermes,
 * browsers, servers): it imports nothing but zod (for the built-in
 * `appConfig` definition).
 */
export { appConfig, type AppConfig } from "./app-config";
export {
  SURFACES,
  accessRole,
  allowsSurface,
  defineOperation,
  isOperation,
  isKnownCode,
  refusalMessage,
  type Access,
  type AnyOperation,
  type CacheLifetime,
  type CodesOf,
  type ConfirmMode,
  type Operation,
  type DefChecks,
  type InputOf,
  type OfflineMode,
  type OperationDef,
  type OpKind,
  type OutputOf,
  type ParsedInputOf,
  type RateLimit,
  type RefusalCodeOf,
  type Surface,
  type TenantAccess,
} from "./operation";
export {
  BUILTIN_REFUSALS,
  DECLARED_REFUSAL_STATUS,
  OpError,
  UNREACHABLE,
  UNREACHABLE_MESSAGE,
  isBuiltinCode,
  isOpError,
  statusForCode,
  type BuiltinCode,
  type HandlerBuiltinCode,
} from "./errors";
export {
  AWAITING_CONFIRMATION_MESSAGE,
  isAwaitingConfirmation,
  type AwaitingConfirmation,
  type PendingConfirmation,
} from "./wire";
