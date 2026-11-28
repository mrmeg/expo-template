/**
 * `@mrmeg/ops`: contracts and refusals. Safe in any runtime (Hermes,
 * browsers, servers): it imports nothing but zod's types.
 */
export {
  SURFACES,
  allowsSurface,
  defineOperation,
  isContract,
  isKnownCode,
  refusalMessage,
  type Access,
  type AnyContract,
  type CacheLifetime,
  type CodesOf,
  type ConfirmMode,
  type Contract,
  type DefChecks,
  type InputOf,
  type OperationDef,
  type OpKind,
  type OutputOf,
  type ParsedInputOf,
  type RefusalCodeOf,
  type Surface,
} from "./contract.ts";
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
} from "./errors.ts";
export {
  AWAITING_CONFIRMATION_MESSAGE,
  isAwaitingConfirmation,
  type AwaitingConfirmation,
  type PendingConfirmation,
} from "./wire.ts";
