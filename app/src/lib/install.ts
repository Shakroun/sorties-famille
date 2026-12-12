export type InstallState = 'none' | 'prompt' | 'installed' | 'ios';

/** Que proposer à quelqu'un qui ouvre le lien dans son navigateur ? */
export function installState(s: { standalone: boolean; ios: boolean; canPrompt: boolean; installed: boolean }): InstallState {
  if (s.standalone) return 'none';
  if (s.installed) return 'installed';
  if (s.canPrompt) return 'prompt';
  if (s.ios) return 'ios';
  return 'none';
}
