// Deliberate violation: `decision` reaching `permission` itself rather than by the port it declares
// (plan 31, B-07).
import type { PermissionPort } from '../permission/index';

export type Reached = PermissionPort;
