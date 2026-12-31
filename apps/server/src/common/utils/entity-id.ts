import { randomBytes } from 'node:crypto';

export function createEntityId(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomBytes(4).toString('hex')}`;
}
