import type { ReactNode } from 'react';
import type { Platform } from '../platform/types.ts';
import { PlatformContext } from './platform-context';

export function PlatformProvider({
  platform,
  children,
}: {
  platform: Platform;
  children: ReactNode;
}) {
  return <PlatformContext value={platform}>{children}</PlatformContext>;
}
